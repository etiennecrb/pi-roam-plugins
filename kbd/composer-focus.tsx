// Passes the focus a key gives a chat's pane on to its composer, for the page's life.

import { useEffect } from "react";

const BODY = "[data-pane-body]";
const FIELD = '[data-composer] [contenteditable="true"]';

/** The composer shown in pane body `body`, not one of a layout nested in it. */
function composerOf(body: HTMLElement): HTMLElement | undefined {
	return [...body.querySelectorAll<HTMLElement>(FIELD)].find(
		(field) => field.closest(BODY) === body && field.checkVisibility({ visibilityProperty: true }),
	);
}

export function ComposerFocus() {
	useEffect(() => {
		// A press on the conversation focuses its pane too: that one stays there, for its text to select.
		let pressed = false;
		const press = () => {
			pressed = true;
		};
		const release = () => {
			pressed = false;
		};
		const focused = ({ target }: FocusEvent) => {
			if (pressed || !(target instanceof HTMLElement) || !target.matches(BODY)) return;
			if (matchMedia("(pointer: coarse)").matches) return;
			// Not at once: the layout asks for the focus again at each render until it saw it on the pane's body.
			queueMicrotask(() => {
				if (document.activeElement === target) composerOf(target)?.focus({ preventScroll: true });
			});
		};
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		window.addEventListener("pointerdown", press, options);
		window.addEventListener("pointerup", release, options);
		window.addEventListener("pointercancel", release, options);
		document.addEventListener("focusin", focused, options);
		return () => listening.abort();
	}, []);
	return null;
}
