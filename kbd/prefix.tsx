// A prefix, as tmux's: the first press of two-step keys ("ctrl+b n"). Pi has those by itself, but leaves a control
// character such as Ctrl+B to a terminal's program, and a second press such as Enter to the composer, which would send its
// draft. So after a prefix both presses are taken here first and handed to the page's commands alone. A key bound to
// nothing then does nothing, as in tmux, and the prefix twice gives a terminal's program its own.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, useKeyMatch, useRegistry } from "@earendil-works/pi-roam/v1/web";
import {
	appleDevice,
	bindingsOf,
	Commands,
	KeyRules,
	pressedOf,
	pressedStep,
	stepIndexKey,
} from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useRef } from "react";
import { useKeysFirst } from "./keys-first.ts";
import { messages } from "./messages.ts";
import { focusMain, keyOf, pressForCommands, whereOf, withoutPlace } from "./places.ts";
import { kbdPlugin } from "./plugin.ts";

/** Its key is the prefix. It has no handler, as that key alone does nothing. */
const PrefixKey: Command = { id: kbdPlugin.id("prefix"), title: messages.message("prefix") };

export function prefixCommands(self: FacetSelf): void {
	command(self, PrefixKey);
}

const MODIFIERS = ["Alt", "Control", "Meta", "Shift"];

/** How long a terminal asked for may take to come, in milliseconds. */
const OPENS_WITHIN = 4000;

/** Pi's New terminal, by its id, which isn't in its API: renamed, the focus may stay behind when one opens. */
const NEW_TERMINAL = "pi.terminals.new";

/** Whether two presses are a two-step key of New terminal, whichever keys it has. */
function useOpensTerminal(): (first: KeyboardEvent, second: KeyboardEvent) => boolean {
	const commands = useRegistry(Commands);
	const rules = useRegistry(KeyRules);
	return (first, second) => {
		const apple = appleDevice();
		const pressed = [first, second].map((event) => stepIndexKey(pressedStep(pressedOf(event), apple), apple));
		const keys = bindingsOf(commands, rules, apple).byCommand.get(NEW_TERMINAL) ?? [];
		return keys.some(({ steps }) => steps.map((step) => stepIndexKey(step, apple)).join(" ") === pressed.join(" "));
	};
}

export function Prefix() {
	const isPrefix = useKeyMatch(PrefixKey);
	const opensTerminal = useOpensTerminal();
	/** The prefix pressed, until the next key. */
	const prefix = useRef<KeyboardEvent>(undefined);
	const frame = useRef(0);
	// A new terminal takes the place of the one focused, and the focus may be lost with it: back to its pane, which
	// hands it on. Until the next press.
	const keepFocus = (until: number) => {
		const at = document.activeElement;
		if (at === null || at === document.body || at.matches('[data-command-scope="main"]')) focusMain();
		if (performance.now() < until) frame.current = requestAnimationFrame(() => keepFocus(until));
	};
	useKeysFirst((event) => {
		if (MODIFIERS.includes(event.key)) return false;
		cancelAnimationFrame(frame.current);
		const at = document.activeElement;
		const first = prefix.current;
		// Pi's hint shows for as long as it waits: a click or a move of the focus ends it.
		if (first === undefined || document.querySelector("[data-key-pending]") === null) {
			prefix.current = undefined;
			if (!isPrefix(event) || (at !== null && whereOf(at) === "overlay")) return false;
			if (!pressForCommands(withoutPlace(event))) return false;
			prefix.current = event;
			return true;
		}
		if (!event.repeat) prefix.current = undefined;
		const terminal = opensTerminal(first, event);
		// It opens in the session's panes: from the sidebar, the focus goes there first, to end in it.
		if (terminal && at !== null && whereOf(at) === "sidebar") {
			focusMain();
			pressForCommands(withoutPlace(first));
		}
		const ran = pressForCommands(keyOf(event));
		if (!ran && isPrefix(event)) return false;
		if (ran && terminal) keepFocus(performance.now() + OPENS_WITHIN);
		return true;
	});
	useEffect(() => {
		const stop = () => cancelAnimationFrame(frame.current);
		window.addEventListener("pointerdown", stop, { capture: true });
		return () => {
			window.removeEventListener("pointerdown", stop, { capture: true });
			stop();
		};
	}, []);
	return null;
}
