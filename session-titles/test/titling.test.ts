// Titling with an agent on a faux model: a real session on a test server, its worker in this process.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, WorkerBusy } from "@earendil-works/pi-roam/v1/worker";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { TRIES } from "../titling.ts";

const PLUGIN = await copyPlugins(["session-titles"]);
const FIRST = "hey, the login page sends me in circles, can you look?";

let t: TestServer;
let h: TestHarness;
/** The requests the model got. */
let asked: number;

beforeEach(async () => {
	asked = 0;
	t = await testServer({ plugins: [PLUGIN, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [PLUGIN] }, context);
	// As Pi names a session at its first message.
	await rename(FIRST);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

const says = (text: string) => () => {
	asked++;
	return fauxAssistantMessage([fauxText(text)]);
};

async function rename(name: string): Promise<void> {
	const principal = await owner(t, context);
	await t.host.root(
		async (ctx) => withTicks(await ctx.get(Workspace, { workspace: h.workspace }), "rename")!.setName({ name }, ctx),
		context,
		{ principal },
	);
}

async function name(): Promise<string> {
	const principal = await owner(t, context);
	return t.host.root(async (ctx) => (await ctx.get(Workspace, { workspace: h.workspace })).info.value.name, context, {
		principal,
	});
}

/** Asks `text`, then waits until the titling after its run is over. */
async function ask(text: string): Promise<void> {
	assert.equal((await h.ask(text, context)).status, "done");
	// The hook starts a microtask after the run's end, which the busy count shows from then on.
	await new Promise((done) => setTimeout(done, 50));
	await until(await h.host.registry(WorkerBusy, context), (busy) => busy === 0, context);
}

it("titles a session called by its first message, once", async () => {
	h.respond([says("I'll look."), says("Fix login redirect loop"), says("Done.")]);
	await ask(FIRST);
	assert.equal(await name(), "Fix login redirect loop");
	await ask("thanks");
	assert.equal(asked, 3);
	assert.deepEqual(h.errors, []);
});

it("keeps a name someone chose, and asks nothing", async () => {
	await rename("Login");
	h.respond([says("I'll look."), says("Fix login redirect loop")]);
	await ask(FIRST);
	assert.equal(await name(), "Login");
	assert.equal(asked, 1);
});

it("keeps a name chosen while the title is asked for", async () => {
	h.respond([
		says("I'll look."),
		async () => {
			await rename("Login");
			return says("Fix login redirect loop")();
		},
	]);
	await ask(FIRST);
	assert.equal(asked, 2);
	assert.equal(await name(), "Login");
});

it("waits for a topic, a few answers at most", async () => {
	h.respond(Array.from({ length: TRIES }, () => [says("Hello."), says("NONE")]).flat());
	for (let run = 0; run < TRIES; run++) await ask(FIRST);
	assert.equal(asked, 2 * TRIES);
	h.respond([says("Hello."), says("Too late")]);
	await ask(FIRST);
	assert.equal(asked, 2 * TRIES + 1);
	assert.equal(await name(), FIRST);
});

it("tries again after a failed request", async () => {
	h.respond([
		says("I'll look."),
		() => fauxAssistantMessage([], { stopReason: "error", errorMessage: "overloaded" }),
		says("Found it."),
		says("Fix login redirect loop"),
	]);
	await ask(FIRST);
	assert.equal(await name(), FIRST);
	await ask("and?");
	assert.equal(await name(), "Fix login redirect loop");
	assert.deepEqual(h.errors, []);
});
