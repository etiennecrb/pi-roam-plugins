// The agents' side in a real Pi: each session's worker reaches the box of its own folder, which sleeps though the
// session stays open.

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { until, Workspace } from "@earendil-works/pi-roam/v1";
import { callAnswer, callsAnswer, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { type Session, SpritesPi } from "./pi.ts";
import { eventually } from "./stand-in.ts";
import { scripted, send } from "./talk.ts";

let pi: SpritesPi;
before(
	async () => {
		pi = await SpritesPi.start({ plugins: [TEST_MODEL_PROVIDER] });
	},
	{ timeout: 120_000 },
);
after(() => pi?.close());

it("runs each session's agent in its own box, and lets it sleep with the session's page open", async () => {
	const command = "echo box=$BOX at=$PWD; ls";
	const sessions = [
		await scripted(pi, "One", [callAnswer("bash", { command }), "all done"]),
		await scripted(pi, "Two", [callAnswer("bash", { command }), "all done"]),
	];
	await pi.asAda(async (ctx) => {
		for (const session of sessions) {
			const said = await send(session, "Where are you?", ctx);
			assert.ok(said.includes(`box=${session.box.name} at=${session.folder}`), said.slice(0, 3000));
		}
		await eventually("both sleep", () => sessions.every(({ box }) => box.asleep));
		const woken = sessions.map(({ box }) => box.woken);
		await delay(3000);
		assert.deepEqual(
			sessions.map(({ box }) => box.woken),
			woken,
		);
	});
	assert.deepEqual(pi.server.errors, []);
});

it("keeps a sandbox for a duplicated session, until that one is deleted too", async () => {
	const first = await scripted(pi, "Original", ["all done"]);
	const answers = [callAnswer("bash", { command: "echo shared=$BOX" }), "all done"];
	const location = { kind: "folder", location: { machine: pi.machine, folder: first.folder } };
	const second = await scripted(pi, "Duplicate", answers, { location });
	await eventually("the first has its own", () => pi.spriteOf(first.session) !== undefined);
	const { name } = first.box;
	await pi.asAda(async (ctx) => {
		const said = await send(second, "Look", ctx);
		assert.ok(said.includes(`shared=${name}`), said.slice(0, 3000));
	});
	assert.equal(pi.spriteOf(second.session), undefined, "it needs none of its own");
	await pi.store.removeWorkspace({ workspace: first.session }, pi.context);
	await delay(1000);
	assert.ok(pi.spriteOf(first.session) !== undefined);
	await pi.store.removeWorkspace({ workspace: second.session }, pi.context);
	await eventually("it is deleted", () => pi.spriteOf(first.session) === undefined);
	assert.deepEqual(pi.server.errors, []);
});

it("has an agent set its project up, once a person gave it Admin there", async () => {
	const [shop, other] = [await pi.project("Shop"), await pi.project("Other")];
	const tool = (name: string) => `tools.etiennecrb__sprites__machine__${name}`;
	const machine = JSON.stringify(pi.machine);
	const code = `
		const attempt = async (call) => { try { return await call(); } catch (error) { return "refused: " + error.message; } };
		const wrote = await attempt(() => ${tool("write_setup")}({ machine: ${machine}, script: "echo ready-made > file; echo hello" }));
		const elsewhere = await attempt(() => ${tool("write_setup")}({ machine: ${machine}, project: "${other}", script: "true" }));
		const peeked = await attempt(() => ${tool("read_setup")}({ machine: ${machine}, project: "${other}" }));
		const read = await attempt(() => ${tool("read_setup")}({ machine: ${machine}, wait: true }));
		return { wrote, elsewhere, peeked, read };`;
	const answers = [callAnswer("codemode", { code }), "all done"];
	const said = async (session: Session) => {
		const text = await pi.asAda((ctx) => send(session, "Set this project up", ctx));
		return text.replaceAll("\\", "");
	};

	const without = await said(await scripted(pi, "Without", answers, {}, shop));
	assert.match(without, /"?wrote"?:\s*"refused: [^"]*ask_elevation/, without.slice(0, 4000));
	assert.match(without, /"?status"?:\s*"none"/, "it may read its own project's");

	const session = await scripted(pi, "With", answers, {}, shop);
	await pi.asAda(async (ctx) => {
		const place = await ctx.get(Workspace, { workspace: shop });
		const party = { kind: "agent", session: session.session } as const;
		await until(place.state, () => place.setRole !== undefined, within("Share", ctx));
		await place.setRole!({ party, role: "admin" }, ctx);
	});
	const given = await said(session);
	assert.match(given, /"?status"?:\s*"ready"/, given.slice(0, 4000));
	assert.match(given, /"?log"?:\s*"hello"/);
	assert.match(given, /"?elsewhere"?:\s*"refused: /);
	assert.match(given, /"?peeked"?:\s*"refused: /);

	const next = await scripted(
		pi,
		"Next",
		[callAnswer("bash", { command: "echo has=$(cat file)" }), "all done"],
		{},
		shop,
	);
	assert.ok((await said(next)).includes("has=ready-made"));
	assert.deepEqual(pi.server.errors, []);
});

it("reads, writes and edits files there", async () => {
	const session = await scripted(pi, "Three", [
		callsAnswer([{ tool: "write", args: { path: "note.txt", content: "one two" } }]),
		callAnswer("edit", { path: "note.txt", edits: [{ oldText: "two", newText: "three" }] }),
		callAnswer("bash", { command: "cat note.txt; sleep 2; echo; echo slow=$BOX" }),
		"all done",
	]);
	await pi.asAda(async (ctx) => {
		const said = await send(session, "Write it", ctx);
		assert.ok(said.includes("one three"), said.slice(0, 4000));
		assert.ok(said.includes(`slow=${session.box.name}`));
	});
	assert.deepEqual(pi.server.errors, []);
});
