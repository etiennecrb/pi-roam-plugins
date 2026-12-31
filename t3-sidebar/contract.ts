// What the sidebar stores about a session, per person (marks: nobody else sees them), and the one list it draws. The
// marks are times, so each also gives its shelf's order.

import { bool, type EpochMs, int, NO_TIME, str, viewer } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { t3sidebarPlugin } from "./plugin.ts";

/** When the person pinned a session; none: not pinned. */
export const PinnedAt = t3sidebarPlugin.mark("pinned-at", int<EpochMs>({ min: 0 }), NO_TIME);

/** When the person settled a session. It is settled until something happens in it after that. */
export const SettledAt = t3sidebarPlugin.mark("settled-at", int<EpochMs>({ min: 0 }), NO_TIME);

/** Until when the person snoozed a session. */
export const SnoozedUntil = t3sidebarPlugin.mark("snoozed-until", int<EpochMs>({ min: 0 }), NO_TIME);

/**
 * Whether the person made a session as a terminal while this plugin made them; carried over to the Terminal sessions
 * plugin's own mark (`useKeptTerminals`).
 */
export const OldTerminalMark = t3sidebarPlugin.mark("terminal", bool(), false);

/** Every session below the sidebar's root: the pinned ones first (so none waits on a later page), then the newest. */
export const Sessions = t3sidebarPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [
		{ by: "mark", mark: PinnedAt.name, dir: "desc" },
		{ by: "touchedAt", dir: "desc" },
	],
});

/** The icon the person chose for a project (`project-look.ts`); none: made from its name. */
export const ProjectIconMark = t3sidebarPlugin.mark("project-icon", str({ max: 64 }), "");

/** Every project below the sidebar's root, for its icon. */
export const Projects = t3sidebarPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});

/**
 * The sidebar's own item in Settings: one in Global, which comes down to every project, where its screen is about the
 * project it is opened from. It holds nothing itself: what it changes are the person's marks.
 */
export const SettingsKind = t3sidebarPlugin.thing("settings", {
	version: 1,
	state: {},
	methods: {},
	ticks: { read: { label: messages.message("tickRead"), gives: [], atLeast: viewer } },
	seed: { name: "T3 sidebar", input: {} },
});
