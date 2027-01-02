import assert from "node:assert/strict";
import { it } from "node:test";
import { PinnedAt, SettledAt, SnoozedUntil } from "../contract.ts";
import { FOREVER, isDue, neighbour, shelfOf, shelvesOf, snoozeChoices } from "../shelves.ts";

const row = (touchedAt: number, marks: Record<string, number> = {}, attention = "none") => ({
	touchedAt,
	attention,
	marks,
});

it("puts a session on the first shelf that applies: snoozed, settled, pinned, working, active", () => {
	const all = { [PinnedAt.name]: 5, [SettledAt.name]: 50, [SnoozedUntil.name]: 200 };
	assert.equal(shelfOf(row(10, all), 100), "snoozed");
	assert.equal(shelfOf(row(10, all), 200), "settled", "its snooze is over");
	assert.equal(shelfOf(row(10, { [PinnedAt.name]: 5 }, "working"), 100), "pinned", "a pinned one stays put");
	assert.equal(shelfOf(row(10, {}, "working"), 100), "working");
	assert.equal(shelfOf(row(10, {}, "failed"), 100), "active");
});

it("brings a settled session back once something happens in it", () => {
	assert.equal(shelfOf(row(50, { [SettledAt.name]: 50 }), 100), "settled");
	assert.equal(shelfOf(row(51, { [SettledAt.name]: 50 }), 100), "active");
	assert.equal(shelfOf(row(50, { [SettledAt.name]: 50 }, "working"), 100), "working");
});

it("archives what stayed settled for the days asked, never at 0", () => {
	const day = 24 * 60 * 60_000;
	const settled = row(50, { [SettledAt.name]: 100 });
	assert.ok(!isDue(settled, 7, 100 + 7 * day - 1));
	assert.ok(isDue(settled, 7, 100 + 7 * day));
	assert.ok(!isDue(settled, 0, 100 + 700 * day));
	assert.ok(!isDue(row(101, { [SettledAt.name]: 100 }), 7, 100 + 7 * day), "something happened since");
	assert.ok(!isDue(row(50), 7, 100 + 7 * day), "never settled");
});

it("orders each shelf: the newest pin, activity and settling first, the next to wake first", () => {
	const shelves = shelvesOf(
		[
			row(1, { [PinnedAt.name]: 1 }),
			row(2, { [PinnedAt.name]: 9 }),
			row(3),
			row(4),
			row(5, { [SnoozedUntil.name]: 900 }),
			row(6, { [SnoozedUntil.name]: 300 }),
		],
		100,
	);
	assert.deepEqual(
		shelves.pinned.map((each) => each.touchedAt),
		[2, 1],
	);
	assert.deepEqual(
		shelves.active.map((each) => each.touchedAt),
		[4, 3],
	);
	assert.deepEqual(
		shelves.snoozed.map((each) => each.touchedAt),
		[6, 5],
	);
});

it("offers snoozes that all lie ahead, each once", () => {
	for (const day of [28, 29, 30, 31])
		for (const hour of [8, 18]) {
			const now = new Date(2026, 11, day, hour, 30);
			const choices = snoozeChoices(now);
			assert.ok(choices.every(({ until }) => until > now.getTime()));
			assert.equal(new Set(choices.map(({ until }) => until)).size, choices.length);
			assert.equal(choices.at(-1)?.until, FOREVER);
			assert.ok(new Date(FOREVER).getTime() === FOREVER);
		}
	assert.ok(!snoozeChoices(new Date(2026, 11, 27, 12)).some(({ choice }) => choice === "week"), "Sunday");
});

it("steps through the list and wraps at its ends", () => {
	assert.equal(neighbour(["a", "b"], "b", 1), "a");
	assert.equal(neighbour(["a", "b"], undefined, -1), "b");
	assert.equal(neighbour([], "a", 1), undefined);
});
