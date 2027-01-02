// The Exa key (`etiennecrb.exa.key`): a person's API key for a place, with the MCP server that uses it. Only people make
// one or replace its key: a make hands over a finished sign-in, never the key, and nothing answers the key.

import { editor, type IdOf, method, nul, obj, str, viewer } from "@earendil-works/pi-roam/v1";
import { AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import { messages } from "./messages.ts";
import { exaPlugin } from "./plugin.ts";

export const ExaKeyKind = exaPlugin.thing("key", {
	version: 1,
	make: { atLeast: editor, for: "people" },
	/** `server`: the id of its MCP server (`""`: not made yet). */
	state: { server: str() },
	methods: { replaceKey: method(obj({ attempt: AttemptId }), nul()) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["server"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), for: "people", gives: ["read", "replaceKey"], atLeast: editor },
	},
	input: obj({ attempt: AttemptId }),
});

export type ExaKeyId = IdOf<typeof ExaKeyKind>;
export const ExaKeyId = str<ExaKeyId>();

/** The sign-in flow that asks for the key. */
export const EXA_FLOW = flowOf(ExaKeyKind);
