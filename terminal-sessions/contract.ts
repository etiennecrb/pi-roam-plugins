// What any host of another plugin may use: how a terminal session is told from another, and whether a command runs in one.

import { bool, method, obj, Server, SessionId } from "@earendil-works/pi-roam/v1";
import { terminalSessionsPlugin } from "./plugin.ts";

/** Whether the person made a session as a terminal: their own mark, nobody else sees it. */
export const TerminalMark = terminalSessionsPlugin.mark("terminal", bool(), false);

/** Whether a list's row is a session the person made as a terminal. */
export function isTerminal(row: { readonly marks: Readonly<Record<string, unknown>> }): boolean {
	return row.marks[TerminalMark.name] === true;
}

/** What runs in a session's terminals, for whoever is present in it. */
export const Commands = terminalSessionsPlugin.remote("commands", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/**
		 * Whether a command is in front of the shell in any of them, also where that can't be told (its machine is out of
		 * reach, or a Windows one). A job in the background doesn't count, as when Pi closes a terminal.
		 */
		running: method(obj({}), bool()),
	},
});
