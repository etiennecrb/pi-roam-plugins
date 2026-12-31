// What another plugin's pages may use: starting a terminal session, and where one's terminal is. This file is copied into
// each plugin importing it; the copies meet in the page slots and the command, which go by name.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	type Destination,
	plugin,
	TerminalIcon,
	usePageSlot,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { Commands } from "@earendil-works/pi-roam/v1/web/kit";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { useMemo } from "react";
import { messages } from "./messages.ts";
import { terminalSessionsPlugin } from "./plugin.ts";

const web = plugin("etienne.terminal-sessions");

/** New terminal session, in the project shown. A plugin that asks for the project first handles it itself. */
export const NewTerminalSession: Command = {
	id: terminalSessionsPlugin.id("new"),
	title: messages.message("newTerminal"),
	icon: TerminalIcon,
};

/** The button in the coding app's rail, for a rail of another look that has its own. */
export const RAIL_BUTTON = terminalSessionsPlugin.id("rail-button");

/** A terminal session's terminal, as the coding app's address names it. */
export const TERMINAL: Destination = { kind: "piece", piece: ["~side", TerminalsPane.part] };

/** The session asked for last, until it is made; `at` tells two asks apart. */
export type Asked = { readonly place: WorkspaceId; readonly at: number };

/** For the plugin itself: the ask its page part takes, and why the last one failed. */
export const AskedSlot = web.pageSlot<Asked | null>("asked", { initial: null });
export const FailedSlot = web.pageSlot<string | null>("failed", { initial: null });

/** Makes a terminal session in a place and opens it; `undefined` while the plugin is off. */
export function useStartTerminal():
	| { readonly start: (place: WorkspaceId) => void; readonly error: string | undefined }
	| undefined {
	const on = useRegistry(Commands)?.has(NewTerminalSession.id) === true;
	const [, ask] = usePageSlot(AskedSlot);
	const [failed] = usePageSlot(FailedSlot);
	return useMemo(
		() => (on ? { start: (place) => ask({ place, at: Date.now() }), error: failed ?? undefined } : undefined),
		[on, ask, failed],
	);
}
