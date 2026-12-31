// Ctrl+H, J, K and L do as Ctrl+Left, Down, Up and Right, from anywhere. Bound as they are, they would never leave a
// terminal, whose control characters Pi leaves to its program. And where they move nowhere, they would do what they do in
// a text: Ctrl+K deletes the line's rest, Ctrl+J runs a shell's half-typed command. So only a terminal's Ctrl+L, which
// clears its screen, goes on when there is no pane at the right. A dialog or a menu keeps its own keys.

import { useEffect } from "react";
import { pressForCommands, whereOf } from "./places.ts";

const ARROWS: ReadonlyMap<string, string> = new Map([
	["KeyH", "ArrowLeft"],
	["KeyJ", "ArrowDown"],
	["KeyK", "ArrowUp"],
	["KeyL", "ArrowRight"],
]);

export function CtrlLetters() {
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			const arrow = ARROWS.get(event.code);
			if (arrow === undefined || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
			const at = document.activeElement;
			if (event.isComposing || (at !== null && whereOf(at) === "overlay")) return;
			// A held key moves once.
			const moved = event.repeat || pressForCommands({ key: arrow, code: arrow, ctrlKey: true });
			if (!moved && event.code === "KeyL" && at?.matches("[data-terminal-input]") === true) return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		window.addEventListener("keydown", pressed, { capture: true });
		return () => window.removeEventListener("keydown", pressed, { capture: true });
	}, []);
	return null;
}
