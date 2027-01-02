// Unfolds what hides a session in the sidebar while it is being chosen, and folds it again after. By the marks of the T3
// sidebar's shelves and of the projects in Pi's own: renamed, the session stays hidden.

import { drawn, SIDEBAR, shown } from "./places.ts";

/** The Sidebar plugin's shelves that fold, as it lists them. */
const SHELVES = ["working", "snoozed", "settled"].map((name) => `${SIDEBAR} [data-t3-fold="${name}"] > button`);

/** How long the sidebar may take to draw a fold, in milliseconds. */
const DRAWN_WITHIN = 300;

/** The folds opened here, by their selectors: a button may be drawn anew. */
let opened: readonly string[] = [];
/** Counts the sessions looked for: a later one ends the search before it. */
let asked = 0;

const isOpen = (fold: string) => shown(fold)[0]?.ariaExpanded === "true";
const press = (fold: string) => shown(fold)[0]?.click();

async function open(fold: string): Promise<boolean> {
	if (shown(fold)[0]?.ariaExpanded !== "false") return false;
	opened = [...opened, fold];
	press(fold);
	return drawn(() => isOpen(fold), DRAWN_WITHIN);
}

function close(fold: string): void {
	opened = opened.filter((each) => each !== fold);
	if (isOpen(fold)) press(fold);
}

/** The row of `session`, at `address`, unfolded if need be; none where it is filtered away, or another is looked for. */
export async function rowOf(session: string, address: string): Promise<HTMLElement | undefined> {
	const mine = ++asked;
	const row = () => shown(`${SIDEBAR} [data-coding-row="${CSS.escape(session)}"]`)[0];
	const there = row();
	if (there !== undefined) return there;
	// Pi's own sidebar: the places it is in, the outermost first, as its address names them.
	const places = new URL(address, location.href).pathname.split("/").filter((id) => id !== "" && id !== session);
	for (const place of places) {
		await open(`${SIDEBAR} [data-coding-fold="${CSS.escape(place)}"]`);
		if (mine !== asked) return undefined;
		const found = row();
		if (found !== undefined) return found;
	}
	for (const shelf of SHELVES) {
		if (!(await open(shelf))) continue;
		if (mine !== asked) return undefined;
		const found = row();
		if (found !== undefined) return found;
		close(shelf);
	}
	return undefined;
}

/**
 * Folds again what was unfolded, and ends the search. With a session `chosen`, the places of Pi's own sidebar stay as they
 * are, to show it; a folded shelf of the Sidebar plugin shows the session open by itself.
 */
export function foldAgain(chosen: boolean): void {
	asked++;
	for (const fold of [...opened].reverse()) if (!chosen || SHELVES.includes(fold)) close(fold);
	opened = [];
}
