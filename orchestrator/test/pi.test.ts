// Parents and children on a real Pi: each session's agent in a worker of its own, answering from a script.

import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { callAnswer, within } from "@earendil-works/pi-roam/v1/testing";
import { ChildrenKind, Family } from "../contract.ts";
import { type Row, Store } from "../store.ts";
import { Pi, starting } from "./children.ts";

let pi: Pi | undefined;
afterEach(async () => {
	await pi?.close();
	pi = undefined;
});

it("starts a child in its project and gets its answer, once", async () => {
	pi = await Pi.start(["The total is 42."]);
	const parent = await pi.session("Basket", [starting("Add it up"), "Handed over.", "Thanks."]);
	await pi.say(parent, "Hand it over");
	const [report] = await pi.said(parent, "The total is 42.");
	assert.match(report!.text, /Your child session \\"Add it up\\" \(.*\) finished/);
	await pi.said(parent, "Thanks.");
	const [child] = await pi.children(parent, (rows) => rows[0]?.last?.ending === "finished");
	const info = await pi.asOwner(async (ctx) => (await ctx.get(Workspace, { workspace: child!.session })).info.value);
	assert.equal(info.name, "Add it up");
	assert.equal(info.parent, pi.project);

	// Neither a restart nor a crash between telling it and noting so tells it twice.
	await pi.restart();
	await pi.root(async (ctx) => {
		const store = await ctx.get(Store, {});
		const [[call, row]] = Object.entries(store.rows.value) as [[string, Row]];
		await store.told({ call, last: row.last!, owed: true, answeredAt: 0 }, ctx);
		await until(store.rows, (rows) => rows[call]!.answeredAt > 0, within("seen to again", ctx));
	});
	assert.equal((await pi.said(parent, "The total is 42.")).length, 1);
	assert.deepEqual(pi.server.errors, []);
});

it("hears of a question, then of the result whoever answered, and not of a person's own talk with the child", async () => {
	pi = await Pi.start(["Question: net or gross?", "Net, so 42.", "You are welcome.", "Done twice."]);
	const again = callAnswer("codemode", {
		code: 'const { children } = await tools.etiennecrb__orchestrator__children__list({}); await tools.pi__agent_to_agent__messages__send({ session: children[0].session, message: "Do it again" }); return children;',
	});
	const parent = await pi.session("Basket", [
		starting("Add it up"),
		"Handed over.",
		"I don't know.",
		"Good.",
		again,
		"Asked again.",
		"Good again.",
	]);
	await pi.say(parent, "Hand it over");
	const [question] = await pi.said(parent, "net or gross");
	assert.match(question!.text, /has a question and waits/);
	await pi.said(parent, "I don't know.");
	const [child] = await pi.children(parent, (rows) => rows[0]?.last?.ending === "question");
	const { session } = child!;

	await pi.say(session, "Net");
	await pi.said(parent, "Net, so 42.");
	await pi.said(parent, "Good.");
	await pi.say(session, "Thanks");
	await pi.children(parent, (rows) => rows[0]?.last?.text === "You are welcome.");

	// The parent's own message to it gets its answer, as Pi's tool sends it.
	await pi.say(parent, "Once more");
	await pi.said(parent, "Done twice.");
	await pi.said(parent, "Good again.");
	const told = (await pi.entries(parent)).filter(
		({ kind, text }) => kind === "pi.harness.input" && /child session/.test(text),
	);
	assert.equal(told.length, 3, "the question, the result, the one asked again: not the person's talk");
	assert.deepEqual(pi.server.errors, []);
});

it("starts no more than may work at once, nor any from a child, nor where it is switched off", async () => {
	pi = await Pi.start([starting("Grandchild"), "Done."]);
	const parent = await pi.session("Basket", [
		starting("One", "Two"),
		"Handed over.",
		"Noted.",
		starting("Three"),
		"No.",
	]);
	const thing = await pi.settings(parent);
	const edit = <T>(fn: (edit: ReturnType<typeof edits>, ctx: never) => Promise<T>) =>
		pi!.asOwner(async (ctx) =>
			fn(
				edits(await ctx.get(ChildrenKind.contract, { workspace: pi!.project, thing: thing as never })),
				ctx as never,
			),
		);
	const edits = (ref: unknown) =>
		withTicks(ref as never, "edit" as never) as never as {
			setAtOnce(args: { atOnce: number }, ctx: never): Promise<null>;
			switchTool(args: { tool: "start"; on: boolean }, ctx: never): Promise<string[]>;
		};
	await edit((ref, ctx) => ref.setAtOnce({ atOnce: 1 }, ctx));
	await pi.say(parent, "Hand it over");
	const [refused] = await pi.said(parent, "as many as allowed here");
	assert.match(refused!.text, /1 child sessions are working already/);
	const [child] = await pi.children(parent, (rows) => rows[0]?.last !== undefined);
	assert.equal(child!.name, "One");
	await pi.said(child!.session, "a child session starts no child sessions");
	await pi.said(parent, "Noted.");

	await edit((ref, ctx) => ref.switchTool({ tool: "start", on: false }, ctx));
	await pi.say(parent, "Another");
	await pi.said(parent, "No.");
	assert.equal((await pi.children(parent, () => true)).length, 1);
	assert.deepEqual(pi.server.errors, []);
});

it("keeps a Private session's child Private, for the same people, and says when one is archived", async () => {
	pi = await Pi.start(["Question: which one?"]);
	const parent = await pi.session("Salaries", [starting("Add them up"), "Handed over.", "Asked.", "Noted."], false);
	await pi.say(parent, "Hand it over");
	await pi.said(parent, "Asked.");
	const [child] = await pi.children(parent, (rows) => rows[0]?.last?.ending === "question");
	const place = await pi.asOwner(async (ctx) => {
		const held = await ctx.get(Workspace, { workspace: child!.session });
		const family = await ctx.get(Family, { session: child!.session });
		return { info: held.info.value, share: withTicks(held, "share") !== undefined, parent: family.parent.value };
	});
	assert.ok(place.info.present && place.info.private);
	assert.ok(place.share, "the parent's maker is its Admin too");
	assert.equal(place.parent, parent);

	await pi.asOwner(async (ctx) => {
		const project = withTicks(await ctx.get(Workspace, { workspace: pi!.project }), "move")!;
		await project.archiveWorkspace({ workspace: child!.session, archived: true }, ctx);
	});
	await pi.said(parent, "was archived or deleted before it finished");
	await pi.said(parent, "Noted.");
	assert.deepEqual(await pi.children(parent, (rows) => rows.length === 0), []);
	assert.deepEqual(pi.server.errors, []);
});
