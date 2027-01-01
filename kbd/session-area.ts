// A session's panes as the coding app keeps them: its page slot, met here by its name, as no command of Pi's splits at the
// left or above. The slot isn't in its API. A Pi keeping it in another version would lose the panes shown to this one's
// declaration, so the version is read in the browser's storage first, and nothing is done with another.

import type { Host, Principal } from "@earendil-works/pi-roam/v1";
import { plugin, type StoredSlotValue, slotOf } from "@earendil-works/pi-roam/v1/web";
import {
	groupsOf,
	type PaneEdge,
	type PaneGroupId,
	type PaneId,
	parsePaneTree,
	splitPane,
} from "@earendil-works/pi-roam/v1/web/layout";

type Area = { readonly [key: string]: StoredSlotValue };

const NAME = "pi.coding.area";
const VERSION = 1;

const AreaSlot = plugin("pi.coding").pageSlot<Area>("area", {
	initial: {},
	stored: {
		version: VERSION,
		parse: (value) =>
			typeof value === "object" && value !== null && "tree" in value && parsePaneTree(value.tree) !== undefined
				? (value as Area)
				: undefined,
	},
});

/** Whether Pi keeps the panes of `session` in the version known here. */
function isKnown(session: string): boolean {
	try {
		for (let at = 0; at < localStorage.length; at++) {
			const key = localStorage.key(at);
			if (key?.endsWith(`:${NAME}:${session}`) !== true) continue;
			const record: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
			return typeof record === "object" && record !== null && "version" in record && record.version === VERSION;
		}
	} catch {
		// No storage, or a record that isn't one: not known.
	}
	return false;
}

/** Splits tab `pane` of group `group` off at `edge` of it, in the session shown. Whether it did. */
export function splitAt<P extends Principal>(host: Host<P>, pane: string, group: string, edge: PaneEdge): boolean {
	const session = document.querySelector<HTMLElement>("[data-coding-session]")?.dataset.codingSession;
	if (session === undefined || !isKnown(session)) return false;
	const slot = slotOf(host, AreaSlot, session);
	const area = slot.read();
	const tree = parsePaneTree(area.tree);
	const from = tree === undefined ? undefined : groupsOf(tree).find((each) => each.paneGroup === group);
	// Not a layout nested in a view, whose panes another keeps.
	if (tree === undefined || from === undefined || !from.tabs.includes(pane as PaneId)) return false;
	const split = splitPane(tree, pane as PaneId, group as PaneGroupId, edge);
	if (split === tree) return false;
	slot.set({ ...area, tree: split as unknown as StoredSlotValue });
	return true;
}
