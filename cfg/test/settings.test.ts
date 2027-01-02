// Global's switches while Pi, at its first start, hasn't made the things that hold them.

import assert from "node:assert/strict";
import { it } from "node:test";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { seedOf } from "../settings.ts";

const KIND = { name: "example.switches" };

/** A Pi whose one thing of each kind has no id until `made`, or never. */
function pi(made?: Promise<string>) {
	const thing = {
		watch: async (ctx: { abortSignal?: AbortSignal }) => ({
			value: "",
			closed: new Promise((ended) => ctx.abortSignal?.addEventListener("abort", () => ended({ kind: "aborted" }))),
			start: (call: (value: object) => Promise<void>) => void made?.then((value) => call({ kind: "value", value })),
			stop: async () => {},
		}),
	};
	return { ...context, get: async () => ({ thing }) } as unknown as Ctx<PiRoamPrincipal>;
}

it("waits for a thing Pi hasn't made yet", async () => {
	const made = new Promise<string>((done) => setTimeout(() => done("the-thing"), 20));
	assert.equal(await seedOf(KIND, pi(made)), "the-thing");
});

it("says which thing never came", async () => {
	await assert.rejects(seedOf(KIND, pi(), 20), /Pi has no example\.switches/);
});
