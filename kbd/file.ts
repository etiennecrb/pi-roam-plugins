// The plugin's config file, beside `pi.json`. It is optional, and so is each of its fields.

import { obj, opt } from "@earendil-works/pi-roam/v1";
import { defineConfigFile } from "@earendil-works/pi-roam/v1/server";
import { Texts } from "./mode-texts.ts";
import { kbdPlugin } from "./plugin.ts";

/** Who reports on the file to `pi-roam config`. */
export const REPORTER = kbdPlugin.id("settings");

export const KeyboardFile = defineConfigFile({
	name: "etiennecrb.kbd.json",
	format: "jsonc",
	schema: obj({ modeText: opt(Texts) }),
	display: { "/modeText/normal": "value", "/modeText/insert": "value" },
	reporters: [REPORTER],
});
