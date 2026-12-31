// The sidebar's keys, T3 Code's own: each is a command, so a person can change it in Keyboard shortcuts.

import { type FacetSelf, int } from "@earendil-works/pi-roam/v1";
import { type Command, command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { t3sidebarPlugin } from "./plugin.ts";

export const NewSession: Command = {
	id: t3sidebarPlugin.id("new-session"),
	title: messages.message("newSessionIn"),
	keys: ["mod+shift+o"],
};
export const NextSession: Command = {
	id: t3sidebarPlugin.id("next-session"),
	title: messages.message("nextSession"),
	keys: ["mod+shift+]"],
};
export const PreviousSession: Command = {
	id: t3sidebarPlugin.id("previous-session"),
	title: messages.message("previousSession"),
	keys: ["mod+shift+["],
};
export const SettleSession: Command = {
	id: t3sidebarPlugin.id("settle-session"),
	title: messages.message("settleSession"),
	keys: ["mod+shift+s"],
};
export const PinSession: Command = {
	id: t3sidebarPlugin.id("pin-session"),
	title: messages.message("pinSession"),
	keys: ["mod+shift+p"],
};
/** Opens the workspace menu. */
export const SwitchWorkspace: Command = {
	id: t3sidebarPlugin.id("switch-workspace"),
	title: messages.message("switchWorkspace"),
};
/** Cmd+1 to Cmd+9: the session with that number in the list. */
export const JumpToSession: Command<number> = {
	id: t3sidebarPlugin.id("jump"),
	title: messages.message("jump"),
	args: int({ min: 1, max: 9 }),
	keys: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((args) => ({ key: `mod+${args}`, args })),
};

export function sidebarCommands(self: FacetSelf): void {
	for (const each of [NewSession, NextSession, PreviousSession, SettleSession, PinSession, SwitchWorkspace])
		command(self, each);
	command(self, JumpToSession);
}
