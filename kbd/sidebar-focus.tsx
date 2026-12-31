// The coding app's sidebar as one more pane, at the left of all: Ctrl+Left from the leftmost pane focuses it, Ctrl+Up and
// Ctrl+Down open the session above or below, and Ctrl+Right goes back to the pane left; H, J, K and L stand for the arrows
// (`ctrl-letters.tsx`). Pi's own pane commands, bound to the same keys, are nearer to the focus and so go first: these act
// where there is no pane in that direction.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import "./focus.module.css";
import { messages } from "./messages.ts";
import { focusMain, SIDEBAR, shown, type Where, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const FocusSidebar: Command = {
	id: kbdPlugin.id("focus-sidebar"),
	title: messages.message("focusSidebar"),
	keys: ["ctrl+left"],
};
const LeaveSidebar: Command = {
	id: kbdPlugin.id("leave-sidebar"),
	title: messages.message("leaveSidebar"),
	keys: ["ctrl+right"],
};
const NextRow: Command = {
	id: kbdPlugin.id("next-row"),
	title: messages.message("nextRow"),
	keys: ["ctrl+down"],
};
const PreviousRow: Command = {
	id: kbdPlugin.id("previous-row"),
	title: messages.message("previousRow"),
	keys: ["ctrl+up"],
};

export function sidebarFocusCommands(self: FacetSelf): void {
	for (const each of [FocusSidebar, LeaveSidebar, NextRow, PreviousRow]) command(self, each);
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
	const inSidebar = where === "sidebar";
	useCommand(
		FocusSidebar,
		where === "main"
			? () => {
					const rows = shown(ROW);
					const to = rows[Math.max(0, rowAt(rows))] ?? shown(`${SIDEBAR} :is(input, button)`)[0];
					if (to === undefined) return;
					mark(true);
					to.focus();
				}
			: undefined,
	);
	useCommand(LeaveSidebar, inSidebar ? focusMain : undefined);
	useCommand(NextRow, inSidebar ? step(1) : undefined);
	useCommand(PreviousRow, inSidebar ? step(-1) : undefined);
	return null;
}
