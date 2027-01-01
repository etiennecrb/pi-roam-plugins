// A pi-env connection that lets its machine sleep. A machine billed while something is connected must lose its
// connection when nobody works, but Pi keeps two kinds of requests open for as long as a session lives: the watchers of
// its instructions and skills, and an attachment to each terminal not closed yet. So they are held here, apart from the
// daemon's own: parked, the connection ends and they stay, as if nothing happened; the next piece of work connects
// again, and they go on where they stopped.
//
// What counts as work: a command, a file read or written, a program, a key typed in a terminal, and a terminal's output.
// What doesn't: a watcher, a terminal at rest, its size, and what is asked of a terminal while parked.

import type { Connection, RemoteInfo, Transport, TransportEvents } from "@earendil-works/pi-roam/v1/worker";

type Request = Connection["request"];
type Json = Parameters<Request>[1];
type Options = NonNullable<Parameters<Request>[2]>;
type Reply = Awaited<ReturnType<Request>>;

export type ParkingOptions = {
	/** Opens the byte stream to a daemon serving `token`, which wakes the machine. */
	readonly transport: (token: string, events: TransportEvents, signal: AbortSignal) => Promise<Transport>;
	/** How long nobody works before the connection ends. */
	readonly idleMs: number;
	/** The same while a terminal runs a program (a build that prints nothing, a server nobody asks anything). */
	readonly programIdleMs: number;
	/** Told at each change: whether it is connected. */
	readonly onConnected?: (connected: boolean) => void;
};

/** One of the two requests that stay: a watcher's, or a terminal's attachment. */
type Held = {
	readonly op: string;
	readonly json: Json;
	readonly options: Options;
	/** The ids its maker knows it by: the first attempt's, which what it asks of a terminal names. */
	known: { readonly id: number; readonly session: number } | undefined;
	/** The daemon's request it is now; none while parked. */
	attempt: Attempt | undefined;
	/** A terminal's own: its id on the machine, where its output stopped, what its size should be. */
	kept: { readonly scope: string; readonly id: string } | undefined;
	next: number;
	size: { readonly cols: number; readonly rows: number } | undefined;
	/** When its output last moved, and what ran in it when it was last asked. */
	outputAt: number;
	front: Json;
	settle: { resolve(reply: Reply): void; reject(error: unknown): void };
};

/** One request to one daemon: `parked` tells its loss from a real one. */
type Attempt = {
	parked: boolean;
	ids: { readonly id: number; readonly session: number } | undefined;
	readonly abort: AbortController;
	/** Once the daemon said it watches, or is attached. */
	readonly ready: PromiseWithResolvers<void>;
};

const NOTHING = new Uint8Array();

export type ParkingConnection = Connection & {
	/** Whether a daemon answers now; parked or lost, none does. */
	readonly connected: boolean;
};

/** The class, over pi-env's own: the server and a session's worker each have theirs. */
export function parking(Base: typeof Connection): new (options: ParkingOptions) => ParkingConnection {
	return class extends Base {
		readonly #options: ParkingOptions;
		readonly #wire: { end: ((reason: string) => void) | undefined };
		readonly #held = new Set<Held>();
		readonly #handles = new Set<number>();
		#working = 0;
		#workedAt = 0;
		#timer: ReturnType<typeof setTimeout> | undefined;
		#info: RemoteInfo | undefined;
		#resuming: Promise<void> | undefined;
		#closed = false;

		constructor(options: ParkingOptions) {
			const wire: { end: ((reason: string) => void) | undefined } = { end: undefined };
			super({
				transport: async (token, events, signal) => {
					const end: TransportEvents["end"] = (reason) => {
						if (wire.end === end) {
							wire.end = undefined;
							options.onConnected?.(false);
						}
						events.end(reason);
					};
					const opened = await options.transport(token, { ...events, end }, signal);
					wire.end = end;
					options.onConnected?.(true);
					return {
						write: (data) => opened.write(data),
						close: () => {
							if (wire.end === end) {
								wire.end = undefined;
								options.onConnected?.(false);
							}
							return opened.close();
						},
					};
				},
			});
			this.#options = options;
			this.#wire = wire;
		}

		get connected(): boolean {
			return this.#wire.end !== undefined;
		}

		/** What the daemon said of its machine, which doesn't change: asked once, and never what wakes it again. */
		override async info(signal?: AbortSignal): Promise<RemoteInfo> {
			if (this.#info === undefined) {
				this.#info = await super.info(signal);
				this.#worked();
			}
			return this.#info;
		}

		override session(): Promise<number> {
			return this.#work(() => super.session());
		}

		override request(op: string, json: Json, options: Options = {}): Promise<Reply> {
			if (op === "watch" || op === "ptyAttach" || (op === "pty" && json.keep !== undefined))
				return this.#hold(op, json, options);
			if (op === "ptyWrite" || op === "ptyResize" || op === "ptyForeground") {
				const held = this.#heldAs(json.target, options.session);
				if (held !== undefined) return this.#ofTerminal(held, op, json, options);
			}
			// Requests from the machine (`connectionFetch`) go through one program that never ends: only what it says is work.
			if (op === "process" && this.#isHttp(json))
				return super.request(op, json, {
					...options,
					onEvent: (event, payload) => {
						this.#worked();
						options.onEvent?.(event, payload);
					},
				});
			return this.#work(async () => {
				const reply = await super.request(op, json, options);
				// An open file is work under way: its reader comes back for the rest. A search is asked again when it is lost.
				if ((op === "open" || op === "opendir" || op === "write") && typeof reply.json.handle === "number")
					this.#handles.add(reply.json.handle);
				if ((op === "close" || op === "commit") && typeof json.handle === "number")
					this.#handles.delete(json.handle);
				return reply;
			}, options.session === undefined);
		}

		override async close(): Promise<void> {
			this.#closed = true;
			clearTimeout(this.#timer);
			await super.close();
			// Those of a live connection were refused with it.
			for (const held of this.#held) if (held.attempt === undefined) held.settle.reject(new Error("Closed"));
		}

		/** Runs `work`, connected and with what was parked going on again; the idle time starts over after it. */
		async #work<T>(work: () => Promise<T>, connects = true): Promise<T> {
			this.#working++;
			this.#worked();
			try {
				if (connects) void this.#resume().catch(() => {});
				return await work();
			} finally {
				this.#working--;
				this.#worked();
			}
		}

		#worked(): void {
			this.#workedAt = Date.now();
			if (this.#closed || this.#timer !== undefined) return;
			this.#restAfter(this.#options.idleMs);
		}

		#restAfter(ms: number): void {
			clearTimeout(this.#timer);
			this.#timer = setTimeout(() => {
				this.#timer = undefined;
				void this.#rest();
			}, ms);
			this.#timer.unref();
		}

		/** Parks once nobody worked for long enough; else looks again when that could be. */
		async #rest(): Promise<void> {
			if (this.#closed || !this.connected) return;
			const { idleMs, programIdleMs } = this.#options;
			const left = this.#workedAt + idleMs - Date.now();
			if (left > 0) return this.#restAfter(left);
			// Under way: its end starts the idle time over.
			if (this.#working > 0) return;
			if (this.#handles.size > 0) return this.#restAfter(idleMs);
			const terminals = [...this.#held].filter((held) => held.kept !== undefined);
			await Promise.all(terminals.map((held) => this.#look(held)));
			const runningUntil = Math.max(
				0,
				...terminals.filter((held) => held.front.kind !== "program").map((held) => held.outputAt + programIdleMs),
			);
			if (runningUntil > Date.now()) return this.#restAfter(Math.min(idleMs, runningUntil - Date.now()));
			// Work that came while the terminals were asked.
			if (this.#working > 0 || this.#workedAt + idleMs > Date.now()) return this.#worked();
			this.#park();
		}

		/** Asks what runs in terminal `held`; one that can't say is left as it was. */
		async #look(held: Held): Promise<void> {
			const ids = held.attempt?.ids;
			if (ids === undefined) return;
			try {
				held.front = (await super.request("ptyForeground", { target: ids.id }, { session: ids.session })).json;
			} catch {
				// It ended, or the connection did: both are told elsewhere.
			}
		}

		#park(): void {
			for (const held of this.#held) {
				if (held.attempt === undefined) continue;
				held.attempt.parked = true;
				held.attempt = undefined;
			}
			this.#handles.clear();
			this.#wire.end?.("Parked");
		}

		/** Connects, and has every parked request go on. */
		#resume(): Promise<void> {
			if (![...this.#held].some((held) => held.attempt === undefined)) return Promise.resolve();
			this.#resuming ??= (async () => {
				try {
					await super.session();
					const parked = [...this.#held].filter((held) => held.attempt === undefined);
					await Promise.all(parked.map((held) => this.#again(held)));
				} finally {
					this.#resuming = undefined;
				}
			})();
			return this.#resuming;
		}

		#hold(op: string, json: Json, options: Options): Promise<Reply> {
			const { promise, resolve, reject } = Promise.withResolvers<Reply>();
			const held: Held = {
				op,
				json,
				options,
				known: undefined,
				attempt: undefined,
				kept:
					op === "ptyAttach" && typeof json.scope === "string" && typeof json.id === "string"
						? { scope: json.scope, id: json.id }
						: undefined,
				next: typeof json.from === "number" ? json.from : 0,
				size: undefined,
				outputAt: Date.now(),
				front: { kind: "program" },
				settle: { resolve, reject },
			};
			this.#held.add(held);
			const aborted = () => {
				// Parked, no daemon is there to answer the cancel.
				if (held.attempt === undefined) reject(Object.assign(new Error("aborted"), { code: "aborted" }));
				else held.attempt.abort.abort();
			};
			options.signal?.addEventListener("abort", aborted, { once: true });
			void this.#work(() => this.#attempt(held, op, json, true)).catch(() => {});
			return promise.finally(() => {
				this.#held.delete(held);
				options.signal?.removeEventListener("abort", aborted);
				this.#worked();
			});
		}

		/** Sends `held` to the daemon there is now; resolves once it is ready. Its loss, if it isn't parked, is its maker's. */
		#attempt(held: Held, op: string, json: Json, first: boolean): Promise<void> {
			const attempt: Attempt = {
				parked: false,
				ids: undefined,
				abort: new AbortController(),
				ready: Promise.withResolvers<void>(),
			};
			held.attempt = attempt;
			if (held.options.signal?.aborted) attempt.abort.abort();
			super
				.request(op, json, {
					signal: attempt.abort.signal,
					onStart: (id, session) => {
						attempt.ids = { id, session };
						if (!first) return;
						held.known = attempt.ids;
						held.options.onStart?.(id, session);
					},
					onEvent: (event, payload) => {
						if (!attempt.parked) this.#onEvent(held, attempt, event, payload, first);
					},
				})
				.then(
					(reply) => {
						attempt.ready.resolve();
						held.settle.resolve(reply);
					},
					(error: unknown) => {
						attempt.ready.reject(error);
						if (!attempt.parked) held.settle.reject(error);
					},
				);
			attempt.ready.promise.catch(() => {});
			return attempt.ready.promise;
		}

		#onEvent(held: Held, attempt: Attempt, event: Json, payload: Uint8Array, first: boolean): void {
			if (event.kind === "output") {
				if (typeof event.offset === "number") held.next = event.offset + payload.length;
				held.outputAt = Date.now();
				this.#worked();
			}
			if (event.kind === "started" && typeof event.kept === "string" && typeof held.json.keep === "object")
				held.kept = { scope: String((held.json.keep as { scope?: unknown }).scope), id: event.kept };
			const ready = event.kind === "ready" || event.kind === "started" || event.kind === "attached";
			// Its maker was told the first time.
			if (!ready || first) held.options.onEvent?.(event, payload);
			if (ready) attempt.ready.resolve();
		}

		/** Parked `held` goes on, on a new daemon. */
		async #again(held: Held): Promise<void> {
			try {
				if (held.op === "watch") {
					await this.#attempt(held, "watch", held.json, false);
					// What changed meanwhile wasn't seen.
					held.options.onEvent?.({ kind: "change", overflow: true }, NOTHING);
					return;
				}
				if (held.kept === undefined) throw new Error("A terminal parked before it started");
				await this.#attempt(held, "ptyAttach", { ...held.kept, from: held.next }, false);
				const ids = held.attempt?.ids;
				if (held.size !== undefined && ids !== undefined)
					await super.request("ptyResize", { ...held.size, target: ids.id }, { session: ids.session });
			} catch {
				// Its maker heard of it, or it was parked again.
			}
		}

		#heldAs(target: unknown, session: number | undefined): Held | undefined {
			for (const held of this.#held)
				if (held.known !== undefined && held.known.id === target && held.known.session === session) return held;
			return undefined;
		}

		/** What a terminal's page asks of it: a key wakes the machine, its size and what runs in it never do. */
		#ofTerminal(held: Held, op: string, json: Json, options: Options): Promise<Reply> {
			const now = async (): Promise<Reply> => {
				await held.attempt?.ready.promise;
				const ids = held.attempt?.ids;
				if (ids === undefined) throw new Error("The terminal isn't attached");
				return super.request(op, { ...json, target: ids.id }, { ...options, session: ids.session });
			};
			if (op === "ptyWrite")
				return this.#work(async () => {
					await this.#resume();
					return now();
				}, false);
			if (op === "ptyResize") held.size = { cols: Number(json.cols), rows: Number(json.rows) };
			if (held.attempt !== undefined) return now();
			return Promise.resolve({ json: op === "ptyForeground" ? held.front : {}, payload: NOTHING, session: 0 });
		}

		#isHttp(json: Json): boolean {
			return Array.isArray(json.argv) && json.argv[0] === this.#info?.exe && json.argv[1] === "http";
		}
	};
}
