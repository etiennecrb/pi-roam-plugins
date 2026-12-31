// Ctrl+B as tmux's prefix: a key after it runs a command bound to both ("ctrl+b n"). Pi has such two-step keys, but
// leaves Ctrl+B to a terminal's program, and Enter to the composer, which would send its draft. So both presses are taken
// here first and handed to the page's commands alone. A key bound to nothing does nothing, as in tmux, and Ctrl+B
// twice gives a terminal's program its Ctrl+B.

import { useEffect } from "react";
import { focusMain, pressForCommands, whereOf } from "./places.ts";

/** Without its place on the keyboard (`code`) Pi doesn't take it for a terminal's control character. */
const PREFIX = { key: "b", ctrlKey: true };
const MODIFIERS = ["Alt", "Control", "Meta", "Shift"];

const isPrefix = (event: KeyboardEvent) =>
	event.code === "KeyB" && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;

/** How long a terminal asked for may take to come, in milliseconds. */
const OPENS_WITHIN = 4000;

export function Prefix() {
	useEffect(() => {
		let prefixed = false;
		let frame = 0;
		// A new terminal takes the place of the one focused, and the focus may be lost with it: back to its pane, which
		// hands it on. Until the next press.
		const keepFocus = (until: number) => {
			const at = document.activeElement;
			if (at === null || at === document.body || at.matches('[data-command-scope="main"]')) focusMain();
			if (performance.now() < until) frame = requestAnimationFrame(() => keepFocus(until));
		};
		const stop = () => cancelAnimationFrame(frame);
		const pressed = (event: KeyboardEvent) => {
			if (!event.isTrusted || event.isComposing || MODIFIERS.includes(event.key)) return;
			stop();
			const at = document.activeElement;
			// Pi's hint shows for as long as it waits: a click or a move of the focus ends it.
			const waiting = prefixed && document.querySelector("[data-key-pending]") !== null;
			if (waiting) {
				if (!event.repeat) prefixed = false;
				// A terminal opens in the session's panes: from the sidebar, the focus goes there first, to end in it.
				if (event.key === "Enter" && at !== null && whereOf(at) === "sidebar") {
					focusMain();
					pressForCommands(PREFIX);
				}
				const { key, code, ctrlKey, altKey, metaKey, shiftKey, repeat } = event;
				const ran = pressForCommands({ key, code, ctrlKey, altKey, metaKey, shiftKey, repeat });
				if (!ran && isPrefix(event)) return;
				if (ran && key === "Enter") keepFocus(performance.now() + OPENS_WITHIN);
			} else {
				if (!isPrefix(event) || (at !== null && whereOf(at) === "overlay")) return;
				prefixed = pressForCommands(PREFIX);
				if (!prefixed) return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		window.addEventListener("keydown", pressed, options);
		window.addEventListener("pointerdown", stop, options);
		return () => {
			listening.abort();
			stop();
		};
	}, []);
	return null;
}
