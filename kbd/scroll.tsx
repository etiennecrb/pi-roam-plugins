// Commands that scroll the pane in use, a chat, a terminal or a document, while the focus stays where it is: in the text
// being written, or in the sidebar. Inside a terminal, Pi leaves a Ctrl+letter given to one to the terminal's program.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { useKeysFirst } from "./keys-first.ts";
import { messages } from "./messages.ts";
import { keyOf, PANE_IN_USE, pressForCommands, shown, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const HalfDown: Command = {
	id: kbdPlugin.id("scroll-half-down"),
	title: messages.message("scrollHalfDown"),
	repeats: true,
};
const HalfUp: Command = {
	id: kbdPlugin.id("scroll-half-up"),
	title: messages.message("scrollHalfUp"),
	repeats: true,
};
const LinesDown: Command = {
	id: kbdPlugin.id("scroll-down"),
	title: messages.message("scrollDown"),
	repeats: true,
};
const LinesUp: Command = {
	id: kbdPlugin.id("scroll-up"),
	title: messages.message("scrollUp"),
	repeats: true,
};
const ToTop: Command = {
	id: kbdPlugin.id("scroll-top"),
	title: messages.message("scrollTop"),
};
const ToBottom: Command = {
	id: kbdPlugin.id("scroll-bottom"),
	title: messages.message("scrollBottom"),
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
		document.addEventListener("focusin", focused);
		return () => document.removeEventListener("focusin", focused);
	}, []);
	const matches = [
		useKeyMatch(HalfDown),
		useKeyMatch(HalfUp),
		useKeyMatch(LinesDown),
		useKeyMatch(LinesUp),
		useKeyMatch(ToTop),
		useKeyMatch(ToBottom),
	];
	// A composer has uses of its own for some keys (off a Mac it keeps Ctrl+U from the browser's underline): these
	// commands get theirs first.
	useKeysFirst(
		(event) =>
			document.activeElement?.closest("[data-composer]") != null &&
			matches.some((match) => match(event)) &&
			pressForCommands(keyOf(event)),
	);
	const by = (how: Parameters<typeof scroll>[0]) => (overlay ? undefined : () => scroll(how));
	useCommand(HalfDown, by({ pages: 0.5 }));
	useCommand(HalfUp, by({ pages: -0.5 }));
	useCommand(LinesDown, by({ pixels: LINES }));
	useCommand(LinesUp, by({ pixels: -LINES }));
	useCommand(ToTop, by({ pixels: -FAR }));
	useCommand(ToBottom, by({ pixels: FAR }));
	return null;
}
