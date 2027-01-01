// The Changes pane's keys: a file marked viewed or opened, and comments. A comment goes to a line: the keys that scroll then
// go from line to line, the one focused being that of Pi's own button, its number, and a second key keeps several. By marks
// of Pi's pane: renamed, nothing happens.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { fileInUse } from "./items.tsx";
import { messages } from "./messages.ts";
import { drawn, focusMain, PANE_IN_USE, shown, useOverlay, useTyping, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const Comment: Command = {
	id: kbdPlugin.id("comment"),
	title: messages.message("comment"),
};
const SelectLines: Command = {
	id: kbdPlugin.id("select-lines"),
	title: messages.message("selectLines"),
};
const SendComments: Command = {
	id: kbdPlugin.id("send-comments"),
	title: messages.message("sendComments"),
};
const MarkViewed: Command = {
	id: kbdPlugin.id("mark-viewed"),
	title: messages.message("markViewed"),
};
const OpenFile: Command = {
	id: kbdPlugin.id("open-file"),
	title: messages.message("openFile"),
};

export function reviewCommands(self: FacetSelf): void {
	for (const each of [Comment, SelectLines, SendComments, MarkViewed, OpenFile]) command(self, each);
}

const LINE = "[data-vcs-line]";
const FILE = "[data-vcs-file]";
const FORM = "[data-vcs-comment-form]";

/** The line a selection starts at, until it is commented or given up. */
let anchor: HTMLElement | undefined;

const paneInUse = () => {
	const pane = whereOf(document.activeElement) === "main" ? shown(PANE_IN_USE)[0] : undefined;
	return pane?.querySelector<HTMLElement>("[data-vcs-pane]") ?? undefined;
};

/** The line focused, in the pane in use. */
export function lineFocused(): HTMLElement | undefined {
	const at = document.activeElement;
	return at instanceof HTMLElement && at.matches(`${PANE_IN_USE} ${LINE}`) ? at : undefined;
}

const sideOf = (line: HTMLElement) => line.dataset.vcsLine?.split(":")[0];

/** A line of the diff as shown: its number on each side it has. Side by side, both halves are one. */
const rowOf = (line: HTMLElement) =>
	line.closest('[data-vcs-diff="split"]') === null ? line.parentElement : line.parentElement?.parentElement;

/** The lines of `within`, each by its number on `side`, or, with none asked for, on the new side before the old. */
function linesOf(within: Element, side?: string): HTMLElement[] {
	const rows = new Map<Element, HTMLElement>();
	for (const line of within.querySelectorAll<HTMLElement>(LINE)) {
		const row = rowOf(line);
		if (row == null || (side !== undefined && sideOf(line) !== side)) continue;
		if (!rows.has(row) || sideOf(line) === "new") rows.set(row, line);
	}
	return [...rows.values()];
}

/** The lines a selection goes through: those of its file, on its side. */
function selectable(): HTMLElement[] {
	const file = anchor?.closest(FILE);
	return anchor === undefined || file == null ? [] : linesOf(file, sideOf(anchor));
}

function mark(): void {
	for (const row of document.querySelectorAll("[data-kbd-selected]")) row.removeAttribute("data-kbd-selected");
	const to = lineFocused();
	if (anchor?.isConnected !== true || to === undefined) return;
	const lines = selectable();
	const ends = [lines.indexOf(anchor), lines.indexOf(to)];
	for (const line of lines.slice(Math.min(...ends), Math.max(...ends) + 1))
		line.parentElement?.setAttribute("data-kbd-selected", "");
}

function focusLine(line: HTMLElement): void {
	// Pi holds the file last jumped to at the top until the reader scrolls.
	line.closest("[data-vcs-diffs]")?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
	line.focus({ preventScroll: true });
	line.scrollIntoView({ block: "nearest" });
	mark();
}

/** Goes to the line below or above, if one is focused; whether there was one to go to. */
export function stepLine(by: 1 | -1): boolean {
	const from = lineFocused();
	const diffs = from?.closest("[data-vcs-diffs]");
	if (from === undefined || diffs == null) return false;
	const lines = anchor?.isConnected === true ? selectable() : linesOf(diffs);
	const row = rowOf(from);
	const to = lines[lines.findIndex((line) => rowOf(line) === row) + by];
	if (to !== undefined) focusLine(to);
	// A selection ends with its file.
	return to !== undefined || anchor !== undefined;
}

/** Gives the lines up; whether one was focused. */
export function leaveLines(): boolean {
	const line = lineFocused();
	if (anchor !== undefined) {
		anchor = undefined;
		mark();
		return true;
	}
	if (line === undefined) return false;
	focusMain();
	return true;
}

/** Focuses the first line in view, where none is. */
function enterLines(pane: HTMLElement): HTMLElement | undefined {
	const diffs = pane.querySelector("[data-vcs-diffs]");
	if (diffs === null) return undefined;
	const { top, bottom } = diffs.getBoundingClientRect();
	const first = linesOf(diffs).find((line) => {
		const box = line.getBoundingClientRect();
		return box.height > 0 && box.top >= top && box.bottom <= bottom;
	});
	if (first !== undefined) focusLine(first);
	return first;
}

async function comment(line: HTMLElement): Promise<void> {
	const file = line.closest<HTMLElement>(FILE);
	if (file === null) return;
	const from = anchor?.isConnected === true ? anchor : line;
	anchor = undefined;
	mark();
	from.click();
	if (!(await drawn(() => file.querySelector(FORM) !== null))) return;
	if (from !== line) {
		// As a press with Shift, which extends the selection, and draws the form anew under its end.
		line.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: true }));
		await drawn(() => false, 100);
		file.querySelector<HTMLElement>("[data-vcs-comment-text]")?.focus();
	}
	const number = line.dataset.vcsLine ?? "";
	const form = file.querySelector(FORM);
	// Saved or cancelled, it takes the focus with it: back to the line.
	const watching = setInterval(() => {
		if (form?.isConnected === true) return;
		clearInterval(watching);
		const at = document.activeElement;
		const back = file.querySelector<HTMLElement>(`[data-vcs-line="${CSS.escape(number)}"]`);
		if (back !== null && (at === null || at === document.body)) focusLine(back);
	}, 200);
}

export function Review() {
	const overlay = useOverlay();
	const typing = useTyping();
	useEffect(
		() => () => {
			anchor = undefined;
			mark();
		},
		[],
	);
	/** In the Changes pane alone. */
	const here = (act: (pane: HTMLElement) => void) =>
		overlay || typing
			? undefined
			: () => {
					const pane = paneInUse();
					if (pane !== undefined) act(pane);
				};
	const fileOf = (pane: HTMLElement) => lineFocused()?.closest<HTMLElement>(FILE) ?? fileInUse(pane);
	useCommand(
		Comment,
		here((pane) => {
			const line = lineFocused();
			if (line === undefined) enterLines(pane);
			else void comment(line);
		}),
	);
	useCommand(
		SelectLines,
		here((pane) => {
			const line = lineFocused() ?? enterLines(pane);
			anchor = anchor === undefined ? line : undefined;
			mark();
		}),
	);
	useCommand(
		SendComments,
		here((pane) => pane.querySelector<HTMLElement>("[data-vcs-send]")?.click()),
	);
	useCommand(
		MarkViewed,
		here((pane) => {
			const inLines = lineFocused() !== undefined;
			anchor = undefined;
			fileOf(pane)?.querySelector<HTMLElement>("[data-vcs-viewed]")?.click();
			// Its lines go as it folds.
			if (inLines) focusMain();
			mark();
		}),
	);
	useCommand(
		OpenFile,
		here((pane) => fileOf(pane)?.querySelector<HTMLElement>("[data-vcs-open-file]")?.click()),
	);
	return null;
}
