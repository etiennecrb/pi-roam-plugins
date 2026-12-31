// The places keys move between, by Pi's DOM markers.

export const SIDEBAR = "[data-coding-sidebar]";
export const PANE_IN_USE = "[data-coding-area] [data-pane-group][data-focused] > [data-pane-body]";

/** Where an element is: a menu or a dialog keeps its keys. */
export type Where = "sidebar" | "overlay" | "main";

export function whereOf(element: Element): Where {
	if (element.closest('[data-command-scope="overlay"]') !== null) return "overlay";
	return element.closest(SIDEBAR) === null ? "main" : "sidebar";
}

export function shown(selector: string, within: ParentNode = document): HTMLElement[] {
	return [...within.querySelectorAll<HTMLElement>(selector)].filter((element) =>
		element.checkVisibility({ visibilityProperty: true }),
	);
}

/** What leaving the sidebar focuses, the first one shown: the pane in use, a start screen's composer, the main area. */
const MAIN = [
	PANE_IN_USE,
	'[data-coding-app] main [data-composer] [contenteditable="true"]',
	'[data-command-scope="main"]',
];

export function focusMain(): void {
	MAIN.flatMap((each) => shown(each))[0]?.focus({ preventScroll: true });
}

/** Presses a key for the page's commands alone, no field or terminal seeing it. Whether one took it. */
export function pressForCommands(key: KeyboardEventInit): boolean {
	// Not on the window itself, where a listener for capture could come after the one that runs the command.
	return !document.dispatchEvent(new KeyboardEvent("keydown", { ...key, bubbles: true, cancelable: true }));
}
