// The texts of titling, without a server.

import assert from "node:assert/strict";
import { it } from "node:test";
import { firstMessageName, titleFrom, titleRequest } from "../title.ts";

it("spells the first message's name as Pi does", () => {
	assert.equal(firstMessageName("  fix\n\tthe login "), "fix the login");
	assert.equal(firstMessageName("a".repeat(120)), "a".repeat(100));
	assert.equal(firstMessageName(`${"a".repeat(99)}😀`), "a".repeat(99));
});

it("takes a title out of its quotes, and nothing that is no title", () => {
	assert.equal(titleFrom('"Fix the login redirect."\n'), "Fix the login redirect");
	assert.equal(titleFrom("**Réparer la connexion**"), "Réparer la connexion");
	for (const none of ["", "NONE", "NONE.", "I can't title this, ".repeat(6)]) assert.equal(titleFrom(none), undefined);
});

it("cuts long messages in the request", () => {
	assert.ok(titleRequest([{ by: "person", text: "a".repeat(9000) }]).length < 2200);
});
