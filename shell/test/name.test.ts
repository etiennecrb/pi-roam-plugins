import assert from "node:assert/strict";
import { it } from "node:test";
import { terminalName } from "../name.ts";

it("numbers a terminal from the second on, filling a gap", () => {
	assert.equal(terminalName("Terminal", new Set()), "Terminal");
	assert.equal(terminalName("Terminal", new Set(["Terminal", "Terminal 3"])), "Terminal 2");
});
