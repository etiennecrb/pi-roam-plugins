// Ctrl+N and Ctrl+P in an open menu or list do as Down and Up, as in vim's: the command menu, a project picker, a dropdown,
// the suggestions in a composer. Elsewhere they stay what they are: a shell's history, the next line of a text.

import { useEffect } from "react";

const ARROWS: ReadonlyMap<string, string> = new Map([
	["KeyN", "ArrowDown"],
	["KeyP", "ArrowUp"],
]);

/** A field that has a list open: it names the choice Enter takes, or says the list shows. */
const FIELD = '[aria-activedescendant], [role="combobox"][aria-expanded="true"]';
/** A menu or a list that has the focus itself, or in one of its choices. */
const LIST = '[role="menu"], [role="listbox"]';

export function MenuKeys() {
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			const arrow = ARROWS.get(event.code);
			if (arrow === undefined || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
			const at = document.activeElement;
			if (event.isComposing || at === null || !(at.matches(FIELD) || at.closest(LIST) !== null)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			at.dispatchEvent(
				new KeyboardEvent("keydown", {
					key: arrow,
					code: arrow,
					repeat: event.repeat,
					bubbles: true,
					cancelable: true,
				}),
			);
		};
		window.addEventListener("keydown", pressed, { capture: true });
		return () => window.removeEventListener("keydown", pressed, { capture: true });
	}, []);
	return null;
}
