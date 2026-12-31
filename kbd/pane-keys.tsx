// The keys of the moves between panes work from anywhere. A Ctrl+letter would never leave a terminal, whose control
// characters Pi leaves to its program; and where it moves nowhere, it would do what it does in a text: delete the line's
// rest, run a shell's half-typed command. So a Ctrl+letter given to one of these commands is taken here first, and does
// nothing else. A dialog or a menu keeps its own keys. Every other key goes Pi's way.

import { type Command, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { useKeysFirst } from "./keys-first.ts";
import { messages } from "./messages.ts";
import { isControlLetter, pressForCommands, whereOf, withoutPlace } from "./places.ts";
import { FocusSidebar, LeaveSidebar, NextRow, PreviousRow } from "./sidebar-focus.tsx";

/** Pi's own command, by its id, which isn't in its API: renamed, its keys would only stop leaving a terminal. */
const paneCommand = (side: "left" | "right" | "up" | "down"): Command => ({
	id: `pi.layout.focus-${side}` as Command["id"],
	// Never shown: only the id is read.
	title: messages.message("focusSidebar"),
});
const PaneLeft = paneCommand("left");
const PaneRight = paneCommand("right");
const PaneUp = paneCommand("up");
const PaneDown = paneCommand("down");

export function PaneKeys() {
	const matches = [
		useKeyMatch(PaneLeft),
		useKeyMatch(PaneRight),
		useKeyMatch(PaneUp),
		useKeyMatch(PaneDown),
		useKeyMatch(FocusSidebar),
		useKeyMatch(LeaveSidebar),
		useKeyMatch(NextRow),
		useKeyMatch(PreviousRow),
	];
	useKeysFirst((event) => {
		if (!isControlLetter(event) || !matches.some((match) => match(event))) return false;
		const at = document.activeElement;
		if (at !== null && whereOf(at) === "overlay") return false;
		// A held key moves once.
		if (event.repeat || pressForCommands(withoutPlace(event))) return true;
		// In a terminal, Ctrl+L only clears the screen: it goes on where it moves nowhere.
		return !(event.key.toLowerCase() === "l" && at?.matches("[data-terminal-input]") === true);
	});
	return null;
}
