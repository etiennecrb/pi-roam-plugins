// The session shown before, by a key held as a window switcher's: with its Ctrl down, each press chooses one further back
// and marks it in the sidebar; letting Ctrl go opens it. The same key with Shift goes the other way, and Escape or any
// other key gives up. The order is that of the sessions shown since the page was loaded.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, navigate, useCommand } from "@earendil-works/pi-roam/v1/web";
import { isModifierKey, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect } from "react";
import { messages } from "./messages.ts";
import { focusMain, useOverlay, whereOf } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";
import { foldAgain, rowOf } from "./unfold.ts";

const PreviousSession: Command = {
	id: kbdPlugin.id("previous-session"),
	title: messages.message("previousSession"),
};

export function recentCommands(self: FacetSelf): void {
	command(self, PreviousSession);
}

type Shown = { readonly session: string; readonly address: string };

/** The sessions shown, the last one first. */
let recent: readonly Shown[] = [];
/** The one chosen in `recent`, its key's modifier still down. */
let chosen: number | undefined;
/** The last key pressed, and whether with a modifier to let go. */
let last = { code: "", held: false };

/** How long a session may take to show, and how often to look, in milliseconds. */
const SHOWS_WITHIN = 5000;
const LOOK_EVERY = 100;

const first = (now: Shown) => {
	recent = [now, ...recent.filter(({ session }) => session !== now.session)];
};

/** The session shown, by a mark of Pi's: renamed, the key does nothing. None while another one is still on the page. */
function sessionShown(): Shown | undefined {
	const session = document.querySelector<HTMLElement>("[data-coding-session]")?.dataset.codingSession;
	if (session === undefined || !location.pathname.split("/").includes(session)) return undefined;
	return { session, address: location.pathname + location.search };
}

/** Marks the one chosen in the sidebar, as the row keys act on (`focus.module.css`), unfolding what hides it. */
function choose(at: number): void {
	chosen = (at + recent.length) % recent.length;
	document.documentElement.toggleAttribute("data-kbd-choosing", true);
	unmark();
	const to = recent[chosen];
	if (to === undefined) return;
	void rowOf(to.session, to.address).then((row) => {
		if (row === undefined || chosen === undefined || recent[chosen] !== to) return;
		row.setAttribute("data-kbd-chosen", "");
		row.scrollIntoView({ block: "nearest" });
	});
}

function unmark(): void {
	for (const row of document.querySelectorAll("[data-kbd-chosen]")) row.removeAttribute("data-kbd-chosen");
}

/** Ends the choice: opens the one chosen where it is `taken`. */
function end(taken: boolean): void {
	if (chosen === undefined) return;
	const to = recent[chosen];
	chosen = undefined;
	document.documentElement.toggleAttribute("data-kbd-choosing", false);
	unmark();
	if (taken) open(to);
	foldAgain(taken);
}

function open(to: Shown | undefined): void {
	if (to === undefined || to.session === sessionShown()?.session) return;
	if (whereOf(document.activeElement) === "sidebar") focusMain();
	navigate(to.address);
}

export function Recent() {
	const route = useRoute();
	const overlay = useOverlay();
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at anew at each address.
	useEffect(() => {
		const until = performance.now() + SHOWS_WITHIN;
		const look = () => {
			const now = sessionShown();
			if (now === undefined && performance.now() < until) return;
			clearInterval(looking);
			if (now !== undefined) first(now);
		};
		const looking = setInterval(look, LOOK_EVERY);
		look();
		return () => clearInterval(looking);
	}, [route]);
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			if (isModifierKey(event.key)) return;
			const before = last.code;
			last = { code: event.code, held: event.ctrlKey || event.altKey || event.metaKey };
			if (chosen === undefined) return;
			const same = event.code === before;
			if (same && !event.shiftKey) return;
			if (same) {
				if (!event.repeat) choose(chosen - 1);
				last = { code: before, held: true };
			} else end(false);
			if (!same && event.key !== "Escape") return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		const released = (event: KeyboardEvent) => {
			if (chosen === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
			end(true);
		};
		const giveUp = () => end(false);
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		window.addEventListener("keydown", pressed, options);
		window.addEventListener("keyup", released, options);
		window.addEventListener("pointerdown", giveUp, options);
		window.addEventListener("blur", giveUp, { signal: listening.signal });
		return () => {
			listening.abort();
			giveUp();
		};
	}, []);
	const goBack = () => {
		const here = sessionShown()?.session;
		// From a screen that is no session, the last one shown is the one to go back to.
		const from = chosen ?? recent.findIndex(({ session }) => session === here);
		if (recent.length === 0 || (recent.length === 1 && from === 0)) return;
		if (last.held) choose(from + 1);
		else open(recent[(from + 1) % recent.length]);
	};
	useCommand(PreviousSession, overlay ? undefined : goBack);
	return null;
}
