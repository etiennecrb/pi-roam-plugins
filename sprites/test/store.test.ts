// What an update of the plugin keeps of what an older one had.

import assert from "node:assert/strict";
import { it } from "node:test";
import { migrated } from "../store.ts";

it("keeps the sandboxes and setup scripts of older versions", () => {
	const at = { secret: "s", expires: 7 };
	const box = { settled: true, from: "b1", made: true, left: false, users: ["other"] };
	const build = { id: "b1", script: "true", startedAt: 1, endedAt: 2, ok: true, log: "" };
	const setups = { shop: { script: "true", build, ready: { id: "b1", script: "true", at: 2 } } };
	const third = { ...at, setups, gone: ["b0"], boxes: { one: box } };
	assert.deepEqual(migrated({ machines: { m: third } }, 3), {
		machines: { m: { ...third, boxes: { one: { ...box, preview: null } } } },
	});
	const second = { ...at, templates: {}, boxes: { one: { made: true, left: false, users: [] } } };
	assert.deepEqual(migrated({ machines: { m: second } }, 2), {
		machines: {
			m: {
				...at,
				setups: {},
				gone: [],
				boxes: { one: { settled: true, from: "", made: true, left: false, users: [], preview: null } },
			},
		},
	});
});
