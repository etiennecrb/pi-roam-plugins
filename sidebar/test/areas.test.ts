import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { areaAt, areasOf } from "../areas.ts";

const ids = (...names: string[]) => names as unknown as WorkspaceId[];
const place = (...path: string[]) => ({ id: ids(...path).at(-1) as WorkspaceId, path: ids(...path) });
const [root] = ids("pi") as [WorkspaceId];
const work = place("pi", "work");
const shop = place("pi", "work", "shop");
const deep = place("pi", "work", "shop", "deep");
const loose = place("pi", "loose");

it("takes a place right below the root that holds projects for a workspace", () => {
	assert.deepEqual(areasOf([work, shop, deep, loose], root), [work]);
	assert.deepEqual(areasOf([work, loose], root), [], "an empty one is a project like any other");
});

it("finds the workspace a session is in, however deep", () => {
	assert.equal(areaAt(ids("pi", "work", "shop", "deep", "session"), [work], root), work);
	assert.equal(areaAt(ids("pi", "loose", "session"), [work], root), undefined);
	assert.equal(areaAt(ids("pi", "session"), [work], root), undefined);
});
