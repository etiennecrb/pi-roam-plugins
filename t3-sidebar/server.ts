// The sidebar on the server: its marks, its lists, its item in Settings and the person's own images.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { ArchiveAfter } from "./archive-after.ts";
import {
	OldTerminalMark,
	PinnedAt,
	ProjectIconMark,
	Projects,
	Sessions,
	SettingsKind,
	SettledAt,
	SnoozedUntil,
} from "./contract.ts";
import { ProjectUploads } from "./project-uploads.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [ProjectUploads, ArchiveAfter]);
	serveMarks(host, [PinnedAt, SettledAt, SnoozedUntil, ProjectIconMark, OldTerminalMark]);
	thingServer(host, SettingsKind, { implement: () => ({}) });
	serveSelections(host, [Sessions, Projects]);
});
