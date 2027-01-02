import assert from "node:assert/strict";
import { it } from "node:test";
import { PinnedAt, SettledAt, SnoozedUntil } from "../contract.ts";
import { dueOf, familiesOf, withChildren } from "../family.ts";

const row = (id: string, touchedAt: number, marks: Record<string, number> = {}, attention = "none") => ({
	id,
	touchedAt,
	attention,
	marks,
});
const parents = { b: "a", c: "a" };
const ids = (rows: readonly { readonly id: string }[]) => rows.map(({ id }) => id);

/** Where `child` shows beside its parent `a`: under it, or on a shelf of its own. */
function placeOf(child: ReturnType<typeof row>, parent: ReturnType<typeof row>): string {
	const { shelves, under, parentOf } = familiesOf([child, parent], parents, 100);
	if (ids(under.get("a") ?? []).includes("b")) return "under";
	assert.equal(parentOf.get("b"), parent, "its card names its parent");
	return Object.entries(shelves).find(([, rows]) => ids(rows).includes("b"))?.[0] ?? "nowhere";
}

it("shows a child under its parent, whichever of the two works or is pinned", () => {
	for (const parent of [row("a", 50), row("a", 50, {}, "working"), row("a", 50, { [PinnedAt.name]: 9 })])
		for (const child of [row("b", 60), row("b", 60, {}, "working"), row("b", 60, {}, "failed")])
			assert.equal(placeOf(child, parent), "under");
});

it("leaves a child where the person put it, unless its parent is there too", () => {
	const pinned = { [PinnedAt.name]: 9 };
	const settled = { [SettledAt.name]: 60 };
	const snoozed = { [SnoozedUntil.name]: 200 };
	assert.equal(placeOf(row("b", 50, pinned), row("a", 50)), "pinned");
	assert.equal(placeOf(row("b", 50, settled), row("a", 50)), "settled");
	assert.equal(placeOf(row("b", 50, snoozed), row("a", 50)), "snoozed");
	for (const marks of [pinned, settled, snoozed])
		assert.equal(placeOf(row("b", 50, marks), row("a", 50, marks)), "under");
});

it("takes a quiet child along with a settled or snoozed parent, and back once it has news", () => {
	const settled = row("a", 50, { [SettledAt.name]: 60 });
	assert.equal(placeOf(row("b", 55), settled), "under");
	assert.equal(placeOf(row("b", 61), settled), "active", "it answered since");
	assert.equal(placeOf(row("b", 55, {}, "working"), settled), "working");
	const snoozed = row("a", 50, { [SnoozedUntil.name]: 200 });
	assert.equal(placeOf(row("b", 55), snoozed), "under");
	assert.equal(placeOf(row("b", 55, {}, "working"), snoozed), "working");
});

it("keeps every session, in the order its children were made, also without its parent", () => {
	const rows = [row("c", 90), row("b", 10), row("a", 50), row("d", 20)];
	const { shelves, under } = familiesOf(rows, parents, 100);
	assert.deepEqual(ids(withChildren(shelves.active, under)), ["a", "b", "c", "d"]);
	const orphans = familiesOf([rows[0]!, rows[1]!], parents, 100);
	assert.deepEqual(ids(orphans.shelves.active), ["c", "b"]);
});

it("archives a settled parent's children before it", () => {
	const settled = row("a", 50, { [SettledAt.name]: 60 });
	const at = 60 + 7 * 24 * 60 * 60_000;
	assert.deepEqual(ids(dueOf([settled, row("b", 55), row("c", 56)], parents, 7, at)), ["b", "c"]);
	assert.deepEqual(ids(dueOf([settled], parents, 7, at)), ["a"]);
	assert.deepEqual(ids(dueOf([settled, row("b", 55)], parents, 7, at - 1)), []);
});
