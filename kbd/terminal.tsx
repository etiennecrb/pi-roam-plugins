// A new terminal in the session shown, and the end of the one shown, in normal mode alone: the keys of a composer's text
// and of a terminal's program stay theirs. By Pi's command and its button, which aren't in its API: renamed, nothing
// happens.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useCommand, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandMenu } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useRef } from "react";
import { messages } from "./messages.ts";
import { ask, COMES_WITHIN, mayWrite } from "./mode.tsx";
import { focusMain, PANE_IN_USE, runHere, shown, useOverlay, useTyping, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

const NewTerminal: Command = {
	id: kbdPlugin.id("new-terminal"),
	title: messages.message("newTerminal"),
};
const EndTerminal: Command = {
	id: kbdPlugin.id("end-terminal"),
	title: messages.message("endTerminal"),
};

export function terminalCommands(self: FacetSelf): void {
	command(self, NewTerminal);
	command(self, EndTerminal);
}

/** Presses the × of the terminal shown, in Pi's list: Pi asks first where a program runs in it. */
function end(): void {
	const pane = shown(PANE_IN_USE)[0];
	if (pane === undefined || whereOf(document.activeElement) !== "main") return;
	pane.querySelector<HTMLElement>("[data-terminals-item][data-current] [data-terminals-kill]")?.click();
}

export function Terminal() {
	const overlay = useOverlay();
	const typing = useTyping();
	const menu = useRegistry(CommandMenu);
	const frame = useRef(0);
	useEffect(() => {
		const stop = () => cancelAnimationFrame(frame.current);
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		window.addEventListener("keydown", stop, options);
		window.addEventListener("pointerdown", stop, options);
		return () => {
			listening.abort();
			stop();
		};
	}, []);
	// A new terminal may leave the focus nowhere as it takes another's place: back to its pane, which hands it on. Until
	// the next press.
	const follow = (until: number) => {
		const at = document.activeElement;
		if (at === null || at === document.body || at.matches('[data-command-scope="main"]')) focusMain();
		if (mayWrite() && performance.now() < until) frame.current = requestAnimationFrame(() => follow(until));
	};
	const start = () => {
		// It opens in the session's panes: from the sidebar, the focus goes there first.
		if (whereOf(document.activeElement) === "sidebar") focusMain();
		if (!runHere("pi.terminals.new", menu)) return;
		ask();
		follow(performance.now() + COMES_WITHIN);
	};
	useCommand(NewTerminal, overlay || typing ? undefined : start);
	useCommand(EndTerminal, overlay || typing ? undefined : end);
	return null;
}
