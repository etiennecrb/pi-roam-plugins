// Moves the tab shown to the pane at a side, as i3 moves a window; with no pane there, to a new one split off at that side.
// By Pi's commands, whose ids aren't in its API: renamed, the move does nothing. Pi has none to split at the left or above.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand, useHost, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandMenu } from "@earendil-works/pi-roam/v1/web/kit";
import { messages } from "./messages.ts";
import { drawn, focusMain, paneInUse, runHere, useOverlay, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";
import { splitAt } from "./session-area.ts";

const MoveLeft: Command = {
	id: kbdPlugin.id("move-left"),
	title: messages.message("moveLeft"),
};
const MoveDown: Command = {
	id: kbdPlugin.id("move-down"),
	title: messages.message("moveDown"),
};
const MoveUp: Command = {
	id: kbdPlugin.id("move-up"),
	title: messages.message("moveUp"),
};
const MoveRight: Command = {
	id: kbdPlugin.id("move-right"),
	title: messages.message("moveRight"),
};

export function moveTabCommands(self: FacetSelf): void {
	for (const each of [MoveLeft, MoveDown, MoveUp, MoveRight]) command(self, each);
}

export function MoveTab() {
	const overlay = useOverlay();
	const host = useHost();
	const menu = useRegistry(CommandMenu);
	const run = (id: string) => runHere(`pi.layout.${id}`, menu);
	const split = (edge: "left" | "top") => {
		const pane = paneInUse();
		if (pane?.shown === undefined || pane.tabs.length < 2 || !splitAt(host, pane.shown, pane.group, edge)) return;
		// The pane drawn anew lost the focus.
		void drawn(() => paneInUse()?.group !== pane.group).then((there) => {
			if (there) focusMain();
		});
	};
	// Not from the sidebar, where a row is what keys act on.
	const handler = (act: () => void) =>
		overlay
			? undefined
			: () => {
					if (whereOf(document.activeElement) === "main") act();
				};
	useCommand(
		MoveLeft,
		handler(() => void (run("move-left") || split("left"))),
	);
	useCommand(
		MoveDown,
		handler(() => void (run("move-down") || run("split-down"))),
	);
	useCommand(
		MoveUp,
		handler(() => void (run("move-up") || split("top"))),
	);
	useCommand(
		MoveRight,
		handler(() => void (run("move-right") || run("split-right"))),
	);
	return null;
}
