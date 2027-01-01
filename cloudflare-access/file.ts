// The plugin's config file, beside `pi.json`: the Access application it trusts, and whom it signs in. Nothing in it is
// secret: Access signs its tokens with a key only Cloudflare has.

import { obj, str } from "@earendil-works/pi-roam/v1";
import { defineConfigFile } from "@earendil-works/pi-roam/v1/server";
import { cloudflareaccessPlugin } from "./plugin.ts";

/** Who reports on the file to `pi-roam config`. */
export const REPORTER = cloudflareaccessPlugin.id("sign-in");

export const AccessFile = defineConfigFile({
	name: "etienne.cloudflareaccess.json",
	format: "jsonc",
	schema: obj({
		/** The team, as in `<team>.cloudflareaccess.com`. */
		team: str({ pattern: "^[a-z0-9]([a-z0-9-]*[a-z0-9])?$" }),
		/** The application's Audience (AUD) tag. */
		audience: str({ pattern: "^[0-9a-f]{64}$" }),
		/** The address this Pi's owner signs in to Access with. */
		owner: str({ pattern: "^[^\\s@]+@[^\\s@]+$" }),
	}),
	display: { "/team": "value", "/audience": "value", "/owner": "value" },
	reporters: [REPORTER],
});
