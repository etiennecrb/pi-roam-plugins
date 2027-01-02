// Agents in the tests' Pi: a session whose model answers what a test wrote, and what is said there.

import { type Ctx, idOf, type PiRoamPrincipal, ThingsList, until, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { testModelProvider, within } from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";
import type { Session, SpritesPi } from "./pi.ts";

/** A session whose agent does `script`, an answer a turn. */
export async function scripted(
	pi: SpritesPi,
	name: string,
	script: readonly string[],
	input = {},
	place = pi.pi,
): Promise<Session> {
	const provider = await testModelProvider(pi.server, { workspace: pi.pi, by: pi.ada, script, name }, pi.context);
	return pi.session(name, { model: { provider, model: "faux-1", thinking: "off" }, ...input }, place);
}

/** Sends `text` and waits until the agent said `end`; the whole conversation, as its page has it. */
export async function send(
	{ session }: Session,
	text: string,
	ctx: Ctx<PiRoamPrincipal>,
	end = "all done",
): Promise<string> {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const main = (await until(agent.main, (key) => key !== null, within("its conversation", ctx)))!;
	const feed = await ctx.get(AgentConversation, { session, conversation: main });
	await withTicks(feed, "send")!.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
	const read = withTicks(feed, "read")!;
	const view = await until(
		read.view,
		(now) => JSON.stringify((now as ConversationView | null)?.entries ?? "").includes(end),
		within("the answer", ctx),
	);
	return JSON.stringify(view);
}
