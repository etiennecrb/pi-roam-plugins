import assert from "node:assert/strict";
import { it } from "node:test";
import { RailOpenItem } from "@earendil-works/pi-roam/v1/web/coding";
import { isHidden } from "../hidden.ts";

const coding = [{ id: RailOpenItem, node: null }];

it("hides the bar of the coding app on a phone", () => {
	assert.equal(isHidden({ form: "phone", items: coding }, false), true);
});

it("keeps the bar of a page whose only way Home it is", () => {
	assert.equal(isHidden({ form: "phone", items: [] }, false), false);
});

it("keeps the bar another plugin put something in", () => {
	const more = [...coding, { id: undefined, node: null }];
	assert.equal(isHidden({ form: "phone", items: more }, false), false);
});

it("keeps the bar a host's own controls lie over", () => {
	assert.equal(isHidden({ form: "phone", items: coding }, true), false);
});

it("keeps a desktop's bar", () => {
	for (const form of ["desktop", "row"] as const) assert.equal(isHidden({ form, items: coding }, false), false);
});
