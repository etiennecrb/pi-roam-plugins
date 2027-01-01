// The agents' tools, for a session's main agent: each a call of the thing in effect, where the server decides.

import { agentTool, type Ctx, described, forbidden, idOf, obj, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, type Holding } from "@earendil-works/pi-roam/v1/worker/harness";
import { BRIEF, ChildrenKind, Listed, Started } from "./contract.ts";

export const DESCRIPTION =
	"Child sessions: hand work to new sessions of their own, without asking anyone, and be told how each one ends.";

export const INSTRUCTIONS =
	"A child is a session the person sees, follows and writes to, in this session's project. Its final answer comes to " +
	"you as a message: never wait or poll for it. To write to one, read its answers or stop it, use the agent to agent " +
	"tools with its `session`.";

type Held = { readonly value: Holding | undefined | null };

function using(held: Held, ctx: Ctx<PiRoamPrincipal>) {
	const nearest = held.value?.things.get(ChildrenKind.name)?.at(-1);
	const thing = nearest === undefined ? undefined : idOf(ChildrenKind, nearest);
	if (thing === undefined) throw forbidden("orchestrator: child sessions are off here");
	return getThingWith(ChildrenKind, thing, "use", ctx);
}

export const childrenTools = (held: Held) => [
	defineTool({
		name: agentTool(ChildrenKind.name, "start"),
		description:
			"Starts a child session and answers `{ session, name }` at once. For a piece of work the person will want to " +
			"follow, talk to or come back to on its own; for short work only you need the result of, use a subagent. It " +
			"runs in this session's project with that project's default model and folder, knows nothing of this " +
			"conversation, and may work in the same files as you and its siblings. When it finishes, fails, is stopped or " +
			"has a question, you get a message: go on with something else, or end your turn. Only so many may work at once; over " +
			"that it is refused. A child starts none itself.",
		parameters: obj({
			name: described(BRIEF.name, "What the person sees in their list: the work in a few words."),
			brief: described(
				BRIEF.brief,
				"All it needs to know: the goal, what you know already, the files, what not to touch, and what to answer.",
			),
		}),
		structuredOutputSchema: Started,
		scope: "main",
		// Not replay safe: after a restart the model hears that the call was cut, and lists its children.
		execute: async (asked, api, context) =>
			answered(
				await chord(
					async (ctx) => (await using(held, ctx)).start({ ...asked, call: `${api.taskId}` }, ctx),
					context,
				),
			),
	}),
	defineTool({
		name: agentTool(ChildrenKind.name, "list"),
		description:
			"Lists the child sessions you started, the newest first: `state` (`working`, or how its last run ended) and " +
			"`last`, the start of its last answer. To look back, not to wait for one.",
		parameters: obj({}),
		structuredOutputSchema: Listed,
		scope: "main",
		replay: "safe",
		execute: async (_args, _api, context) =>
			answered(await chord(async (ctx) => (await using(held, ctx)).list({}, ctx), context)),
	}),
];
