// Pi's port forwards on this machine: the site an agent runs in its session's Sprite, at the address Fly gives that
// Sprite. One site per Sprite, as it has one address short enough to exist (`preview.ts`); so two sessions may show the
// same port, each at its own. Pi's server only says what to show: the site's pages go from Fly to the browser.

import { createHash } from "node:crypto";
import { posix } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	type StoreSelf,
	type ThingId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Forward, ForwardId, MachineForwards } from "@earendil-works/pi-roam/v1/ports";
import { MachineConnections, scratchRootOf } from "@earendil-works/pi-roam/v1/server/environments";
import { ForwardCarriers } from "@earendil-works/pi-roam/v1/server/ports";
import { type Boxes, type BoxName, LAYOUT } from "./boxes.ts";
import { FlySprites } from "./contract.ts";
import { messages } from "./messages.ts";
import { PREVIEW } from "./preview.ts";
import type { Kept, Machines, Preview } from "./store.ts";

/** Brings the program, and runs it with what follows. */
const RUN = `
file="$HOME/.cache/pi-roam/preview.py"
printf %s "$1" > "$file.new"
mv "$file.new" "$file"
shift
exec /usr/bin/python3 "$file" "$@"`;

/** How long a Sprite may take to do it, in seconds, once awake. */
const CHANGE_S = 60;

/** The same for a sandbox each time, and a sandbox has one. */
const idOf = (box: BoxName) => createHash("sha256").update(box).digest("hex").slice(0, 24) as ForwardId;

const forwardOf = (box: BoxName, { port, name, opened, url }: Preview): Forward => ({
	forward: idOf(box),
	port,
	name,
	public: false,
	opened,
	url,
	publicUrl: null,
});

/** The forwards of `kept`'s sandboxes, or of `only` one. */
function forwardsOf(kept: Kept | undefined, only?: (box: BoxName) => boolean): MachineForwards {
	const rows = Object.entries(kept?.boxes ?? {}).filter(([box]) => only?.(box) ?? true);
	const forwards = rows.flatMap(([box, { preview }]) => (preview === null ? [] : [forwardOf(box, preview)]));
	return { status: { kind: "ready" }, forwards: forwards.sort((a, b) => a.port - b.port) };
}

/**
 * The session whose agent asks, if one does. Pi looks a port up among all of a machine's forwards when an agent closes
 * it, and says to the carrier only through the call's own context who asks.
 */
function sessionOf(context: Context): string | undefined {
	const { principal } = context as Partial<Ctx<PiRoamPrincipal>>;
	return principal?.kind === "worker" ? principal.session : undefined;
}

const refuse = (why: string, message: ReturnType<(typeof messages)["message"]>) =>
	invalid("args", `sprites: ${why}`, { message });

/** Contributes the machine's carrier from `part`, for the plugin's life. */
export function serveForwards(
	part: StoreSelf<PiRoamPrincipal>,
	store: Reference<typeof Machines>,
	boxesOf: (machine: ThingId) => Boxes,
): void {
	const keep = part.registry(MachineConnections);
	const kept = (machine: MachineId) => store.machines.value?.[machine];
	/** One change of a sandbox's address at a time: an agent may ask for two ports at once. */
	const changing = new Map<string, Promise<unknown>>();
	const inTurn = <T>(box: string, change: () => Promise<T>): Promise<T> => {
		const turn = (changing.get(box) ?? Promise.resolve()).then(change, change);
		const done = turn.catch(() => {}).finally(() => changing.get(box) === done && changing.delete(box));
		changing.set(box, done);
		return turn;
	};
	const run = async (machine: MachineId, box: BoxName, args: readonly string[], context: Context) => {
		const host = await keep.value.reach(machine, FlySprites.name, context);
		let said = "";
		const ran = await host?.env.exec(
			["sh", "-ec", RUN, "preview", PREVIEW, ...args],
			{
				cwd: posix.join(scratchRootOf(LAYOUT), box),
				timeout: CHANGE_S,
				onOutput: (text) => {
					said = (said + text).slice(-2000);
				},
			},
			context,
		);
		if (ran?.ok && ran.value.exitCode === 0) return;
		const why = said.trim() || (ran?.ok === false ? ran.error.message : "it ended early");
		throw refuse(`the Sprite couldn't change what its address shows: ${why}`, messages.message("previewFailed"));
	};
	const found = (machine: MachineId, forward: ForwardId) =>
		Object.entries(kept(machine)?.boxes ?? {}).find(([box, { preview }]) => preview && idOf(box) === forward);
	const noPublic = () =>
		refuse(
			"Pi can't make a Sprite's address public: it opens for its owner, signed in at Fly. Leave `public` out",
			messages.message("previewPrivate"),
		);

	part.contribute(ForwardCarriers, [
		{
			kind: FlySprites.name,
			follow: async (machine, observer, context) => {
				const watch = await store.machines.watch(context);
				let before = forwardsOf(watch.value[machine]);
				const first = before;
				watch.start(async (call) => {
					if (call.kind === "failed") return observer.advance(call, BACKGROUND_CONTEXT);
					const value = forwardsOf(call.value[machine]);
					// Most of what the store is told is about something else.
					if (isDeepStrictEqual(value, before)) return;
					before = value;
					observer.advance({ kind: "value", value, ops: [["r", value]], retired: false }, BACKGROUND_CONTEXT);
				});
				return { value: first, detach: () => void watch.stop() };
			},
			read: async (machine, context) => {
				const session = sessionOf(context);
				if (session === undefined) return forwardsOf(kept(machine));
				const own = boxesOf(machine).of(session);
				return forwardsOf(kept(machine), (box) => box === own);
			},
			open: async (machine, { port, name, public: open, opened }, context) => {
				if (opened.kind !== "agent")
					throw refuse("only a session's agent can show a port", messages.message("previewByAgent"));
				if (open === true) throw noPublic();
				const boxes = boxesOf(machine);
				const box = boxes.of(opened.session);
				if (box === undefined) throw refuse("this session has no Sprite here", messages.message("previewNowhere"));
				return inTurn(`${machine} ${box}`, async () => {
					const now = boxes.row(box)?.preview ?? null;
					if (now !== null && now.port !== port)
						throw refuse(
							`a session shows one site at a time, and this one shows port ${now.port}: close that first`,
							messages.message("previewOne", now.port),
						);
					// Also for one that is shown already: whoever asks again may have lost it.
					await run(machine, box, ["open", String(port)], context);
					const url = await boxes.address(box, context);
					const preview = { port, name: name ?? now?.name ?? "", opened: now?.opened ?? opened, url };
					await store.show({ machine, box, preview }, context);
					return forwardOf(box, preview);
				});
			},
			setPublic: async (machine, { forward, public: open }) => {
				if (open) throw noPublic();
				const [box, row] = found(machine, forward) ?? [];
				if (box === undefined || !row?.preview)
					throw refuse("this port is no longer shown", messages.message("previewGone"));
				return forwardOf(box, row.preview);
			},
			close: async (machine, forward, context) => {
				const box = found(machine, forward)?.[0];
				if (box === undefined) return;
				await inTurn(`${machine} ${box}`, async () => {
					await run(machine, box, ["close"], context);
					await store.show({ machine, box, preview: null }, context);
				});
			},
		},
	]);
}
