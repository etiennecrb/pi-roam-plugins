// Starting a child, as the server, for a session's agents: in their own session's place and nowhere else, with that
// place's session defaults. The child is made as by those agents, so it works on no machine they may not, and nobody
// becomes its Admin; the people of the parent get the role they have there.

import {
	type Ctx,
	forbidden,
	idOf,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	type SessionId,
	ShareList,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { AgentKind, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { ListedChild } from "./contract.ts";
import { factsOf } from "./facts.ts";
import { messages } from "./messages.ts";
import { orchestratorPlugin } from "./plugin.ts";
import { type Row, Store } from "./store.ts";
import { briefText } from "./texts.ts";

type Root = Ctx<PiRoamPrincipal>;
type Asked = { readonly name: string; readonly brief: string; readonly call: string };

/** Starts a child of `parent`; a call seen again answers the child it started. */
export async function startChild(
	parent: SessionId,
	{ name, brief, call: id }: Asked,
	atOnce: number,
	root: Root,
): Promise<{ session: SessionId; name: string }> {
	const store = await root.get(Store, {});
	// A call's id is its session's own.
	const call = `${parent}:${id}`;
	const rows = Object.values(store.rows.value);
	const known = store.rows.value[call];
	if (known !== undefined && known.session !== "") return { session: known.session as SessionId, name: known.name };
	if (rows.some(({ session }) => session === parent))
		throw forbidden("orchestrator: a child session starts no child sessions", {
			message: messages.message("noGrandchildren"),
		});
	const facts = await factsOf(childrenOf(rows, parent), root);
	const working = [...facts].filter(([, { attention }]) => attention === "working").map(([session]) => session);
	if (!(await store.reserve({ call, parent, name, brief, atOnce, working }, root)))
		throw invalid(
			"args",
			`orchestrator: ${atOnce} child sessions are working already, as many as allowed here. End your turn: you are told as each one ends`,
			{ message: messages.message("tooMany", atOnce) },
		);
	let session: SessionId;
	try {
		session = await makeChild(parent, name, root);
	} catch (error) {
		await store.drop({ call }, root);
		throw error;
	}
	await store.made({ call, session }, root);
	// It is made: a brief that doesn't get through is sent again by the reports' loop, and no second child is wanted.
	await sendBrief(call, { ...store.rows.value[call]!, session }, root).catch((error: unknown) =>
		reportError(`orchestrator: ${session} didn't get its brief yet`, error, root),
	);
	return { session, name };
}

const childrenOf = (rows: readonly Row[], parent: SessionId): SessionId[] =>
	rows.filter((row) => row.parent === parent && row.session !== "").map(({ session }) => session as SessionId);

async function makeChild(parent: SessionId, name: string, root: Root): Promise<SessionId> {
	const here = (await root.get(Workspace, { workspace: parent })).info.value;
	if (here.parent === null) throw forbidden("orchestrator: this session is in no place");
	const defaults = await nearestDefaults(here.parent, root);
	const { workspace } = await makeWorkspace(
		await root.get(Things, {}),
		SessionWorkspace,
		{
			workspace: here.parent,
			name,
			input: {
				// Agents may make no Private session: it turns Private right below, before it has any work.
				shared: true,
				// Without a default a new session asks the person for a model; a child has nobody to ask.
				...(defaults.model === null ? { model: await modelOf(parent, root) } : {}),
			},
			by: { kind: "agent", session: parent },
		},
		root,
	);
	const share = withTicks(await root.get(Workspace, { workspace }), "share")!;
	// What a Private session hands over stays Private.
	if (!defaults.shared || (here.present && here.private)) await share.setPrivate({ private: true }, root);
	for (const { party, rowHere, set } of await rolesAt(parent, root))
		if (rowHere && party.kind !== "agent") await share.setRole({ party, role: set }, root);
	return sessionOf(workspace);
}

/** The model session `session` works on. */
async function modelOf(session: SessionId, root: Root) {
	const listed = await root.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const row = (await until(listed.list, ({ rows }) => rows.length > 0, root)).rows.at(-1)!;
	const agent = await root.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row)! });
	const main = agent.main.value;
	const settings = (await until(agent.settings, () => true, root)).rows;
	return settings.find(({ conversation }) => conversation === main)?.model ?? agent.model.value;
}

/** Who has a role in `workspace`. */
async function rolesAt(workspace: WorkspaceId, root: Root) {
	const list = await root.get(ShareList, { workspace, thing: "" as ThingId });
	return (await until(list.list, () => true, root)).rows;
}

/** Sends a child its brief; again after a lost answer, it is taken once. */
export async function sendBrief(call: string, row: Row, root: Root): Promise<void> {
	const parent = { session: row.parent, name: (await root.get(Workspace, { workspace: row.parent })).info.value.name };
	const control = await root.get(SessionControl, { session: row.session as SessionId });
	await control.send(
		{
			text: briefText(row.brief, parent),
			// Not as the parent's agent: what its receivers are told of such a message is that it is no task of theirs.
			author: { kind: "plugin", plugin: orchestratorPlugin.name, name: parent.name },
			requestId: `brief:${call}`,
		},
		root,
	);
	await (await root.get(Store, {})).briefed({ call }, root);
}

/** The children of `parent` that are still there, the newest first. */
export async function listChildren(parent: SessionId, store: Reference<typeof Store>, root: Root) {
	const rows = Object.values(store.rows.value).filter((row) => row.parent === parent && row.session !== "");
	const facts = await factsOf(childrenOf(rows, parent), root);
	return rows
		.filter(({ session }) => facts.has(session as SessionId))
		.sort((a, b) => b.startedAt - a.startedAt)
		.map(
			({ session, name, last }): ListedChild => ({
				session: session as SessionId,
				name,
				state:
					last === undefined || facts.get(session as SessionId)?.attention === "working" ? "working" : last.ending,
				...(last === undefined ? {} : { last }),
			}),
		);
}
