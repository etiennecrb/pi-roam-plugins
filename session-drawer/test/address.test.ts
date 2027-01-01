import assert from "node:assert/strict";
import { it } from "node:test";
import { beyond, chatOf, paneAt, stepAt } from "../address.ts";

const CHAT = "/w/pi/lighthouse/lamp";
const TERMINALS = "pi.terminals.pane";

it("finds the chat's address from a view's or its own, and none where the address is another's", () => {
	assert.equal(chatOf(`${CHAT}/-/~side/pi.files.pane/machine/src`, "lamp"), CHAT);
	assert.equal(chatOf(`${CHAT}/-/~thing/plan`, undefined), CHAT);
	assert.equal(chatOf(CHAT, "lamp"), CHAT);
	assert.equal(chatOf(CHAT, "lens"), undefined, "a session another app shows");
});

it("makes a pane's address, and a step after it", () => {
	assert.equal(paneAt(CHAT, TERMINALS), `${CHAT}/-/~side/${TERMINALS}`);
	assert.equal(beyond(paneAt(CHAT, TERMINALS)), `${CHAT}/-/~side/${TERMINALS}/next`);
});

it("goes back to the very terminal a step below shows, else to the pane", () => {
	const pane = paneAt(CHAT, TERMINALS);
	const url = (path: string) => `https://pi.example${path}?app=pi.coding.app`;
	assert.equal(stepAt([url(paneAt(CHAT, "overview")), url(`${pane}/two`), url(`${pane}/one`)], pane), `${pane}/two`);
	assert.equal(stepAt([url(CHAT), null], pane), pane);
	assert.equal(stepAt([], pane), pane);
});
