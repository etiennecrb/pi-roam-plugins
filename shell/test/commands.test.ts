import assert from "node:assert/strict";
import { it } from "node:test";
import { isBusy } from "../commands-running.ts";

it("counts a terminal as busy unless its shell is at the prompt", async () => {
	const at = (front: () => Promise<{ kind: "program" } | { kind: "job"; pid: number } | { kind: "unknown" }>) =>
		isBusy({ ended: false, attachment: { foreground: front } });
	assert.equal(await at(async () => ({ kind: "program" })), false);
	assert.equal(await at(async () => ({ kind: "job", pid: 1 })), true);
	assert.equal(await at(async () => ({ kind: "unknown" })), true);
	assert.equal(await at(() => Promise.reject(new Error("an older daemon"))), true);
	assert.equal(await isBusy({ ended: false, attachment: undefined }), true, "out of reach");
	assert.equal(await isBusy({ ended: true, attachment: undefined }), false);
});
