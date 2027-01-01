// Two commands for an open menu or list, whose keys do as Down and Up: the command menu, a project picker, a dropdown, the
// suggestions in a composer. Elsewhere their keys stay what they are: a shell's history, the next line of a text.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { useKeysFirst } from "./keys-first.ts";
import { messages } from "./messages.ts";
import { kbdPlugin } from "./plugin.ts";

// Neither has a handler: only their keys are read, below, where a list is open.
const NextChoice: Command = {
	id: kbdPlugin.id("next-choice"),
	title: messages.message("nextChoice"),
};
const PreviousChoice: Command = {
	id: kbdPlugin.id("previous-choice"),
	title: messages.message("previousChoice"),
};

export function menuCommands(self: FacetSelf): void {
	for (const each of [NextChoice, PreviousChoice]) command(self, each);
}

/** A field that has a list open: it names the choice Enter takes, or says the list shows. */
const FIELD = '[aria-activedescendant], [role="combobox"][aria-expanded="true"]';
/** A menu or a list that has the focus itself, or in one of its choices. */
const LIST = '[role="menu"], [role="listbox"]';

export function MenuKeys() {
	const next = useKeyMatch(NextChoice);
	const previous = useKeyMatch(PreviousChoice);
	useKeysFirst((event) => {
		const arrow = next(event) ? "ArrowDown" : previous(event) ? "ArrowUp" : undefined;
		const at = document.activeElement;
		if (arrow === undefined || at === null || !(at.matches(FIELD) || at.closest(LIST) !== null)) return false;
		const { repeat } = event;
		at.dispatchEvent(
			new KeyboardEvent("keydown", { key: arrow, code: arrow, repeat, bubbles: true, cancelable: true }),
		);
		return true;
	});
	return null;
}
