// Commands that scroll the pane in use, a chat, a terminal or a document, from the pane itself or from the
// sidebar.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { PANE_IN_USE, shown, useOverlay } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";
import { stepLine } from "./review.tsx";
import { stepInTree } from "./tree.ts";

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
const ToLeft: Command = {
	id: kbdPlugin.id("scroll-left"),
	title: messages.message("scrollLeft"),
	repeats: true,
};
const ToRight: Command = {
	id: kbdPlugin.id("scroll-right"),
	title: messages.message("scrollRight"),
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
	for (const each of [HalfDown, HalfUp, LinesDown, LinesUp, ToLeft, ToRight, ToTop, ToBottom]) command(self, each);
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

function scrollsAside(element: HTMLElement): boolean {
	return (
		element.scrollWidth > element.clientWidth + 1 &&
		/auto|scroll/.test(getComputedStyle(element).overflowX) &&
		element.closest("[data-composer]") === null
	);
}

const area = (element: HTMLElement) => element.clientWidth * element.clientHeight;
const scrolled = () => shown(PANE_IN_USE)[0] ?? shown("[data-coding-app] main")[0];

/** What the pane in use (or a screen without panes) scrolls: its terminal, its chat, else its largest scrolling part. */
function target(): HTMLElement | undefined {
	const pane = scrolled();
	if (pane === undefined) return undefined;
	return (
		shown("[data-terminal-screen]", pane)[0] ??
		shown("[data-transcript-scroller]", pane)[0] ??
		[pane, ...shown("*", pane)].filter(scrolls).sort((a, b) => area(b) - area(a))[0]
	);
}

/** Scrolls sideways what is too wide and in view: the largest, a table or some code. */
function aside(pixels: number): void {
	const pane = scrolled();
	if (pane === undefined) return;
	const { top, bottom } = pane.getBoundingClientRect();
	const wide = [pane, ...pane.querySelectorAll<HTMLElement>("*")].filter((element) => {
		if (!scrollsAside(element)) return false;
		const box = element.getBoundingClientRect();
		return box.bottom > top && box.top < bottom && element.checkVisibility({ visibilityProperty: true });
	});
	wide.sort((a, b) => area(b) - area(a))[0]?.scrollBy({ left: pixels, behavior: "instant" });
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
	const overlay = useOverlay();
	const by = (how: Parameters<typeof scroll>[0]) => (overlay ? undefined : () => scroll(how));
	useCommand(HalfDown, by({ pages: 0.5 }));
	useCommand(HalfUp, by({ pages: -0.5 }));
	// In a file tree, from row to row; in a diff, from line to line once one is focused.
	const or = (step: Parameters<typeof stepInTree>[0], act: () => unknown) =>
		overlay
			? undefined
			: () => {
					if (!stepInTree(step)) act();
				};
	useCommand(
		LinesDown,
		or("ArrowDown", () => stepLine(1) || scroll({ pixels: LINES })),
	);
	useCommand(
		LinesUp,
		or("ArrowUp", () => stepLine(-1) || scroll({ pixels: -LINES })),
	);
	useCommand(
		ToLeft,
		or("ArrowLeft", () => aside(-LINES)),
	);
	useCommand(
		ToRight,
		or("ArrowRight", () => aside(LINES)),
	);
	useCommand(
		ToTop,
		or("Home", () => scroll({ pixels: -FAR })),
	);
	useCommand(
		ToBottom,
		or("End", () => scroll({ pixels: FAR })),
	);
	return null;
}
