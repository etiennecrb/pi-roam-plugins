// Asking for a Sprites token, in Pi's own sign-in form: a masked field, whose answer stays on the server. What is kept is
// a narrower copy, which reaches this plugin's own Sprites and nothing else.

import type { CredentialFlow } from "@earendil-works/pi-roam/v1/server/auth";
import { SPRITES_FLOW } from "./contract.ts";
import { messages } from "./messages.ts";
import { narrowed, SpritesError } from "./sprites.ts";

/** What the flow hands over. */
export type Access = { readonly token: string; readonly expires: number };

// Pi shows a flow's questions and failures as they are written: they have no translation.
export const spritesFlow: CredentialFlow = {
	flow: SPRITES_FLOW,
	methods: [{ method: "api_key", label: messages.message("method") }],
	failures: "own",
	run: async (interaction): Promise<Access> => {
		const token = (await interaction.prompt({ type: "secret", message: "Sprites token" })).trim();
		// What a header can hold: a fetch's own error about it would name the token.
		if (!/^[\x21-\x7e]+$/.test(token)) throw new Error("That isn't a Sprites token.");
		try {
			return await narrowed(token);
		} catch (error) {
			interaction.signal.throwIfAborted();
			if (error instanceof SpritesError && error.status === 401) throw new Error("Fly doesn't know this token.");
			throw error instanceof SpritesError ? error : new Error("Pi couldn't check the token with Fly. Try again.");
		}
	},
};
