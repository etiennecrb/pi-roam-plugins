// What the composer says for each mode, as a Pi's own file chooses it, from the server to every page.

import { obj, opt, PersonId, Server, type Static, str } from "@earendil-works/pi-roam/v1";
import { kbdPlugin } from "./plugin.ts";

/** A text by mode: empty, nothing is said; left out, the plugin's own. */
export const Texts = obj({ normal: opt(str({ max: 20 })), insert: opt(str({ max: 20 })) });
export type Texts = Static<typeof Texts>;

export const ModeTexts = kbdPlugin.remote("mode-texts", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { texts: Texts },
});
