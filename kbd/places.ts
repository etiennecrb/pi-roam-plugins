// The places keys move between, by Pi's DOM markers, and Pi's commands there.

import { commandsAt, isTextField, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useState } from "react";

export const SIDEBAR = "[data-coding-sidebar]";
export const PANE_BODY = "[data-pane-body]";
export const PANE_IN_USE = "[data-coding-area] [data-pane-group][data-focused] > [data-pane-body]";
const COMPOSER_FIELD = '[data-composer] [contenteditable="true"]';
export const TERMINAL_FIELD = "[data-terminal-input]";
/** Where insert mode writes. */
export const FIELD = `${COMPOSER_FIELD}, ${TERMINAL_FIELD}`;
const MAIN = '[data-command-scope="main"]';

/** Where an element is: a menu or a dialog keeps its keys. */
export type Where = "sidebar" | "overlay" | "main";

export function whereOf(element: Element | null): Where {
	if (element?.closest('[data-command-scope="overlay"], [role="dialog"], [role="menu"]') != null) return "overlay";
	return element?.closest(SIDEBAR) == null ? "main" : "sidebar";
}

/** Whether a menu or a dialog has the focus, whose keys are its own. */
export function useOverlay(): boolean {
	const [overlay, setOverlay] = useState(false);
	useEffect(() => {
		const focused = ({ target }: Event) => {
			if (target instanceof Element) setOverlay(whereOf(target) === "overlay");
		};
		document.addEventListener("focusin", focused);
		return () => document.removeEventListener("focusin", focused);
	}, []);
	return overlay;
}

/** Whether what is typed goes to a text or a terminal: insert mode. */
export function useTyping(): boolean {
	const [typing, setTyping] = useState(() => takesText(document.activeElement));
	useEffect(() => {
		const look = () => setTyping(takesText(document.activeElement));
		// Once the focus is where it goes.
		const left = () => setTimeout(look);
		document.addEventListener("focusin", look);
		document.addEventListener("focusout", left);
		look();
		return () => {
			document.removeEventListener("focusin", look);
			document.removeEventListener("focusout", left);
		};
	}, []);
	return typing;
}

export function shown(selector: string, within: ParentNode = document): HTMLElement[] {
	return [...within.querySelectorAll<HTMLElement>(selector)].filter((element) =>
		element.checkVisibility({ visibilityProperty: true }),
	);
}

/** Whether `element` takes the keys typed: a composer, a terminal, or any other text field. */
export function takesText(element: Element | null): boolean {
	return isTextField(element) || element?.tagName === "IFRAME";
}

/** Focuses the pane in use itself, not what is written in it; a screen without panes, its main area. */
export function focusMain(): void {
	(shown(PANE_IN_USE)[0] ?? shown(MAIN)[0])?.focus({ preventScroll: true });
}

/** The pane in use: its tabs in their order, and the one it shows. */
export function paneInUse():
	| { readonly group: string; readonly tabs: readonly string[]; readonly shown: string | undefined }
	| undefined {
	const body = shown(PANE_IN_USE)[0];
	const group = body?.closest<HTMLElement>("[data-pane-group]");
	if (body === undefined || group == null) return undefined;
	const tabs = [...group.querySelectorAll<HTMLElement>("[data-pane-tab]")]
		.filter((tab) => tab.closest("[data-pane-group]") === group)
		.map((tab) => tab.dataset.paneTab ?? "");
	// A tab alone may be drawn as a title.
	const id = group.dataset.paneGroup ?? "";
	return { group: id, tabs: tabs.length === 0 ? [body.dataset.pane ?? ""] : tabs, shown: body.dataset.pane };
}

/** The field of the pane in use, or of a screen without panes: its composer, its terminal or a comment being written. */
export function fieldInUse(): HTMLElement | undefined {
	const pane = shown(PANE_IN_USE)[0];
	// A terminal's field may be out of sight by its style, while its screen shows.
	return pane === undefined
		? shown(`[data-coding-app] main :is(${COMPOSER_FIELD})`)[0]
		: (shown(COMPOSER_FIELD, pane)[0] ??
				pane.querySelector<HTMLElement>(TERMINAL_FIELD) ??
				shown("[data-vcs-comment-text]", pane)[0]);
}

/** Runs the command of that id handled nearest to the focus. Whether there was one. */
export function runHere(id: string, menu: Parameters<typeof runCommand>[2], args?: unknown): boolean {
	const found = commandsAt(document.activeElement).find(({ command }) => command === id);
	if (found === undefined) return false;
	runCommand(id, () => found.handler.run(args), menu);
	return true;
}

/** Once the page drew `state`, within that many milliseconds; whether it did. */
export function drawn(state: () => boolean, within = 1000): Promise<boolean> {
	const until = performance.now() + within;
	return new Promise((resolve) => {
		const look = () => {
			if (state()) resolve(true);
			else if (performance.now() > until) resolve(false);
			else requestAnimationFrame(look);
		};
		requestAnimationFrame(look);
	});
}

/** The key `event` is, to press it again. */
export function keyOf({ key, code, ctrlKey, altKey, metaKey, shiftKey, repeat }: KeyboardEvent): KeyboardEventInit {
	return { key, code, ctrlKey, altKey, metaKey, shiftKey, repeat };
}

/** Presses a key for the page's commands alone, nothing focused seeing it. */
export function pressForCommands(key: KeyboardEventInit): void {
	// Not on the window itself, where a listener for capture could come after the one that runs the command.
	document.dispatchEvent(new KeyboardEvent("keydown", { ...key, bubbles: true, cancelable: true }));
}
