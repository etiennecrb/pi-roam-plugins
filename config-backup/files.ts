// The plugin's two config files, beside `pi.json`: where the backup goes (written by a person), and the workspaces (what
// a new Pi is filled from, and what the backup keeps current). Two, so that a backup never rewrites what a person wrote.

import { map, obj, opt, str, unknown } from "@earendil-works/pi-roam/v1";
import { defineConfigFile } from "@earendil-works/pi-roam/v1/server";
import { configBackupPlugin } from "./plugin.ts";

/** Who reports on both files to `pi-roam config`. */
export const REPORTER = configBackupPlugin.id("keeper");

export const BackupFile = defineConfigFile({
	name: "etienne.config-backup.json",
	format: "jsonc",
	schema: obj({
		/** The GitHub repository, as `owner/name`. */
		repository: str({ pattern: "^[\\w.-]+/[\\w.-]+$" }),
		/** The workspaces file's path in it. */
		path: str({ pattern: "^[\\w.-]+(/[\\w.-]+)*$" }),
		/** The hour of the day, in the machine's time zone. */
		at: opt(str({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" })),
	}),
	display: { "/repository": "value", "/path": "value", "/at": "value" },
	reporters: [REPORTER],
});

export const WorkspacesFile = defineConfigFile({
	name: "etienne.config-backup.workspaces.json",
	format: "json",
	// Entries arrive as written: `readSnapshot` checks each by itself.
	schema: obj({
		settings: opt(map(unknown())),
		mcpServers: opt(map(unknown())),
		workspaces: opt(map(unknown())),
	}),
	display: { "/settings/*": "present", "/mcpServers/*": "present", "/workspaces/*": "present" },
	reporters: [REPORTER],
});
