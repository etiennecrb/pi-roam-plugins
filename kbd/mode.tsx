// Normal and insert mode. The mode is no state beside the page's: it is insert while the focus is in a text field, where
// keys are typed, and normal anywhere else, where Pi runs the commands plain keys are bound to. What is added here keeps
// the focus out of composers and terminals until the person asks to write: Pi gives it to them by itself, as a session
// opens or a pane is focused. Asked by the Insert command, by a press of the mouse, or by making something to write in.
// On a touch screen there are no modes, nor until the Insert command has a key.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	useCommand,
	useCommandKeys,
	useKeyMatch,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import {
	appleDevice,
	bindingsOf,
	CommandMenu,
	Commands,
	isModifierKey,
	KeyRules,
	pressedOf,
	pressedStep,
	stepIndexKey,
} from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useLayoutEffect, useRef } from "react";
import { NextItem, PreviousItem } from "./items.tsx";
import { useKeysFirst } from "./keys-first.ts";
import { messages } from "./messages.ts";
import {
	FIELD,
	fieldInUse,
	focusMain,
	keyOf,
	PANE_BODY,
	PANE_IN_USE,
	pressForCommands,
	runHere,
	shown,
	TERMINAL_FIELD,
	takesText,
	useOverlay,
	whereOf,
} from "./places.ts";
import { kbdPlugin } from "./plugin.ts";
import { leaveLines } from "./review.tsx";
import { MOVES } from "./sidebar-focus.tsx";
import { enterTree, openRow, rowFocused } from "./tree.ts";

/** It has no handler: its key is read below, before a terminal's program gets it. */
const NormalMode: Command = {
	id: kbdPlugin.id("normal"),
	title: messages.message("normal"),
};
const InsertMode: Command = {
	id: kbdPlugin.id("insert"),
	title: messages.message("insert"),
};
/** The sidebar plugin's where it is on, which asks for the project, else Pi's. */
const StartSession: Command = {
	id: kbdPlugin.id("new-session"),
	title: messages.message("newSession"),
};

export function modeCommands(self: FacetSelf): void {
	command(self, NormalMode);
	command(self, InsertMode);
	command(self, StartSession);
}

/** Commands of Pi and of other plugins, by their ids, which aren't in an API: renamed, only what is said here goes. */
const named = (id: string): Command => ({ id: id as Command["id"], title: messages.message("insert") });
const NewTerminal = named("pi.terminals.new");
// What these make is to be written in at once: it opens in insert mode.
const NewSession = named("pi.coding.new-session");
const NewTerminalSession = named("etienne.terminal-sessions.new");
const NewListedSession = named("etienne.t3sidebar.new-session");
const Send = named("pi.transcript.send");
const Queue = named("pi.transcript.queue");
const SendOther = named("pi.transcript.send-other");

/** How long what was asked for may take to come, in milliseconds. */
export const COMES_WITHIN = 4000;
/** How long a message sent may take to leave the composer. */
const LEAVES_WITHIN = 1500;
/** What a press of the mouse may open something by. */
const CONTROL = 'button, a[href], summary, [role="button"], [role="tab"]';

/** Whether insert mode has a key: without one, normal mode would leave it to the mouse alone. */
let keyed = false;
/** Whether there are no modes: on a touch screen, or until insert mode has a key. */
const off = () => !keyed || matchMedia("(pointer: coarse)").matches;
/** By the mark of Pi's composer: renamed, sending leaves insert mode on. */
const isEmpty = (field: HTMLElement) => field.hasAttribute("data-empty");

/** Whether the composer of `field` has chat mode on: what it sends goes to people. */
const toPeople = (field: Element) =>
	field.closest("[data-composer]")?.querySelector('[data-composer-chat-mode="on"]') != null;

/** What the person asked to write in: the address it was asked at, and when, until the next press. */
const write = { at: undefined as string | undefined, asked: Number.NEGATIVE_INFINITY };
export const ask = () => {
	write.asked = performance.now();
};
const forget = () => {
	write.at = undefined;
	write.asked = Number.NEGATIVE_INFINITY;
};
/** Whether a composer or a terminal may have the focus. A new session's first message is always to be written. */
export const mayWrite = () =>
	off() ||
	write.at === location.pathname ||
	performance.now() - write.asked < COMES_WITHIN ||
	location.pathname.includes("/~new");

/** To normal mode: the pane `field` is in, or the one in use, has the focus instead. */
function leave(field: Element | null): void {
	forget();
	const pane = field?.closest<HTMLElement>(PANE_BODY);
	if (pane == null) focusMain();
	else pane.focus({ preventScroll: true });
	if (document.activeElement === field && field instanceof HTMLElement) field.blur();
}

/** The caret taken out of a composer, to put back in it. It follows the text's changes meanwhile. */
let caret: Range | undefined;

/** A browser keeps the caret in a composer, blinking, when the pane around it gets the focus: taken out. */
function takeCaret(): void {
	const selection = getSelection();
	const at = selection?.anchorNode;
	const element = at instanceof Element ? at : at?.parentElement;
	if (selection == null || selection.rangeCount === 0 || element?.closest(FIELD) == null) return;
	caret = selection.getRangeAt(0);
	selection.removeAllRanges();
}

function insert(): HTMLElement | undefined {
	const field = fieldInUse();
	if (field === undefined) return undefined;
	ask();
	field.focus({ preventScroll: true });
	if (!field.isContentEditable || isEmpty(field)) return field;
	const selection = getSelection();
	if (caret !== undefined && field.contains(caret.startContainer) && field.contains(caret.endContainer)) {
		selection?.removeAllRanges();
		selection?.addRange(caret);
	} else {
		selection?.selectAllChildren(field);
		selection?.collapseToEnd();
	}
	return field;
}

/** Says the mode on the page, for its style (`focus.module.css`); none in a menu or a dialog, whose keys are its own. */
function say(): void {
	const at = document.activeElement;
	const mode = off() || whereOf(at) === "overlay" ? undefined : takesText(at) ? "insert" : "normal";
	const { dataset } = document.documentElement;
	if (mode === undefined) delete dataset.kbdMode;
	else if (dataset.kbdMode !== mode) dataset.kbdMode = mode;
	// A button of the composer gives the focus back to its text, at the caret.
	if (mode === "normal" && at?.closest("[data-composer]") == null) takeCaret();
}

/** Keeps the focus where the mode has it, for the page's life. */
function useGuard(): void {
	useEffect(() => {
		const focused = ({ target }: FocusEvent) => {
			say();
			if (off() || !(target instanceof HTMLElement) || whereOf(target) === "overlay") return;
			if (!target.matches(FIELD)) {
				if (target.closest("[data-composer]") === null) write.at = undefined;
				if (target.matches(PANE_BODY)) void enterTree(target);
				return;
			}
			if (mayWrite()) {
				write.at = location.pathname;
				return;
			}
			// After what gave it the focus is done; the sidebar may have taken it back meanwhile.
			queueMicrotask(() => {
				if (document.activeElement === target) leave(target);
			});
		};
		// A terminal takes the focus its pane gets: not in normal mode.
		const handsOn = (event: FocusEvent) => {
			const { target } = event;
			if (!(target instanceof HTMLElement) || target.matches(FIELD) || mayWrite()) return;
			if (target.querySelector(TERMINAL_FIELD) !== null) event.stopImmediatePropagation();
		};
		const pressed = ({ target }: PointerEvent) => {
			if (!(target instanceof Element)) return;
			const where = whereOf(target);
			if (where === "sidebar") return forget();
			const body = target.closest(PANE_BODY);
			// A control may focus what it opens: a tab its terminal, a reply the composer.
			const writes =
				where === "overlay" ||
				target.closest(`[data-composer], ${CONTROL}`) !== null ||
				(body !== null && body.querySelector(TERMINAL_FIELD) !== null);
			if (writes) ask();
			else forget();
		};
		// The window's own focus coming back gives the field its focus again.
		const left = () => {
			if (document.activeElement?.matches(FIELD) === true) write.at = location.pathname;
		};
		const listening = new AbortController();
		const options = { capture: true, signal: listening.signal };
		document.addEventListener("focusin", focused, options);
		window.addEventListener("focus", handsOn, options);
		// Once the focus is where it goes.
		window.addEventListener("focusout", () => setTimeout(say), options);
		window.addEventListener("pointerdown", pressed, options);
		window.addEventListener("blur", left, { signal: listening.signal });
		// A focused element taken off the page tells nobody.
		const saying = setInterval(say, 300);
		say();
		return () => {
			listening.abort();
			clearInterval(saying);
			delete document.documentElement.dataset.kbdMode;
		};
	}, []);
}

/** Presses Pi's own "Scroll to the end" of the chat `field` writes to, which then follows its end again. */
function toEnd(field: HTMLElement): void {
	const chat = field.closest(PANE_BODY) ?? field.closest("[data-coding-session]");
	// By its mark: renamed, the chat stays where it was read, as Pi leaves it.
	chat?.querySelector<HTMLElement>("[data-transcript-to-end][data-shown] button")?.click();
}

/**
 * Once a message is sent, as the composer is empty of it: the chat goes to its end, and, for a message to the agent, back to
 * normal mode.
 */
function useSent(): (event: KeyboardEvent) => void {
	const isSend = useKeyMatch(Send);
	const isQueue = useKeyMatch(Queue);
	const isOther = useKeyMatch(SendOther);
	const frame = useRef(0);
	const sending = (field: HTMLElement, toAgent: boolean) => {
		if (isEmpty(field)) return;
		cancelAnimationFrame(frame.current);
		const until = performance.now() + LEAVES_WITHIN;
		const look = () => {
			// The first message's composer goes with its screen.
			if (!field.isConnected) forget();
			else if (isEmpty(field)) {
				toEnd(field);
				if (toAgent && !off()) leave(field);
			} else if (performance.now() < until) frame.current = requestAnimationFrame(look);
		};
		frame.current = requestAnimationFrame(look);
	};
	const latest = useRef(sending);
	useEffect(() => {
		latest.current = sending;
	});
	useEffect(() => {
		const clicked = ({ target }: MouseEvent) => {
			if (!(target instanceof Element) || target.closest("[data-composer-send]") === null) return;
			const field = target.closest("[data-composer]")?.querySelector<HTMLElement>('[contenteditable="true"]');
			if (field != null) latest.current(field, !toPeople(field));
		};
		window.addEventListener("click", clicked, { capture: true });
		return () => {
			window.removeEventListener("click", clicked, { capture: true });
			cancelAnimationFrame(frame.current);
		};
	}, []);
	return (event) => {
		const field = document.activeElement;
		if (!(field instanceof HTMLElement) || !field.matches(FIELD) || field.matches(TERMINAL_FIELD)) return;
		const other = isOther(event);
		if (other || isSend(event) || isQueue(event)) sending(field, toPeople(field) ? other : !other);
		else cancelAnimationFrame(frame.current);
	};
}

/** The commands that move between panes and tabs: this plugin's, and Pi's by their ids. */
const MOVING: ReadonlySet<string> = new Set([
	...Object.values(MOVES).map(({ id }) => id),
	...["left", "down", "up", "right"].map((side) => `pi.layout.focus-${side}`),
	"pi.layout.previous-tab",
	"pi.layout.next-tab",
	NextItem.id,
	PreviousItem.id,
]);

/**
 * In insert mode a Ctrl+letter that moves between panes is the text's (Ctrl+K deletes the line's rest): the field gets it,
 * and Pi, which listens on the window, doesn't. One bound to another command as well stays Pi's.
 */
function useTextKeys(): void {
	const commands = useRegistry(Commands);
	const rules = useRegistry(KeyRules);
	const keeps = (event: KeyboardEvent) => {
		if (!event.ctrlKey || event.altKey || event.metaKey || !/^Key[A-Z]$/.test(event.code)) return false;
		const apple = appleDevice();
		const key = stepIndexKey(pressedStep(pressedOf(event), apple), apple);
		const bound = bindingsOf(commands, rules, apple).byFirstStep.get(key) ?? [];
		return bound.length > 0 && bound.every((each) => MOVING.has(each.bound.command));
	};
	const latest = useRef(keeps);
	useEffect(() => {
		latest.current = keeps;
	});
	useEffect(() => {
		const passed = (event: KeyboardEvent) => {
			if (off() || document.activeElement?.matches(FIELD) !== true) return;
			if (latest.current(event)) event.stopPropagation();
		};
		document.addEventListener("keydown", passed);
		return () => document.removeEventListener("keydown", passed);
	}, []);
}

export function Mode() {
	const hasKey = useCommandKeys(InsertMode) !== null;
	const mounted = useRef(false);
	useLayoutEffect(() => {
		keyed = hasKey;
		const at = document.activeElement;
		const writing = at?.matches(FIELD) === true;
		// Applied anew while the person writes: on they go. Else a Pi's own keys came a moment after the page, which gave a
		// composer the focus by then.
		if (writing && !mounted.current) write.at = location.pathname;
		else if (writing && !mayWrite()) leave(at);
		mounted.current = true;
		say();
	}, [hasKey]);
	useGuard();
	useTextKeys();
	const overlay = useOverlay();
	const menu = useRegistry(CommandMenu);
	const moves = [
		{ id: MOVES.Left.id, match: useKeyMatch(MOVES.Left) },
		{ id: MOVES.Down.id, match: useKeyMatch(MOVES.Down) },
		{ id: MOVES.Up.id, match: useKeyMatch(MOVES.Up) },
		{ id: MOVES.Right.id, match: useKeyMatch(MOVES.Right) },
	];
	const sent = useSent();
	const isNormal = useKeyMatch(NormalMode);
	const isOther = useKeyMatch(SendOther);
	const makes = [
		useKeyMatch(NewTerminal),
		useKeyMatch(NewSession),
		useKeyMatch(NewTerminalSession),
		useKeyMatch(NewListedSession),
	];
	useCommand(InsertMode, overlay ? undefined : () => void insert());
	const start = () => {
		ask();
		if (!runHere(NewListedSession.id, menu) && !runHere(NewSession.id, menu)) forget();
	};
	useCommand(StartSession, overlay ? undefined : start);
	useKeysFirst((event) => {
		if (isModifierKey(event.key)) return false;
		if (off()) {
			sent(event);
			return false;
		}
		const at = document.activeElement;
		if (whereOf(at) === "overlay") {
			// A project being picked for what is made.
			if (write.asked > 0) ask();
			return false;
		}
		if (isNormal(event)) {
			if (event.repeat) return true;
			if (takesText(at)) {
				leave(at);
				return true;
			}
			// Twice, as tmux's prefix: for the terminal's program.
			const field = whereOf(at) === "main" ? shown(PANE_IN_USE)[0]?.querySelector(TERMINAL_FIELD) : null;
			if (field != null) {
				const { key, code, ctrlKey, altKey, metaKey, shiftKey } = event;
				insert()?.dispatchEvent(
					new KeyboardEvent("keydown", {
						...{ key, code, ctrlKey, altKey, metaKey, shiftKey },
						bubbles: true,
						cancelable: true,
					}),
				);
			} else if (whereOf(at) === "sidebar") leave(null);
			return true;
		}
		write.asked = Number.NEGATIVE_INFINITY;
		if (makes.some((match) => match(event))) ask();
		if (takesText(at)) {
			if (at?.matches(FIELD) === true) write.at = location.pathname;
			// A comment on a change is saved by the key that sends the other way: Enter alone is a new line there.
			const form = at?.closest("[data-vcs-comment-form]");
			if (form != null && isOther(event)) {
				if (!event.repeat) form.querySelector<HTMLElement>("[data-vcs-comment-save]")?.click();
				return true;
			}
			sent(event);
			return false;
		}
		// Before Pi, which leaves a Ctrl+letter to a terminal that shows, also where its pane alone has the focus.
		const move = moves.find(({ match }) => match(event));
		if (move !== undefined) return event.repeat || runHere(move.id, menu);
		if (event.ctrlKey || event.altKey || event.metaKey) return false;
		if (event.key === "Escape" && leaveLines()) return true;
		const row = rowFocused();
		if (row !== undefined && event.key === "Enter") {
			// A folder's is the tree's own.
			if (row.matches("[data-folder]")) return false;
			if (!event.repeat) openRow(row);
			return true;
		}
		// A letter would go to a file's name: to the commands instead, and not to the tree.
		if (row !== undefined && event.key.length === 1 && event.key !== " ") {
			pressForCommands(keyOf(event));
			return true;
		}
		return false;
	});
	return null;
}
