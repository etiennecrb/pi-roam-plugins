// What each machine has: its token's place in Pi's vault, its sandboxes, and the setup scripts of its places. Server code
// of this plugin only: it checks no caller.

import {
	arr,
	bool,
	type FacetHost,
	int,
	map,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	type Static,
	str,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import { ForwardName, Opened, Port } from "@earendil-works/pi-roam/v1/ports";
import { spritesPlugin } from "./plugin.ts";

/** The site a sandbox shows at its own address at Fly, and how its forward was opened. */
const Preview = obj({ port: Port, name: ForwardName, opened: Opened, url: str() });
export type Preview = Static<typeof Preview>;

/**
 * A sandbox, by the session it was made for. `settled`: what it starts with is chosen, `from`: the build whose disk it
 * copies (`""`: none). `made`: Fly has it. `left`: its session is gone. `users`: the other sessions that work in it, as
 * duplicates of the first do. `preview`: none shown, when `null`.
 */
const Box = obj({
	settled: bool(),
	from: str(),
	made: bool(),
	left: bool(),
	users: arr(str()),
	preview: union([Preview, nul()]),
});
export type Box = Static<typeof Box>;

/** One run of a setup script in a Sprite of its own. `endedAt`: `0` while it runs. `log`: the end of what it printed. */
const Build = obj({ id: str(), script: str(), startedAt: int(), endedAt: int(), ok: bool(), log: str() });
export type Build = Static<typeof Build>;

/** A place's setup script, its last build, and the last that worked, whose disk new sessions start with. */
const Setup = obj({
	script: str(),
	build: Build,
	ready: union([obj({ id: str(), script: str(), at: int() }), nul()]),
});
export type Setup = Static<typeof Setup>;

/**
 * `expires`: when its token ends, `0` if it doesn't. `setups`: by place. `gone`: the builds nobody needs any more, whose
 * Sprites are still to be deleted.
 */
const Kept = obj({ secret: str(), expires: int(), setups: map(Setup), gone: arr(str()), boxes: map(Box) });
export type Kept = Static<typeof Kept>;

/** Version 3 had no previews. */
type KeptThen = Omit<Kept, "boxes"> & { boxes: Record<string, Omit<Box, "preview">> };
const fromThen = (kept: KeptThen): Kept => ({
	...kept,
	boxes: Object.fromEntries(Object.entries(kept.boxes).map(([box, row]) => [box, { ...row, preview: null }])),
});

/** Versions 1 and 2 had templates: sessions' own disks, which those sessions keep. Nothing says how one was made. */
type KeptBefore = {
	secret: string;
	expires: number;
	boxes: Record<string, { settled?: boolean; made: boolean; left: boolean; users: string[] }>;
};
const fromBefore = ({ secret, expires, boxes }: KeptBefore): Kept => ({
	secret,
	expires,
	setups: {},
	gone: [],
	boxes: Object.fromEntries(
		Object.entries(boxes).map(([box, { settled = true, made, left, users }]) => [
			box,
			{ settled, from: "", made, left, users, preview: null },
		]),
	),
});

/** What version `from` kept, as it is now. */
export function migrated(old: unknown, from: number): { machines: Record<string, Kept> } {
	const { machines } = old as { machines: Record<string, KeptBefore | KeptThen> };
	const now = (kept: KeptBefore | KeptThen) =>
		from === 3 ? fromThen(kept as KeptThen) : fromBefore(kept as KeptBefore);
	return { machines: Object.fromEntries(Object.entries(machines).map(([id, kept]) => [id, now(kept)])) };
}

const Rows = spritesPlugin.document("machines", {
	schema: obj({ machines: map(Kept) }),
	version: 4,
	migrate: (old, from) => migrated(old, from),
	initial: () => ({ machines: {} }),
	persist: true,
	checkpointWhen: () => true,
});

const At = { machine: ThingId, box: str() };
const In = { machine: ThingId, place: str() };
/** A new build's id, and the time. */
const Started = { id: str(), at: int() };

export const Machines = spritesPlugin.local("store", {
	version: 4,
	params: {},
	members: {
		machines: map(Kept),
		keep: method(obj({ machine: ThingId, secret: str(), expires: int() }), nul()),
		forget: method(obj({ machine: ThingId }), nul()),

		/** A sandbox for session `box`, still to be made; nothing when it has one. */
		add: method(obj(At), nul()),
		/** `box` starts with what `place`'s setup script made (`""`: with nothing). Chosen once. */
		settle: method(obj({ ...At, place: str() }), nul()),
		made: method(obj(At), nul()),
		use: method(obj({ ...At, session: str() }), nul()),
		/** Session `session` is gone for good: from its own sandbox, and from those it used. */
		leave: method(obj({ session: str() }), nul()),
		drop: method(obj(At), nul()),
		/** What `box` shows at its address; `null`: nothing any more. */
		show: method(obj({ ...At, preview: union([Preview, nul()]) }), nul()),

		/** `place`'s setup script (`""`: none any more), to be built as `id`, unless it is the one there and works. */
		save: method(obj({ ...In, ...Started, script: str() }), nul()),
		/** Has `place`'s script built again, as `id`. */
		build: method(obj({ ...In, ...Started }), nul()),
		/** Build `id` ended. Another began meanwhile: nobody needs this one. */
		built: method(obj({ ...In, ...Started, ok: bool(), log: str() }), nul()),
		/** Build `id`'s Sprite is deleted. */
		cleared: method(obj({ machine: ThingId, id: str() }), nul()),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Machines, (_params, self) => {
		const rows = self.document(Rows);
		type Change = (machines: Record<string, Kept>) => void;
		const change = (fn: Change, ctx: Parameters<typeof self.tx>[1]) =>
			self.tx(async (tx) => {
				fn((await tx.draft(rows)).machines as Record<string, Kept>);
				return null;
			}, ctx);
		const begin = (kept: Kept, place: string, script: string, { id, at }: { id: string; at: number }) => {
			const { build, ready = null } = kept.setups[place] ?? {};
			if (build !== undefined && build.id !== ready?.id) kept.gone.push(build.id);
			kept.setups[place] = {
				script,
				build: { id, script, startedAt: at, endedAt: 0, ok: false, log: "" },
				ready: ready === null ? null : { ...ready },
			};
		};
		return {
			machines: self.derive([rows], ([{ machines }]) => machines),
			keep: ({ machine, secret, expires }, ctx) =>
				change((machines) => {
					const { setups = {}, gone = [], boxes = {} } = machines[machine] ?? {};
					machines[machine] = { secret, expires, setups, gone, boxes };
				}, ctx),
			forget: ({ machine }, ctx) =>
				change((machines) => {
					delete machines[machine];
				}, ctx),

			add: ({ machine, box }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					if (kept === undefined || kept.boxes[box] !== undefined) return;
					kept.boxes[box] = { settled: false, from: "", made: false, left: false, users: [], preview: null };
				}, ctx),
			settle: ({ machine, box, place }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					const row = kept?.boxes[box];
					if (row === undefined || row.settled) return;
					row.from = kept?.setups[place]?.ready?.id ?? "";
					row.settled = true;
				}, ctx),
			made: ({ machine, box }, ctx) =>
				change((machines) => {
					const row = machines[machine]?.boxes[box];
					if (row !== undefined) row.made = true;
				}, ctx),
			use: ({ machine, box, session }, ctx) =>
				change((machines) => {
					const row = machines[machine]?.boxes[box];
					if (row !== undefined && !row.users.includes(session)) row.users.push(session);
				}, ctx),
			leave: ({ session }, ctx) =>
				change((machines) => {
					for (const { boxes } of Object.values(machines))
						for (const [box, row] of Object.entries(boxes)) {
							if (box === session) row.left = true;
							if (row.users.includes(session)) row.users = row.users.filter((user) => user !== session);
						}
				}, ctx),
			drop: ({ machine, box }, ctx) =>
				change((machines) => {
					delete machines[machine]?.boxes[box];
				}, ctx),
			show: ({ machine, box, preview }, ctx) =>
				change((machines) => {
					const row = machines[machine]?.boxes[box];
					if (row !== undefined) row.preview = preview;
				}, ctx),

			save: ({ machine, place, script, ...started }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					if (kept === undefined) return;
					const { build, ready, script: now } = kept.setups[place] ?? {};
					if (script === "") {
						kept.gone.push(...new Set([build?.id, ready?.id].filter((id) => id !== undefined)));
						delete kept.setups[place];
					} else if (now !== script || (build?.endedAt !== 0 && build?.ok === false))
						begin(kept, place, script, started);
				}, ctx),
			build: ({ machine, place, ...started }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					const setup = kept?.setups[place];
					if (kept !== undefined && setup !== undefined) begin(kept, place, setup.script, started);
				}, ctx),
			built: ({ machine, place, id, at, ok, log }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					const setup = kept?.setups[place];
					if (kept === undefined) return;
					if (setup === undefined || setup.build.id !== id) {
						if (!kept.gone.includes(id)) kept.gone.push(id);
						return;
					}
					Object.assign(setup.build, { endedAt: at, ok, log });
					if (!ok) kept.gone.push(id);
					else {
						if (setup.ready !== null) kept.gone.push(setup.ready.id);
						setup.ready = { id, script: setup.build.script, at };
					}
				}, ctx),
			cleared: ({ machine, id }, ctx) =>
				change((machines) => {
					const kept = machines[machine];
					if (kept !== undefined) kept.gone = kept.gone.filter((one) => one !== id);
				}, ctx),
		};
	});
}
