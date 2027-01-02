// Left, Down, Up and Right between panes, the coding app's sidebar being one more at the left of all. Between panes they
// run Pi's own commands. In the sidebar, J and K open the session below or above, with Ctrl or without, and L goes back to
// the pane left.

import { type FacetSelf, int } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandMenu } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useRef, useState } from "react";
import "./focus.module.css";
import { messages } from "./messages.ts";
import { focusMain, runHere, SIDEBAR, shown, type Where, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const Left: Command = { id: kbdPlugin.id("left"), title: messages.message("left") };
const Down: Command = { id: kbdPlugin.id("down"), title: messages.message("down") };
const Up: Command = { id: kbdPlugin.id("up"), title: messages.message("up") };
const Right: Command = { id: kbdPlugin.id("right"), title: messages.message("right") };
/** The moves between panes: in normal mode a Ctrl+letter is theirs also where a terminal shows (`mode.tsx`). */
export const MOVES = { Left, Down, Up, Right } as const;
// Handled in the sidebar alone. In a pane, these keys scroll.
const NextRow: Command = {
	id: kbdPlugin.id("next-row"),
	title: messages.message("nextRow"),
};
const PreviousRow: Command = {
	id: kbdPlugin.id("previous-row"),
	title: messages.message("previousRow"),
};
const Leave: Command = {
	id: kbdPlugin.id("leave-sidebar"),
	title: messages.message("leaveSidebar"),
};
/** By the number key's place: on a French keyboard, the unshifted & é " ' and so on. */
const Jump: Command<number> = {
	id: kbdPlugin.id("jump"),
	title: messages.message("jump"),
	args: int({ min: 1, max: 9 }),
};

export function sidebarFocusCommands(self: FacetSelf): void {
	for (const each of [Left, Down, Up, Right, NextRow, PreviousRow, Leave]) command(self, each);
	command(self, Jump);
}

const ROW = `${SIDEBAR} [data-coding-row]`;
/** Marks the sidebar as what keys act on (`focus.module.css`). */
function mark(on: boolean): void {
	document.documentElement.toggleAttribute("data-kbd-sidebar", on);
}

/** The row focused, else the one of the session shown. */
function rowAt(rows: readonly HTMLElement[]): number {
	const focused = rows.indexOf(document.activeElement as HTMLElement);
	return focused === -1 ? rows.findIndex((row) => row.ariaCurrent === "page") : focused;
}

export function SidebarFocus() {
	const [where, setWhere] = useState<Where>("main");
	const menu = useRegistry(CommandMenu);
	/** The row a key opened, until the next press: the session it opens may not take the focus. */
	const opened = useRef<HTMLElement>(undefined);
	useEffect(() => {
		const focused = ({ target }: Event) => {
			if (!(target instanceof Element)) return;
			const at = whereOf(target);
			const row = opened.current;
			if (at !== "main" || row?.isConnected !== true) {
				if (at === "main") mark(false);
				return setWhere(at);
			}
			// After the composer or terminal that took it is done placing its caret.
			queueMicrotask(() => row.focus());
		};
		const pressed = ({ target }: Event) => {
			opened.current = undefined;
			mark(false);
			if (target instanceof Element) setWhere(whereOf(target));
		};
		const typed = ({ key }: KeyboardEvent) => {
			if (!["Alt", "Control", "Meta", "Shift"].includes(key)) opened.current = undefined;
		};
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		document.addEventListener("focusin", focused, options);
		window.addEventListener("pointerdown", pressed, options);
		window.addEventListener("keydown", typed, options);
		return () => {
			listening.abort();
			mark(false);
		};
	}, []);

	const step = (by: 1 | -1) => () => {
		const rows = shown(ROW);
		const row = rows[rowAt(rows) + by];
		if (row === undefined) return;
		mark(true);
		row.focus();
		row.click();
		opened.current = row;
	};
	// Pi's own, by its id, which isn't in its API: renamed, the move would do nothing.
	const pane = (side: "left" | "down" | "up" | "right") => runHere(`pi.layout.focus-${side}`, menu);
	const focusSidebar = () => {
		const rows = shown(ROW);
		const to = rows[Math.max(0, rowAt(rows))] ?? shown(`${SIDEBAR} :is(input, button)`)[0];
		if (to === undefined) return;
		mark(true);
		to.focus();
	};
	const by = (inSidebar: (() => void) | undefined, inMain: () => void) =>
		where === "overlay" ? undefined : where === "sidebar" ? inSidebar : inMain;
	useCommand(
		Left,
		by(undefined, () => {
			if (!pane("left")) focusSidebar();
		}),
	);
	useCommand(
		Down,
		by(step(1), () => void pane("down")),
	);
	useCommand(
		Up,
		by(step(-1), () => void pane("up")),
	);
	useCommand(
		Right,
		by(focusMain, () => void pane("right")),
	);
	const inSidebar = where === "sidebar";
	useCommand(NextRow, inSidebar ? step(1) : undefined);
	useCommand(PreviousRow, inSidebar ? step(-1) : undefined);
	useCommand(Leave, inSidebar ? focusMain : undefined);
	// The Sidebar plugin's, by its id, which has its own count; without that plugin, the rows as J and K go through them.
	const jump = (to: number) => {
		// To the session itself, not to the row the keys were on.
		if (where === "sidebar") focusMain();
		if (!runHere("etiennecrb.sidebar.jump", menu, to)) shown(ROW)[to - 1]?.click();
	};
	useCommand(Jump, where === "overlay" ? undefined : jump);
	return null;
}
