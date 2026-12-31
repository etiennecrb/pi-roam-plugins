// The sidebar's names on the page: what it keeps on this device.

import { arr, bool, obj, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";

const web = plugin("etienne.t3sidebar");

/** The projects the list is filtered to; none: every project. */
export const Scope = web.pageSlot<readonly WorkspaceId[]>("scope", {
	initial: [],
	stored: { version: 1, schema: arr(WorkspaceId) },
});

/** The workspace (`areas.ts`) the sidebar shows; none: everything. */
export const AreaShown = web.pageSlot<readonly WorkspaceId[]>("area", {
	initial: [],
	stored: { version: 1, schema: arr(WorkspaceId, { max: 1 }) },
});

export type OpenShelves = {
	readonly working: boolean;
	readonly snoozed: boolean;
	readonly settled: boolean;
	readonly things: boolean;
};

/** Which shelves are open. */
export const Shelves = web.pageSlot<OpenShelves>("shelves", {
	initial: { working: true, snoozed: false, settled: false, things: false },
	stored: { version: 3, schema: obj({ working: bool(), snoozed: bool(), settled: bool(), things: bool() }) },
});
