// Opens the "+" of the pane in use, whose menu lists every view to add, those of plugins too; a letter goes to one by its
// name, and Enter opens it. By the button's mark, which isn't in Pi's API: renamed, nothing happens.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import { messages } from "./messages.ts";
import { focusMain, PANE_IN_USE, shown, useOverlay, useTyping } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const AddView: Command = {
	id: kbdPlugin.id("add-view"),
	title: messages.message("addView"),
};

export function addViewCommands(self: FacetSelf): void {
	command(self, AddView);
}

const BUTTON = "[data-coding-add]";
const MENU = "[data-coding-add-menu]";
/** How often to look whether the menu is closed, and how long its focus may still move after, in milliseconds. */
const LOOK_EVERY = 50;
const SETTLES_WITHIN = 600;

export function AddViewKey() {
	const overlay = useOverlay();
	const typing = useTyping();
	const looking = useRef<ReturnType<typeof setInterval>>(undefined);
	useEffect(() => () => clearInterval(looking.current), []);
	const open = () => {
		const button = shown(PANE_IN_USE)[0]?.closest("[data-pane-group]")?.querySelector<HTMLElement>(BUTTON);
		if (button == null) return;
		// Pressed by hand, it is no press of the mouse: the first choice has the focus.
		button.click();
		clearInterval(looking.current);
		let closed: number | undefined;
		looking.current = setInterval(() => {
			if (document.querySelector(MENU) !== null) return;
			closed ??= performance.now();
			// The menu gives the focus back to its button, at once or a moment later: on to the pane, the new one if one was
			// added.
			const at = document.activeElement;
			if (at === null || at === document.body || at.matches(BUTTON)) focusMain();
			if (performance.now() - closed > SETTLES_WITHIN) clearInterval(looking.current);
		}, LOOK_EVERY);
	};
	useCommand(AddView, overlay || typing ? undefined : open);
	return null;
}
