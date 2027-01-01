// Through what a pane stacks: the terminals of the Terminals pane, round, and the changed files of the Changes pane, to its
// first or last one. By marks of Pi's panes: renamed, nothing happens.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { focusMain, PANE_IN_USE, shown, useOverlay, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

export const NextItem: Command = {
	id: kbdPlugin.id("next-item"),
	title: messages.message("nextItem"),
};
export const PreviousItem: Command = {
	id: kbdPlugin.id("previous-item"),
	title: messages.message("previousItem"),
};

export function itemCommands(self: FacetSelf): void {
	command(self, NextItem);
	command(self, PreviousItem);
}

/** How far from the top, in pixels, a diff still counts as the one there. */
const NEAR = 8;

function toTerminal(pane: HTMLElement, by: 1 | -1): void {
	const items = shown("[data-terminals-item]", pane);
	const at = items.findIndex((item) => item.matches("[data-current]"));
	if (at !== -1 && items.length > 1) items[(at + by + items.length) % items.length]?.click();
}

function toFile(pane: HTMLElement, by: 1 | -1): void {
	const diffs = pane.querySelector<HTMLElement>("[data-vcs-diffs]");
	if (diffs === null) return;
	const sections = [...diffs.querySelectorAll<HTMLElement>("[data-vcs-file]")];
	// The list may be folded away: its rows work all the same.
	const rows = [...pane.querySelectorAll<HTMLElement>("[data-vcs-tree-file]")];
	const picked = rows.find((row) => row.ariaCurrent === "true")?.dataset.vcsTreeFile;
	// Of many files, Pi shows one at a time.
	const alone = sections.length < 2;
	const paths = alone ? rows.map((row) => row.dataset.vcsTreeFile) : sections.map((each) => each.dataset.vcsFile);
	const at = alone ? paths.indexOf(sections[0]?.dataset.vcsFile) : sectionAt(diffs, sections, picked);
	// Above the first diff there is none yet: on to the first.
	const path = paths[at + by];
	if (path === undefined) return;
	const row = rows.find((each) => each.dataset.vcsTreeFile === path);
	// In a folded folder there is no row.
	if (row !== undefined) row.click();
	else sections.find((each) => each.dataset.vcsFile === path)?.scrollIntoView({ block: "start" });
}

/** Which of `sections` is at the top of `diffs`; at its end, where the last ones can't come to the top, the one picked. */
function sectionAt(diffs: HTMLElement, sections: readonly HTMLElement[], picked: string | undefined): number {
	const { top, bottom } = diffs.getBoundingClientRect();
	if (diffs.scrollTop + diffs.clientHeight >= diffs.scrollHeight - NEAR) {
		const at = sections.findIndex((each) => each.dataset.vcsFile === picked);
		const head = sections[at]?.getBoundingClientRect().top;
		if (head !== undefined && head >= top - NEAR && head < bottom) return at;
	}
	return sections.findLastIndex((each) => each.getBoundingClientRect().top <= top + NEAR);
}

/** The changed file at the top of the Changes pane, the first one above them all. */
export function fileInUse(pane: HTMLElement): HTMLElement | undefined {
	const diffs = pane.querySelector<HTMLElement>("[data-vcs-diffs]");
	if (diffs === null) return undefined;
	const sections = [...diffs.querySelectorAll<HTMLElement>("[data-vcs-file]")];
	const picked = pane.querySelector<HTMLElement>('[data-vcs-tree-file][aria-current="true"]')?.dataset.vcsTreeFile;
	return sections[Math.max(0, sectionAt(diffs, sections, picked))];
}

export function Items() {
	const overlay = useOverlay();
	const step = (by: 1 | -1) => () => {
		const pane = shown(PANE_IN_USE)[0];
		if (pane === undefined || whereOf(document.activeElement) !== "main") return;
		if (pane.querySelector("[data-vcs-pane]") !== null) {
			// A line focused stays behind.
			if (document.activeElement?.matches("[data-vcs-line]") === true) focusMain();
			toFile(pane, by);
		} else toTerminal(pane, by);
	};
	useCommand(NextItem, overlay ? undefined : step(1));
	useCommand(PreviousItem, overlay ? undefined : step(-1));
	return null;
}
