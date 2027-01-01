// The file tree of the pane in use, whose rows the keys that scroll go through instead. Pi's tree has keys of its own once a
// row has the focus: the arrows, which are pressed here, and the letters, which go to a name and are not left to it
// (`mode.tsx`). By the roles of its rows and marks of the Files pane: renamed, the keys scroll.

import { drawn, PANE_IN_USE, shown } from "./places.ts";

const ROW = '[role="treeitem"]';

type Step = "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight" | "Home" | "End";

/** The row focused, of a tree in a pane. */
export function rowFocused(): HTMLElement | undefined {
	const at = document.activeElement;
	return at instanceof HTMLElement && at.matches(`${PANE_IN_USE} ${ROW}`) ? at : undefined;
}

/** Opens what `row` is: a file's row takes no key by itself. */
export function openRow(row: HTMLElement): void {
	row.click();
}

/** Takes `step` in the tree of the pane in use; whether it has one. The first step goes to the row left last. */
export function stepInTree(step: Step): boolean {
	const pane = shown(PANE_IN_USE)[0];
	const tree = pane === undefined ? undefined : treeOf(pane);
	if (pane === undefined || tree === undefined) return false;
	const row = rowFocused();
	if (row === undefined) {
		enter(tree);
		return true;
	}
	if (step === "ArrowRight" && !row.matches("[data-folder]")) openRow(row);
	else if (step === "ArrowLeft" && row.ariaLevel === "1" && row.ariaExpanded !== "true") toParent(pane, row);
	else row.dispatchEvent(new KeyboardEvent("keydown", { key: step, code: step, bubbles: true, cancelable: true }));
	return true;
}

/** How long a pane's files may take to come as it opens, in milliseconds. */
const COMES_WITHIN = 3000;

/** Counts the panes gone to: a later one ends the wait for the files of the one before. */
let entered = 0;

/**
 * Goes on from a pane's body, as it gets the focus, to the row left last, so that what Enter opens is seen. A pane that
 * opens draws its files anew a moment after they came, and the row focused goes with them: back to one then.
 */
export async function enterTree(body: HTMLElement): Promise<void> {
	const mine = ++entered;
	const until = performance.now() + COMES_WITHIN;
	// Once what gave it the focus is done, and before another key.
	await Promise.resolve();
	while (mine === entered && performance.now() < until) {
		const at = document.activeElement;
		if (at === body || at === document.body || at === null) {
			const pane = shown(PANE_IN_USE)[0];
			const tree = pane === undefined ? undefined : treeOf(pane);
			if (tree !== undefined) enter(tree);
		} else if (rowFocused() === undefined) return;
		await new Promise(requestAnimationFrame);
	}
}

/** The list of terminals is a tree too, and has its own keys. */
function treeOf(pane: HTMLElement): HTMLElement | undefined {
	return shown('[role="tree"]', pane).find((each) => each.closest("[data-terminals-list]") === null);
}

function enter(tree: HTMLElement): void {
	(shown(`${ROW}[tabindex="0"]`, tree)[0] ?? shown(ROW, tree)[0])?.focus();
}

/** The Files pane's folder above, its rows then in place of these. */
function toParent(pane: HTMLElement, row: HTMLElement): void {
	// Hidden where the pane is narrow, it works all the same.
	const parent = [...pane.querySelectorAll<HTMLElement>("[data-files-crumbs] [data-files-crumb]")].at(-1);
	if (parent === undefined) return;
	parent.click();
	void drawn(() => !row.isConnected && shown(`${PANE_IN_USE} ${ROW}`).length > 0).then((there) => {
		const tree = shown(`${PANE_IN_USE} [role="tree"]`)[0];
		if (there && tree !== undefined && rowFocused() === undefined) enter(tree);
	});
}
