import assert from "node:assert/strict";
import { it } from "node:test";
import { settles } from "../swipes.ts";

const WIDTH = 400;

it("takes a long drag or a quick one for a swipe, not one brought back", () => {
	const slow = (...xs: number[]) => xs.map((x, at) => ({ x, t: at * 200 }));
	assert.equal(settles(slow(10, 100, 200), 400, WIDTH), true, "past a third of the screen");
	assert.equal(settles(slow(10, 50, 100), 400, WIDTH), false, "short and slow");
	const quick = [
		{ x: 10, t: 0 },
		{ x: 40, t: 20 },
		{ x: 80, t: 40 },
	];
	assert.equal(settles(quick, 45, WIDTH), true, "short but quick");
	assert.equal(settles(quick, 500, WIDTH), false, "the finger rested before it left");
	const returned = [
		{ x: 300, t: 0 },
		{ x: 250, t: 50 },
		{ x: 180, t: 90 },
	];
	assert.equal(settles(returned, 95, WIDTH), false);
});
