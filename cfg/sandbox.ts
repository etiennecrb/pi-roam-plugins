// A project's sandbox: whether its sessions start on a machine of the Sprites plugin's, and the setup script they start
// with, which is where such a project says what repository it works on. The machine itself is never in the file: only a
// person gives one its access to Fly. So what the file says of a sandbox waits until there is a machine.

import { type Ctx, type PiRoamPrincipal, type ThingId, ThingsList, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { FlySprites } from "../sprites/contract.ts";
import type { Sandbox } from "./places.ts";

type AsServer = Ctx<PiRoamPrincipal>;

/** How long a machine may take to answer: with the Sprites plugin off, its things are listed but never do. */
const ANSWERS_WITHIN = 10_000;

/** The machine nearest to `project`, and the script it has for that very project (`""`: none); `undefined`: no machine. */
async function machineOf(project: WorkspaceId, ctx: AsServer) {
	const list = await (await ctx.get(ThingsList, { workspace: project, kind: FlySprites.name, from: "" })).list.watch(
		ctx,
	);
	const machine = list.value.rows.findLast(({ hidden }) => !hidden)?.thing;
	await list.stop();
	if (machine === undefined) return undefined;
	const late = Symbol("late");
	let timer: NodeJS.Timeout | undefined;
	const asked = (async () => {
		const held = await ctx.get(FlySprites.contract, { workspace: project, thing: machine as never });
		const { from, script } = await held.readSetup!({ place: project, wait: false }, ctx);
		return { machine, script: from === project ? script : "" };
	})();
	// Given up on, it may still fail later: nobody waits for it then.
	asked.catch(() => {});
	const limit = new Promise<typeof late>((done) => {
		timer = setTimeout(() => done(late), ANSWERS_WITHIN);
	});
	try {
		const answer = await Promise.race([asked, limit]);
		return answer === late ? undefined : answer;
	} finally {
		clearTimeout(timer);
	}
}

/** `project`'s sandbox as it is here; `"no machine"` where nothing can tell. */
export async function sandboxOf(project: WorkspaceId, ctx: AsServer): Promise<Sandbox | undefined | "no machine"> {
	const found = await machineOf(project, ctx);
	if (found === undefined) return "no machine";
	const { location } = await nearestDefaults(project, ctx);
	const starts = location?.kind === "scratch" && location.machine === found.machine;
	if (!starts && found.script === "") return undefined;
	return found.script === "" ? {} : { setup: found.script };
}

/**
 * Gives `project` the sandbox the file says, and answers whether there is a machine for it. A script it has already
 * stays, and so does a start someone chose. `starts`: its sessions start there, as the project has no folder.
 */
export async function giveSandbox(
	project: WorkspaceId,
	{ setup }: Sandbox,
	starts: boolean,
	ctx: AsServer,
): Promise<boolean> {
	const found = await machineOf(project, ctx);
	if (found === undefined) return false;
	if (setup !== undefined && found.script === "") {
		const held = await ctx.get(FlySprites.contract, { workspace: project, thing: found.machine as never });
		await held.writeSetup!({ place: project, script: setup }, ctx);
	}
	if (starts && (await nearestDefaults(project, ctx)).location === null)
		await startInScratch(project, found.machine, ctx);
	return true;
}

/** Has the sessions of `project` start in a scratch folder each: on `machine`, or on this device. */
export async function startInScratch(project: WorkspaceId, machine: ThingId | undefined, ctx: AsServer): Promise<void> {
	const list = await (
		await ctx.get(ThingsList, { workspace: project, kind: SessionDefaultsKind.name, from: "here" })
	).list.watch(ctx);
	const [defaults] = list.value.rows;
	await list.stop();
	if (defaults === undefined) throw new Error("it has no session defaults");
	const held = await ctx.get(SessionDefaultsKind.contract, { workspace: project, thing: defaults.thing as never });
	const location = machine === undefined ? null : ({ kind: "scratch", machine: machine as never } as const);
	await held.setFields!({ location }, ctx);
}
