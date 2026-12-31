// Keys that scroll the pane in use, a chat, a terminal or a document, while the focus stays where it is: in the text being
// written, or in the sidebar. A terminal keeps Ctrl+D, U and G for its program (Pi leaves it every control character), so
// each has a second key that works there too.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { messages } from "./messages.ts";
import { PANE_IN_USE, pressForCommands, shown, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const HalfDown: Command = {
	id: kbdPlugin.id("scroll-half-down"),
	title: messages.message("scrollHalfDown"),
	keys: ["ctrl+d", "ctrl+shift+d"],
	repeats: true,
};
const HalfUp: Command = {
	id: kbdPlugin.id("scroll-half-up"),
	title: messages.message("scrollHalfUp"),
	keys: ["ctrl+u", "ctrl+shift+u"],
	repeats: true,
};
const LinesDown: Command = {
	id: kbdPlugin.id("scroll-down"),
	title: messages.message("scrollDown"),
	keys: ["ctrl+shift+j"],
	repeats: true,
};
const LinesUp: Command = {
	id: kbdPlugin.id("scroll-up"),
	title: messages.message("scrollUp"),
	// Off a Mac it opens the command menu.
	keys: [{ key: "ctrl+shift+k", platform: "mac" }],
	repeats: true,
};
const ToTop: Command = {
	id: kbdPlugin.id("scroll-top"),
	title: messages.message("scrollTop"),
	keys: ["ctrl+g", "ctrl+b g"],
};
const ToBottom: Command = {
	id: kbdPlugin.id("scroll-bottom"),
	title: messages.message("scrollBottom"),
	keys: ["ctrl+shift+g"],
};

export function scrollCommands(self: FacetSelf): void {
	for (const each of [HalfDown, HalfUp, LinesDown, LinesUp, ToTop, ToBottom]) command(self, each);
}

/** About three lines, in pixels. */
const LINES = 66;
/** Further than any end, in pixels. */
const FAR = 10_000_000;

function scrolls(element: HTMLElement): boolean {
	return (
		element.scrollHeight > element.clientHeight + 1 &&
		/auto|scroll/.test(getComputedStyle(element).overflowY) &&
		element.closest("[data-composer]") === null
	);
}

/** What the pane in use (or a screen without panes) scrolls: its terminal, else its largest scrolling part. */
function target(): HTMLElement | undefined {
	const pane = shown(PANE_IN_USE)[0] ?? shown("[data-coding-app] main")[0];
	if (pane === undefined) return undefined;
	const area = (element: HTMLElement) => element.clientWidth * element.clientHeight;
	return (
		shown("[data-terminal-screen]", pane)[0] ??
		[pane, ...shown("*", pane)].filter(scrolls).sort((a, b) => area(b) - area(a))[0]
	);
}

/** Scrolls `pixels` down, or `pages` of what shows. */
function scroll({ pages = 0, pixels = 0 }: { readonly pages?: number; readonly pixels?: number }): void {
	const element = target();
	if (element === undefined) return;
	const deltaY = pixels + pages * element.clientHeight;
	const { x, y, width, height } = element.getBoundingClientRect();
	// As a wheel: a terminal scrolls by it, and a conversation being written lets the reader leave its end.
	const wheel = new WheelEvent("wheel", {
		bubbles: true,
		cancelable: true,
		clientX: x + width / 2,
		clientY: y + height / 2,
		deltaY,
	});
	if (element.dispatchEvent(wheel)) element.scrollBy({ top: deltaY, behavior: "instant" });
}

export function Scroll() {
	const [overlay, setOverlay] = useState(false);
	useEffect(() => {
		const focused = ({ target }: Event) => {
			if (target instanceof Element) setOverlay(whereOf(target) === "overlay");
		};
		// Off a Mac a composer keeps Ctrl+U from the browser's underline, and so from the commands: they get it first.
		const pressed = (event: KeyboardEvent) => {
			const { key, code, ctrlKey, shiftKey, repeat } = event;
			if (!event.isTrusted || code !== "KeyU" || !ctrlKey || event.altKey || event.metaKey) return;
			if (event.isComposing || document.activeElement?.closest("[data-composer]") == null) return;
			if (!pressForCommands({ key, code, ctrlKey, shiftKey, repeat })) return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		const listening = new AbortController();
		document.addEventListener("focusin", focused, { signal: listening.signal });
		window.addEventListener("keydown", pressed, { capture: true, signal: listening.signal });
		return () => listening.abort();
	}, []);
	const by = (how: Parameters<typeof scroll>[0]) => (overlay ? undefined : () => scroll(how));
	useCommand(HalfDown, by({ pages: 0.5 }));
	useCommand(HalfUp, by({ pages: -0.5 }));
	useCommand(LinesDown, by({ pixels: LINES }));
	useCommand(LinesUp, by({ pixels: -LINES }));
	useCommand(ToTop, by({ pixels: -FAR }));
	useCommand(ToBottom, by({ pixels: FAR }));
	return null;
}
