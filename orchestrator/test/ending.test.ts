import assert from "node:assert/strict";
import { it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { happened, isReported } from "../ending.ts";
import type { ThingsFacts } from "../facts.ts";
import { endingOf, excerpt, reportText } from "../texts.ts";

const told = { answeredAt: 10, endedAt: 20, closed: false };
const facts = (change: Partial<ThingsFacts>): ThingsFacts => ({
	attention: "none",
	touchedAt: 20,
	run: "idle",
	reason: "",
	answeredAt: 10,
	...change,
});

it("sees an answer once the child is at rest, and each only once", () => {
	assert.equal(happened(told, facts({ answeredAt: 30, attention: "working", run: "busy" })).kind, "nothing");
	assert.deepEqual(happened(told, facts({ answeredAt: 30 })), { kind: "answered", at: 30 });
	assert.equal(happened({ ...told, answeredAt: 30 }, facts({ answeredAt: 30 })).kind, "nothing");
});

it("sees a failure or a stop once, until the child's next message", () => {
	const failed = facts({ attention: "failed", run: "failed", reason: "overloaded", touchedAt: 40 });
	assert.deepEqual(happened(told, failed), { kind: "failed", at: 40, reason: "overloaded" });
	assert.equal(happened({ ...told, endedAt: 40 }, failed).kind, "nothing");
	assert.equal(happened(told, facts({ run: "stopped", touchedAt: 50 })).kind, "stopped");
});

it("sees a child archived or deleted once, and its answers again once it is back", () => {
	assert.equal(happened(told, undefined).kind, "closed");
	assert.equal(happened({ ...told, closed: true }, undefined).kind, "nothing");
	assert.equal(happened({ ...told, closed: true }, facts({ answeredAt: 30 })).kind, "answered");
});

it("leaves a person's talk with the child to them, once the parent has its result", () => {
	assert.ok(isReported(true, { kind: "person" }));
	assert.ok(!isReported(false, { kind: "person" }));
	assert.ok(isReported(false, { kind: "agent" }));
	assert.ok(isReported(false, null));
});

it("tells a question by how the answer starts", () => {
	assert.equal(endingOf("Question: net or gross?"), "question");
	assert.equal(endingOf("\n**Question:** net or gross?"), "question");
	assert.equal(endingOf("The question: answered."), "finished");
});

it("cuts a long answer, and says where the rest is", () => {
	const child = { session: "s1" as SessionId, name: "Add it up" };
	const text = reportText(child, "finished", "x".repeat(50_000));
	assert.ok(text.length < 21_000);
	assert.match(text, /The whole answer: .*answer with session s1/);
	assert.equal(excerpt(" a\n\n b "), "a b");
	assert.equal(excerpt("y".repeat(400)).length, 301);
});
