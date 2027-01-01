// The view a session starts from: its chat, or its terminal for a session the person made as a terminal (the Terminal
// sessions plugin's mark; off, every session starts from its chat).

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useLocate, useMessageText, useRegistry, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { SessionTab } from "@earendil-works/pi-roam/v1/web/coding";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { SessionParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { isTerminal } from "../terminal-sessions/contract.ts";

export type Home = "chat" | "terminal";

/** Until the mark is read, a session opened on its terminal counts as one, so that no header comes and goes over it. */
export function useHome(session: SessionId | undefined, shown: SessionTab | undefined): Home {
	const located = useLocate(session === undefined ? undefined : { kind: "workspace", workspace: session });
	const parent = located.kind === "ready" ? located.path.at(-2)?.workspace : undefined;
	const held = useWorkspace(parent, CHILDREN);
	const onTerminal = useIsTerminals()(shown);
	const row =
		held.kind === "ready" ? held.held.data.children.rows.find((each) => each.workspace === session) : undefined;
	if (row !== undefined) return row.presence.kind === "present" && isTerminal(row.presence) ? "terminal" : "chat";
	const reading =
		session === undefined || located.kind === "loading" || (parent !== undefined && held.kind === "loading");
	return reading && onTerminal ? "terminal" : "chat";
}

const CHILDREN = ["children"] as const;

/** Whether a view is Pi's Terminals pane. It doesn't say which part it is, but by its icon and its name. */
export function useIsTerminals(): (view: SessionTab | undefined) => boolean {
	const text = useMessageText();
	const pane = (useRegistry(SessionParts) ?? []).find((part) => part.part === TerminalsPane.part);
	return (view) =>
		pane?.slot === "side" && view?.kind === "part" && view.icon === pane.icon && view.title === text(pane.title);
}
