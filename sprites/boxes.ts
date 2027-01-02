// A machine's sandboxes: made when a session starts, as a copy of what its project's setup script made, and deleted with
// the session. Every one has its session's folder at the same path, so the many of them read as one machine
// (`routing.ts`).

import { randomBytes } from "node:crypto";
import { stripVTControlCharacters } from "node:util";
import {
	type Context,
	type FolderPath,
	type Reference,
	type ThingId,
	until,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Connection, RemoteExecutionEnv, type TransportEvents } from "@earendil-works/pi-roam/v1/server";
import { scratchRootOf } from "@earendil-works/pi-roam/v1/server/environments";
import { type Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import type { Places } from "./places.ts";
import { addressOf, checkpoint, makeSprite, openSprite, PREFIX, removeSprite, type Stream } from "./sprites.ts";
import type { Box, Build, Machines } from "./store.ts";

/** A sandbox's name here: the id of the session it was made for. */
export type BoxName = string;

/** What is the same in every sandbox, known without waking one: pi-env's folders, in a Sprite's home. */
export type Layout = { readonly home: FolderPath; readonly uploads: string };

const HOME = "/home/sprite" as FolderPath;
export const LAYOUT: Layout = { home: HOME, uploads: `${HOME}/.local/share/pi/uploads` };

/** A build's own name in its Sprite: its folder's, which a copy gives its session, and its checkpoint's. */
const BUILT = "setup";
/** How long a setup script may take. */
const BUILD_MS = 15 * 60_000;
/** When what it made is too old: packages and the repository moved on. */
const STALE_MS = 48 * 60 * 60_000;
/** How much of what it printed is kept, in characters: its end, where it says what went wrong. */
const LOG = 16_000;

const newBuild = () => ({ id: randomBytes(4).toString("hex"), at: Date.now() });

/** Sandboxes being made, by Sprite: whoever needs one waits for the same call. */
export type Making = Map<string, Promise<void>>;

/** What a machine's sandboxes are kept and made with. */
export type Parts = {
	readonly store: Reference<typeof Machines>;
	readonly secrets: Reference<typeof Secrets>;
	readonly places: Reference<typeof Places>;
};

export class Boxes {
	readonly #machine: ThingId;
	readonly #store: Reference<typeof Machines>;
	readonly #secrets: Reference<typeof Secrets>;
	readonly #places: Reference<typeof Places>;
	readonly #making: Making;

	constructor(machine: ThingId, { store, secrets, places }: Parts, making: Making) {
		this.#machine = machine;
		this.#store = store;
		this.#secrets = secrets;
		this.#places = places;
		this.#making = making;
	}

	#kept() {
		return this.#store.machines.value?.[this.#machine];
	}

	row(box: BoxName): Box | undefined {
		return this.#kept()?.boxes[box];
	}

	names(): readonly BoxName[] {
		return Object.keys(this.#kept()?.boxes ?? {});
	}

	/** Its Sprite's name, the same each time: a call cut short finds again what it made. */
	sprite(box: BoxName): string {
		return `${PREFIX}${this.#machine.replaceAll("-", "").slice(-8)}-${box}`.toLowerCase();
	}

	/** The sandbox session `session` works in: its own, or the one of the session it is a duplicate of. */
	of(session: string): BoxName | undefined {
		const rows = Object.entries(this.#kept()?.boxes ?? {});
		return rows.find(([box, { users }]) => box === session || users.includes(session))?.[0];
	}

	address(box: BoxName, context: Context): Promise<string> {
		return this.#withToken((token) => addressOf(this.sprite(box), token), context);
	}

	/** Gives session `box` a sandbox. It is made meanwhile: a new session waits for it only once it needs it. */
	async make(box: BoxName, context: Context): Promise<void> {
		await this.#store.add({ machine: this.#machine, box }, context);
		// Told to whoever needs it first, which tries again.
		void this.#ready(box, context).catch(() => {});
	}

	#ready(box: BoxName, context: Context): Promise<void> {
		const row = this.row(box);
		if (row === undefined) return Promise.reject(new Error("This session has no sandbox"));
		if (row.made) return Promise.resolve();
		const name = this.sprite(box);
		const under = this.#making.get(name);
		if (under !== undefined) return under;
		const making = (async () => {
			if (!row.settled) {
				const places = await this.#places.of({ session: box }, context);
				const place = places.find((one) => this.#kept()?.setups[one] !== undefined) ?? "";
				if (place !== "") await this.#prepared(place, context);
				await this.#store.settle({ machine: this.#machine, box, place }, context);
			}
			const from = this.row(box)?.from ?? "";
			const copied = from === "" ? undefined : { name: this.#buildSprite(from), checkpoint: BUILT };
			await this.#withToken((token) => makeSprite(name, copied, token), context);
			await this.#store.made({ machine: this.#machine, box }, context);
		})().finally(() => this.#making.delete(name));
		this.#making.set(name, making);
		return making;
	}

	/**
	 * Waits for a new script of `place`'s that is being built: who changed it wants it. One that is only old is built
	 * again for the sessions after this one.
	 */
	async #prepared(place: string, context: Context): Promise<void> {
		const waits = withAbortSignal(AbortSignal.timeout(BUILD_MS + 2 * 60_000), context);
		await until(this.#store.machines, () => !this.#isNewBuilding(place), waits).catch(() => {});
		const { build, ready } = this.#kept()?.setups[place] ?? {};
		if (ready && build?.endedAt !== 0 && Date.now() - ready.at > STALE_MS) await this.build(place, context);
	}

	#isNewBuilding(place: string): boolean {
		const setup = this.#kept()?.setups[place];
		return setup !== undefined && setup.build.endedAt === 0 && setup.ready?.script !== setup.script;
	}

	/** Connects to `box`'s sandbox, made first if it isn't yet. */
	async open(
		box: BoxName,
		nonce: string,
		events: TransportEvents,
		signal: AbortSignal,
		context: Context,
	): Promise<Stream> {
		await this.#ready(box, context);
		const from = this.row(box)?.from === "" ? "" : BUILT;
		const folder = { scratch: scratchRootOf(LAYOUT), own: box, from };
		return this.#withToken(
			(token) => openSprite({ name: this.sprite(box), folder, token }, nonce, events, signal),
			context,
		);
	}

	#buildSprite(id: string): string {
		return this.sprite(`setup-${id}`);
	}

	/** Makes `script` what new sessions in `place`, and below it, start with; `""`: none of its own. */
	async save(place: string, script: string, context: Context): Promise<void> {
		await this.#store.save({ machine: this.#machine, place, script, ...newBuild() }, context);
	}

	/** Has `place`'s script run again: `run` does, once the store says so. */
	async build(place: string, context: Context): Promise<void> {
		await this.#store.build({ machine: this.#machine, place, ...newBuild() }, context);
	}

	/** Runs build `id` of `place`'s script, in an empty Sprite whose disk is then kept for the sessions' to copy. */
	async run(place: string, { id, script }: Build, context: Context): Promise<void> {
		const name = this.#buildSprite(id);
		let log = "";
		let ok = false;
		try {
			await this.#withToken((token) => makeSprite(name, undefined, token), context);
			const folder = { scratch: scratchRootOf(LAYOUT), own: BUILT, from: "" };
			const connection = new Connection({
				transport: (nonce, events, signal) =>
					this.#withToken((token) => openSprite({ name, folder, token }, nonce, events, signal), context),
			});
			try {
				const cwd = `${folder.scratch}/${BUILT}`;
				const env = new RemoteExecutionEnv({ connection, id: name, cwd });
				const file = `${LAYOUT.home}/.cache/pi-roam/setup.sh`;
				const written = await env.writeFile(file, script, context);
				if (!written.ok) throw written.error;
				const ran = await env.exec(
					["bash", "-eo", "pipefail", file],
					{
						cwd,
						env: { TERM: "dumb" },
						timeout: BUILD_MS / 1000,
						onOutput: (text) => {
							log = (log + text).slice(-LOG);
						},
					},
					context,
				);
				if (!ran.ok)
					log +=
						ran.error.code === "timeout" ? `\nStopped after ${BUILD_MS / 60_000} minutes.` : ran.error.message;
				else if (ran.value.exitCode !== 0) log += `\nIt ended with exit code ${ran.value.exitCode}.`;
				else ok = true;
			} finally {
				await connection.close();
			}
			if (ok) await this.#withToken((token) => checkpoint(name, BUILT, "Pi: a setup script's", token), context);
		} catch (error) {
			ok = false;
			log += `\n${error instanceof Error ? error.message : error}`;
		}
		// Pi stops, which says nothing of the script: it runs again once Pi is back.
		if (context.abortSignal?.aborted) return;
		const plain = stripVTControlCharacters(log).trim();
		await this.#store.built({ machine: this.#machine, place, id, at: Date.now(), ok, log: plain }, context);
	}

	/**
	 * Deletes the sandboxes nobody works in any more, the builds nobody copies, and the scripts of places that are gone.
	 * Those that fail stay for the next time.
	 */
	async sweep(context: Context): Promise<void> {
		const places = Object.keys(this.#kept()?.setups ?? {});
		const there = places.length === 0 ? [] : await this.#places.there({ places }, context);
		for (const place of places) if (!there.includes(place)) await this.save(place, "", context);
		for (const [box, row] of Object.entries(this.#kept()?.boxes ?? {})) {
			if (!row.left || row.users.length > 0) continue;
			await this.#making.get(this.sprite(box))?.catch(() => {});
			await this.#withToken((token) => removeSprite(this.sprite(box), token), context);
			await this.#store.drop({ machine: this.#machine, box }, context);
		}
		for (const id of this.#kept()?.gone ?? []) {
			// One being copied right now.
			if (Object.values(this.#kept()?.boxes ?? {}).some(({ made, from }) => !made && from === id)) continue;
			await this.#withToken((token) => removeSprite(this.#buildSprite(id), token), context);
			await this.#store.cleared({ machine: this.#machine, id }, context);
		}
	}

	async #withToken<T>(use: (token: string) => Promise<T>, context: Context): Promise<T> {
		const kept = this.#kept();
		if (kept === undefined) throw new Error("This machine has no access to Fly");
		if (kept.expires !== 0 && kept.expires < Date.now())
			throw new Error("This machine's access to Fly ended: give it a new token in its Settings");
		const at = { thing: this.#machine, token: kept.secret };
		const token = await withSecret(
			this.#secrets,
			at,
			(bytes) => JSON.parse(new TextDecoder().decode(bytes)) as string,
			context,
		);
		return use(token);
	}
}
