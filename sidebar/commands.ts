// The sidebar's commands. None comes with a key: those are each person's to give.

import { type FacetSelf, int } from "@earendil-works/pi-roam/v1";
import { type Command, command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { sidebarPlugin } from "./plugin.ts";

export const NewSession: Command = {
	id: sidebarPlugin.id("new-session"),
	title: messages.message("newSessionIn"),
};
export const NextSession: Command = {
	id: sidebarPlugin.id("next-session"),
	title: messages.message("nextSession"),
};
export const PreviousSession: Command = {
	id: sidebarPlugin.id("previous-session"),
	title: messages.message("previousSession"),
};
export const SettleSession: Command = {
	id: sidebarPlugin.id("settle-session"),
	title: messages.message("settleSession"),
};
export const PinSession: Command = {
	id: sidebarPlugin.id("pin-session"),
	title: messages.message("pinSession"),
};
/** Opens the workspace menu. */
export const SwitchWorkspace: Command = {
	id: sidebarPlugin.id("switch-workspace"),
	title: messages.message("switchWorkspace"),
};
/** Opens the session with that number in the list: a key for each number, which is its args. */
export const JumpToSession: Command<number> = {
	id: sidebarPlugin.id("jump"),
	title: messages.message("jump"),
	args: int({ min: 1, max: 9 }),
};

export function sidebarCommands(self: FacetSelf): void {
	for (const each of [NewSession, NextSession, PreviousSession, SettleSession, PinSession, SwitchWorkspace])
		command(self, each);
	command(self, JumpToSession);
}
