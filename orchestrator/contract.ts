// The child sessions: the agents' tools that start and list them, as a thing a place can switch off or override, and who
// is whose child, for any page.

import {
	admin,
	arr,
	bool,
	EpochMs,
	editor,
	int,
	map,
	method,
	nul,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { AgentTools, switchSchemas } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { orchestratorPlugin } from "./plugin.ts";

/** The tools, each with a switch in Settings. */
export const SWITCHES = ["start", "list"] as const;
const { Tool, Disabled } = switchSchemas(SWITCHES);

/** How many children of one session may work at once. */
export const AT_ONCE = 15;
export const AtOnce = int({ min: 1, max: 20 });

/** How a child's last run ended. `question`: it waits for an answer. `closed`: archived or deleted. */
export const Ending = oneOf("finished", "question", "failed", "stopped", "closed");
export type Ending = Static<typeof Ending>;

/** What came last of a child: its answer's first characters, or why it failed. */
export const Last = obj({ ending: Ending, text: str(), at: EpochMs });
export type Last = Static<typeof Last>;

const CHILD = { session: SessionId, name: str(), last: opt(Last) };
export const Child = obj(CHILD);
export type Child = Static<typeof Child>;

const ListedChild = obj({ ...CHILD, state: union([oneOf("working"), Ending]) });
export type ListedChild = Static<typeof ListedChild>;

export const Started = obj({ session: SessionId, name: str() });
export const Listed = obj({ children: arr(ListedChild) });

/** What `start` takes of the agent. */
export const BRIEF = { name: str({ min: 1, max: 100 }), brief: str({ min: 1, max: 100_000 }) };

/**
 * Child sessions: one in Pi, which every agent uses; a place overrides or hides it. It is seeded, as Pi's own tools are:
 * nobody can delete it, only hide it.
 */
export const ChildrenKind = orchestratorPlugin.thing("children", {
	implements: AgentTools,
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	override: true,
	state: { disabled: Disabled, atOnce: AtOnce },
	methods: {
		switchTool: method(obj({ tool: Tool, on: bool() }), Disabled),
		setAtOnce: method(obj({ atOnce: AtOnce }), nul()),
		/** Starts a child of the calling session; `call` is the tool call's, so that one seen twice starts one child. */
		start: method(obj({ ...BRIEF, call: str({ min: 1, max: 150 }) }), Started),
		/** The calling session's children. */
		list: method(obj({}), Listed),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["disabled", "atOnce"], atLeast: viewer },
		use: { label: messages.message("tickUse"), for: "agents", gives: ["read", "start", "list"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "switchTool", "setAtOnce"],
			atLeast: { people: editor, agents: admin },
		},
	},
	input: obj({ disabled: Disabled, atOnce: opt(AtOnce) }),
	seed: { name: "Child sessions", input: { disabled: [] } },
});

/** A session's parent and its children, for whoever is present in it. */
export const Family = orchestratorPlugin.remote("family", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { parent: union([SessionId, nul()]), children: arr(Child) },
});

/**
 * Each child's parent, over the whole Pi, for whoever is present at `workspace`: ids alone, which open nothing and name
 * nothing to one who isn't let in on their sessions.
 */
export const Parents = orchestratorPlugin.remote("parents", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { parents: map(SessionId) },
});
