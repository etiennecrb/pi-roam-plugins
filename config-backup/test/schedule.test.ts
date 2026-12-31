import assert from "node:assert/strict";
import { it } from "node:test";
import { isDue, minutesOf } from "../schedule.ts";

const at = (day: number, hour: number) => new Date(2030, 0, day, hour).getTime();
const four = minutesOf("04:00")!;

it("reads an hour of the day, and nothing else", () => {
	assert.equal(four, 240);
	assert.equal(minutesOf("24:00"), undefined);
	assert.equal(minutesOf("4:00"), undefined);
});

it("is due at once the first time, then an hour after each try until one goes through", () => {
	assert.equal(isDue(at(2, 12), four, { triedAt: 0, succeeded: false }), true);
	assert.equal(isDue(at(2, 12), four, { triedAt: at(2, 12) - 60_000, succeeded: false }), false);
	assert.equal(isDue(at(2, 12), four, { triedAt: at(2, 11), succeeded: false }), true);
});

it("is due once a day, also when the hour passed while Pi was stopped", () => {
	assert.equal(isDue(at(2, 3), four, { triedAt: at(1, 4), succeeded: true }), false);
	assert.equal(isDue(at(2, 4), four, { triedAt: at(1, 4), succeeded: true }), true);
	assert.equal(isDue(at(2, 5), four, { triedAt: at(2, 4), succeeded: true }), false);
	assert.equal(isDue(at(5, 1), four, { triedAt: at(2, 4), succeeded: true }), true);
});
