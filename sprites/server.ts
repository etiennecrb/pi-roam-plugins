// The Fly Sprites machine on Pi's server: its connector, which reads many sandboxes as one machine, its access to Fly in Pi's
// vault, and the workers' way in. A session's sandbox goes with the session.

import { PassThrough } from "node:stream";
import {
	type AdmitSelf,
	agentTool,
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	invalid,
	isChordError,
	type PersonId,
	type PiRoamPrincipal,
	reportError,
	type Self,
	type ThingId,
	until,
	untilAborted,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import {
	Connection,
	callerOfPrincipal,
	givesTo,
	RemoteExecutionEnv,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { CredentialFlows, saveSignInCredential } from "@earendil-works/pi-roam/v1/server/auth";
import {
	keptTerminals,
	type MachineConnection,
	MachineHosts,
	machineAvailable,
	machineGone,
	machineStatus,
} from "@earendil-works/pi-roam/v1/server/environments";
import { Secrets } from "@earendil-works/pi-roam/v1/server/secrets";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { Boxes, type BoxName, LAYOUT, type Making } from "./boxes.ts";
import { Channel, FlySprites, type SetupRun, SPRITES_FLOW, type SpritesSetup, Where } from "./contract.ts";
import { type Access, spritesFlow } from "./flow.ts";
import { serveForwards } from "./forwards.ts";
import { messages } from "./messages.ts";
import { type ParkingConnection, parking } from "./parking.ts";
import { Places, servePlaces } from "./places.ts";
import { spritesPlugin } from "./plugin.ts";
import { boxOf, routingEnv, routingTerminals } from "./routing.ts";
import type { Stream } from "./sprites.ts";
import { type Kept, Machines, type Setup, serveStore } from "./store.ts";

const Parking = parking(Connection);

/** How long nobody works before a sandbox may sleep, in seconds: Fly waits 30 more. */
const IDLE = {
	idleMs: 1000 * Number(process.env.PI_FLY_SPRITES_IDLE ?? 60),
	programIdleMs: 1000 * Number(process.env.PI_FLY_SPRITES_PROGRAM_IDLE ?? 900),
};

const ASK_ELEVATION = agentTool(Workspace.name, "ask-elevation");

/** How long a reader waits for a setup script that runs: shorter than what may cut its call. */
const WAIT_MS = 90_000;

/** Between two tries to delete what couldn't be. */
const SWEEP_MS = 60 * 60_000;

/** The machine as Pi's server has it: nothing wakes until something in a sandbox is asked for. */
function connected(machine: MachineId, boxes: Boxes): MachineConnection {
	const connections = new Map<BoxName, ParkingConnection>();
	const connection = (box: BoxName) => {
		const kept = connections.get(box);
		if (kept !== undefined) return kept;
		const opened = new Parking({
			...IDLE,
			transport: (token, events, signal) => boxes.open(box, token, events, signal, BACKGROUND_CONTEXT),
		});
		connections.set(box, opened);
		return opened;
	};
	const names = () => boxes.names();
	const id = `${FlySprites.name}:${machine}`;
	return {
		host: {
			env: routingEnv({
				id,
				layout: LAYOUT,
				names,
				make: (box, context) => boxes.make(box, context),
				env: (box) => new RemoteExecutionEnv({ connection: connection(box), id: `${id}:${box}`, cwd: "/" }),
			}),
			home: LAYOUT.home,
			hidden: [],
			platform: "posix",
			uploads: LAYOUT.uploads,
			// No session is named, so no sandbox is meant.
			fetch: () => Promise.reject(new Error("A sandbox sends requests for its own session only")),
			terminals: routingTerminals(LAYOUT, {
				names,
				terminals: (box) => keptTerminals(connection(box)),
				awake: (box) => connections.get(box)?.connected === true,
			}),
		},
		close: () => {
			for (const opened of connections.values()) void opened.close();
			connections.clear();
		},
	};
}

const refused = deny("sprites: the session's agents may not work on this machine");

/** Lets in the worker of session `workspace` while its agents may work on `machine`. */
function admitWorker(workspace: WorkspaceId, machine: MachineId, principal: PiRoamPrincipal, self: AdmitSelf) {
	const caller = callerOfPrincipal(principal);
	if (principal.kind !== "worker" || caller.kind !== "agent" || workspace !== principal.session)
		return constant(refused);
	return self.derive([givesTo(self, workspace, caller)], ([answers]) => {
		const answer = Object.hasOwn(answers, machine) ? answers[machine] : undefined;
		return answer?.kind === FlySprites.name && machineAvailable(caller, answer) ? allow({}) : refused;
	});
}

/** How a setup stands, for whoever reads it. */
function runOf(setup: Setup | undefined): SetupRun {
	if (setup === undefined) return { status: "none", startedAt: 0, seconds: 0, older: false };
	const { build, ready, script } = setup;
	const status = build.endedAt === 0 ? "building" : build.ok ? "ready" : "failed";
	const seconds = Math.round(((build.endedAt || Date.now()) - build.startedAt) / 1000);
	const older = ready !== null && ready.script !== script;
	return { status, startedAt: build.startedAt, seconds, older };
}

function mayNot(place: WorkspaceId, to: "read" | "write") {
	const needs =
		to === "read" ? "a role there" : `Editor there (agents: Admin, for which ${ASK_ELEVATION} asks a person)`;
	return forbidden(`sprites: you may not ${to} the setup script of ${place}: it needs ${needs}`, {
		message: messages.message("mayNotSetup"),
	});
}

/** What Settings shows of a machine. */
function setupOf(kept: Kept | undefined): SpritesSetup {
	const rows = Object.entries(kept?.boxes ?? {}).filter(([, { made }]) => made);
	return {
		expires: kept?.expires ?? 0,
		setups: Object.entries(kept?.setups ?? {}).map(([place, setup]) => ({ place, run: runOf(setup) })),
		sprites: rows.map(([box, { left }]) => ({ box, why: left ? ("shared" as const) : ("session" as const) })),
	};
}

/** Puts what a person's finished sign-in holds in the vault, for `machine`. */
async function keep(
	machine: ThingId,
	by: { readonly kind: string; readonly person?: PersonId },
	attempt: AttemptId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	if (by.kind !== "person" || by.person === undefined) throw invalid("args", "sprites: only a person gives access");
	const { token: secret, metadata } = await saveSignInCredential(
		{ person: by.person, attempt, flow: SPRITES_FLOW, thing: machine, binding: "unbound" },
		(credential) => {
			const { token, expires } = credential as Access;
			return { value: token, metadata: expires };
		},
		ctx,
	);
	await (await ctx.get(Machines, {})).keep({ machine, secret, expires: metadata }, ctx);
	await (await ctx.get(Secrets, {})).keepOnly({ thing: machine, tokens: [secret] }, ctx);
}

export default defineFacet((host, facet) => {
	serveStore(host);
	servePlaces(host);
	facet.contribute(CredentialFlows, [spritesFlow]);
	const making: Making = new Map();
	/** Called while its object is made: a machine's sandboxes, for any machine. */
	const boxesIn = (self: Pick<Self<PiRoamPrincipal>, "get">) => {
		const from = { store: self.get(Machines, {}), secrets: self.get(Secrets, {}), places: self.get(Places, {}) };
		return { ...from, of: (machine: ThingId) => new Boxes(machine, from, making) };
	};
	const boxesFor = async (ctx: Ctx<PiRoamPrincipal>, machine: ThingId) => {
		const [store, secrets, places] = [ctx.get(Machines, {}), ctx.get(Secrets, {}), ctx.get(Places, {})];
		const from = { store: await store, secrets: await secrets, places: await places };
		return new Boxes(machine, from, making);
	};
	/** Deletes what nobody needs any more; what Fly refuses now is tried again within the hour. */
	const sweep = async (ctx: Ctx<PiRoamPrincipal>) => {
		const { machines } = await ctx.get(Machines, {});
		await until(machines, (now) => now !== undefined, ctx);
		for (const machine of Object.keys(machines.value ?? {}) as ThingId[])
			await (await boxesFor(ctx, machine)).sweep(ctx).catch((error: unknown) => {
				console.warn(
					`sprites: some sandboxes couldn't be deleted yet: ${error instanceof Error ? error.message : error}`,
				);
			});
	};

	thingServer(host, FlySprites, {
		implement: ({ thing, workspace, caller, self }) => {
			const { store, places, of } = boxesIn(self);
			/** Place `asked`, and it with those above it, nearest first (`In` of the contract). */
			const placeFor = async (asked: string, to: "read" | "write", ctx: Ctx<PiRoamPrincipal>) => {
				const own = caller.kind === "agent" ? ((await places.of({ session: workspace }, ctx))[0] ?? "") : workspace;
				const place = (asked === "" ? own : asked) as WorkspaceId;
				if (to === "write" || place !== own) {
					// Held as the caller: what they may do there is what it gives them.
					const held = await ctx.get(Workspace, { workspace: place }).catch((error: unknown) => {
						throw isChordError(error, "forbidden") ? mayNot(place, to) : error;
					});
					if (to === "write" && withTicks(held, "hide") === undefined) throw mayNot(place, to);
				}
				return { place, above: [place, ...(await places.of({ session: place }, ctx))] };
			};
			return {
				status: machineStatus(self, thing),
				setup: () => self.derive([store.machines], ([machines]) => setupOf(machines[thing])),
				renew: async ({ attempt }, ctx) => {
					await keep(thing, caller, attempt, ctx);
					await sweep(ctx);
					return null;
				},
				readSetup: async ({ place: asked, wait }, ctx) => {
					const { place, above } = await placeFor(asked, "read", ctx);
					const now = () => store.machines.value?.[thing]?.setups ?? {};
					const from = above.find((one) => now()[one] !== undefined) ?? "";
					if (wait) {
						const enough = withAbortSignal(AbortSignal.timeout(WAIT_MS), ctx);
						await until(store.machines, () => now()[from]?.build.endedAt !== 0, enough).catch(() => {});
					}
					const name = (one: string) => (one === "" ? Promise.resolve("") : places.name({ place: one }, ctx));
					const [own, fromName] = await Promise.all([name(place), name(from)]);
					const setup = now()[from];
					const { script = "", build } = setup ?? {};
					return { place, name: own, from, fromName, script, log: build?.log ?? "", run: runOf(setup) };
				},
				writeSetup: async ({ place: asked, script }, ctx) => {
					const { place } = await placeFor(asked, "write", ctx);
					await of(thing).save(place, script.trim() === "" ? "" : script, ctx);
					return null;
				},
				rebuildSetup: async ({ place: asked }, ctx) => {
					const { place } = await placeFor(asked, "write", ctx);
					if (store.machines.value?.[thing]?.setups[place] === undefined)
						throw invalid("args", "sprites: this place has no setup script of its own");
					await of(thing).build(place, ctx);
					return null;
				},
			};
		},
		making: ({ thing, input, by }, ctx) => keep(thing, by, input.attempt, ctx),
		// Its sandboxes stay at Fly, as its Settings say: nothing of a person's goes with a machine taken out of Pi.
		deleted: async (thing, ctx) => {
			await machineGone(thing, ctx);
			await (await ctx.get(Machines, {})).forget({ machine: thing }, ctx);
			await (await ctx.get(Secrets, {})).keepOnly({ thing }, ctx);
		},
	});

	facet.contribute(SessionRemoved, async (session, ctx) => {
		await (await ctx.get(Machines, {})).leave({ session }, ctx);
		await sweep(ctx);
	});
	contribute(host, spritesPlugin.id("sweeper"), (part) => {
		part.onLive(async (ctx) => {
			await sweep(ctx);
			const timer = setInterval(() => void sweep(ctx).catch(() => {}), SWEEP_MS);
			ctx.abortSignal?.addEventListener("abort", () => clearInterval(timer), { once: true });
		});
	});

	// Runs each setup script the store says is to be run, also one that Pi's stop cut short: in a new Sprite. And deletes
	// those nobody needs any more.
	contribute(host, spritesPlugin.id("builder"), (part) => {
		const { store, of } = boxesIn(part);
		const running = new Set<string>();
		let live: Ctx<PiRoamPrincipal> | undefined;
		// A change while it clears is one more round; what Fly refuses changes nothing, so this ends.
		let clearing = false;
		let again = false;
		const clear = async (ctx: Ctx<PiRoamPrincipal>) => {
			again = true;
			if (clearing) return;
			clearing = true;
			try {
				while (again) {
					again = false;
					await sweep(ctx);
				}
			} catch (error) {
				reportError("sprites: deleting old builds", error, ctx);
			} finally {
				clearing = false;
			}
		};
		const look = () => {
			const ctx = live;
			if (ctx === undefined) return;
			const machines = Object.entries(store.machines.value ?? {});
			if (machines.some(([, { gone }]) => gone.length > 0)) void clear(ctx);
			for (const [machine, { setups }] of machines)
				for (const [place, { build }] of Object.entries(setups)) {
					if (build.endedAt !== 0 || running.has(build.id)) continue;
					running.add(build.id);
					void of(machine as ThingId)
						.run(place, build, ctx)
						.catch((error: unknown) => {
							if (!ctx.abortSignal?.aborted) reportError("sprites: running a setup script", error, ctx);
						})
						.finally(() => running.delete(build.id));
				}
		};
		part.on(store.machines, look);
		part.onLive(async (ctx) => {
			await until(store.machines, (now) => now !== undefined, ctx);
			for (const [machine, { setups }] of Object.entries(store.machines.value ?? {}))
				for (const [place, { build }] of Object.entries(setups))
					if (build.endedAt === 0) await of(machine as ThingId).build(place, ctx);
			live = ctx;
			look();
			// What `ctx` holds is there until this answers.
			await untilAborted(ctx);
		});
	});

	contribute(host, spritesPlugin.id("connector"), (part) => {
		const { store, of } = boxesIn(part);
		part.contribute(MachineHosts, {
			kind: FlySprites.name,
			connect: async (machine, context) => {
				await until(store.machines, (now) => now !== undefined, context);
				return connected(machine, of(machine));
			},
		});
	});

	contribute(host, spritesPlugin.id("forwards"), (part) => {
		const { store, of } = boxesIn(part);
		serveForwards(part, store, of);
	});

	host.serve(
		Where,
		({ machine, workspace }, _principal, _admitted, self) => {
			const { store, of } = boxesIn(self);
			return {
				box: async ({ folder }, ctx) => {
					const box = boxOf(LAYOUT, folder);
					const row = box === undefined ? undefined : of(machine).row(box);
					if (box === undefined || row === undefined) return { box: "", ...IDLE };
					// A duplicated session works in the first one's sandbox, which then stays for it.
					if (box !== workspace && !row.users.includes(workspace))
						await store.use({ machine, box, session: workspace }, ctx);
					return { box, ...IDLE };
				},
				uploads: async () => LAYOUT.uploads,
			};
		},
		{ admit: ({ workspace, machine }, principal, self) => admitWorker(workspace, machine, principal, self) },
	);

	host.serve(
		Channel,
		({ machine, box, token }, _principal, _admitted, self) => {
			const { of } = boxesIn(self);
			const output = new PassThrough({ highWaterMark: 1024 * 1024 });
			const reader = output.iterator();
			let stream: Stream | undefined;
			const opened = self.open(
				async (ctx) => {
					stream = await of(machine).open(
						box,
						token,
						{
							// A worker slower than its sandbox holds it back, so Pi's server never fills with its output.
							data: (chunk) => {
								if (output.write(chunk)) return;
								stream?.pause();
								output.once("drain", () => stream?.resume());
							},
							log: () => {},
							end: () => void output.end(),
						},
						ctx.abortSignal ?? new AbortController().signal,
						ctx,
					);
					return stream;
				},
				(made) => made.close(),
			);
			return {
				read: async () => {
					const next = await reader.next();
					return next.done ? new Uint8Array() : new Uint8Array(next.value);
				},
				write: async ({ chunk }) => {
					opened.value.write(chunk);
					return null;
				},
			};
		},
		{ admit: ({ workspace, machine }, principal, self) => admitWorker(workspace, machine, principal, self) },
	);
});
