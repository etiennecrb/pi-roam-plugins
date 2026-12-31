// The person's own choice of when a settled session is archived by itself (`auto-archive.tsx`).

import { int } from "@earendil-works/pi-roam/v1";
import { t3sidebarPlugin } from "./plugin.ts";

export const DAYS_MAX = 365;

/** After how many days settled a session is archived; 0: never. */
export const ArchiveAfter = t3sidebarPlugin.preference<number>("archive-after-days", {
	version: 1,
	schema: int({ min: 0, max: DAYS_MAX }),
	default: 7,
});
