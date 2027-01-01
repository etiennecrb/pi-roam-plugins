// Asking for the key, in Pi's own sign-in form: a masked field, whose answer stays on the server. Exa is asked whether it
// knows the key, as its MCP server takes a wrong one and fails only later, at the first search.

import type { CredentialFlow } from "@earendil-works/pi-roam/v1/server/auth";
import { EXA_FLOW } from "./contract.ts";
import { messages } from "./messages.ts";

/** An address of Exa's that reads the key before the rest: with an empty body, it searches nothing. */
const CHECK_URL = "https://api.exa.ai/search";
const CHECK_MS = 15_000;

// Pi shows a flow's questions and failures as they are written: they have no translation.
export const exaFlow: CredentialFlow = {
	flow: EXA_FLOW,
	methods: [{ method: "api_key", label: messages.message("method") }],
	failures: "own",
	run: async (interaction) => {
		const key = (await interaction.prompt({ type: "secret", message: "Exa API key" })).trim();
		// What a header can hold: a fetch's own error about it would name the key.
		if (!/^[\x21-\x7e]+$/.test(key)) throw new Error("That isn't an Exa API key.");
		if ((await statusFor(key, interaction.signal)) === 401) throw new Error("Exa doesn't know this key.");
		return key;
	},
};

async function statusFor(key: string, signal: AbortSignal): Promise<number> {
	try {
		const answer = await fetch(CHECK_URL, {
			method: "POST",
			headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
			body: "{}",
			redirect: "error",
			signal: AbortSignal.any([signal, AbortSignal.timeout(CHECK_MS)]),
		});
		await answer.body?.cancel();
		return answer.status;
	} catch {
		signal.throwIfAborted();
		throw new Error("Pi couldn't reach Exa to check the key. Try again.");
	}
}
