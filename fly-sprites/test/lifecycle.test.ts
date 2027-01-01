// A sandbox's life at Fly: made with its session, as its project's setup script says, and deleted with it; and what its
// token may do.

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, it } from "node:test";
import { until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { within } from "@earendil-works/pi-roam/v1/testing";
import type { SpritesSetup } from "../contract.ts";
import { ROOT } from "./fly.ts";
import { type Session, SpritesPi } from "./pi.ts";
import { eventually } from "./stand-in.ts";

let pi: SpritesPi;
before(
	async () => {
		// Long enough for a shell's start on a slow computer: one that hasn't shown its prompt yet is one nobody works in.
		pi = await SpritesPi.start({ idle: 5 });
	},
	{ timeout: 120_000 },
);
after(() => pi?.close());
beforeEach(() => {
	pi.fly.calls.length = 0;
});

const run = async (session: Session, line: string, answer: RegExp | string) => {
	const { view } = await pi.terminal(session);
	await view.run(line, answer);
	view.close();
};
const made = (session: Session) => eventually("its Sprite is there", () => pi.spriteOf(session.session) !== undefined);

it("makes a session without waiting for its Sprite, which its first use waits for", async () => {
	const held = Promise.withResolvers<void>();
	pi.fly.gate = held.promise;
	const session = await pi.session("Early");
	assert.equal(pi.spriteOf(session.session), undefined);
	const using = run(session, "echo in:$PWD", `in:${session.folder}`);
	held.resolve();
	await using;
	// Once, though two asked for it.
	assert.equal(pi.fly.calls.filter((call) => call === "POST /v1/sprites").length, 1);
});

/** The builds' Sprites there are. */
const builds = () => [...pi.fly.sprites.keys()].filter((name) => name.includes("-setup-"));

it("runs a project's setup script once, and starts its sessions with what it made", async () => {
	const shop = await pi.project("Shop");
	const ran = await pi.prepare(shop, "echo base > file\nmkdir bin\npwd > bin/where\necho 'printed: all good'\n");
	assert.equal(ran.run.status, "ready", ran.log);
	assert.equal(ran.log, "printed: all good");
	const [one, two] = [await pi.session("One", {}, shop), await pi.session("Two", {}, shop)];
	for (const session of [one, two]) {
		// What wrote its path down finds its files still.
		const [both, answer] = ['$(cat file):$(cat "$(cat bin/where)/file"):$PWD', `got:base:base:${session.folder}`];
		await run(session, `echo got:${both}`, answer);
	}
	await run(one, "echo mine > file; echo wrote:$?", "wrote:0");
	await run(two, "echo kept:$(cat file)", "kept:base");
	// The same script again has nothing to do.
	const calls = pi.fly.calls.length;
	await pi.prepare(shop, ran.script);
	assert.equal(pi.fly.calls.length, calls);
	assert.equal(builds().length, 1);
	assert.deepEqual(pi.server.errors, []);
});

it("says why a script failed, and starts sessions with the last one that worked", async () => {
	const shop = await pi.project("Broken");
	await pi.prepare(shop, "echo first > file");
	const failed = await pi.prepare(shop, "echo second > file\nfalse | true\necho never");
	assert.equal(failed.run.status, "failed");
	assert.match(failed.log, /It ended with exit code 1/);
	assert.ok(!failed.log.includes("never"), "it stops at the first command that fails");
	assert.equal(failed.run.older, true);
	await run(await pi.session("Older", {}, shop), "echo got:$(cat file)", "got:first");
	const mended = await pi.prepare(shop, "echo third > file");
	assert.deepEqual([mended.run.status, mended.run.older], ["ready", false]);
	await run(await pi.session("Newer", {}, shop), "echo got:$(cat file)", "got:third");
	assert.deepEqual(pi.server.errors, []);
});

it("has a new session wait for a script that was just changed, and no other", async () => {
	const shop = await pi.project("Hurried");
	await pi.settings((edit, ctx) => edit.writeSetup({ place: shop, script: "sleep 2; echo new > file" }, ctx));
	const session = await pi.session("At once", {}, shop);
	await run(session, "echo got:$(cat file)", "got:new");
	await pi.settings((edit, ctx) => edit.rebuildSetup({ place: shop }, ctx));
	const meanwhile = await pi.session("Meanwhile", {}, shop);
	await run(meanwhile, "echo got:$(cat file)", "got:new");
	const now = await pi.settings((edit, ctx) => edit.readSetup({ place: shop, wait: false }, ctx));
	assert.equal(now.run.status, "building", "it was the same script, so the last disk did");
	await pi.settings((edit, ctx) => edit.readSetup({ place: shop, wait: true }, ctx));
	assert.deepEqual(pi.server.errors, []);
});

it("gives a project without a script that of the nearest place above it", async () => {
	const [shop, blog] = [await pi.project("With"), await pi.project("Without")];
	const starts = async (place: WorkspaceId, what: string) =>
		run(await pi.session("Here", {}, place), "echo with:$(cat what 2>/dev/null):", `with:${what}:`);
	await pi.prepare(shop, "echo shop > what");
	await starts(blog, "");
	await pi.prepare(pi.pi, "echo all > what");
	await starts(blog, "all");
	await starts(shop, "shop");
	const seen = await pi.settings((edit, ctx) => edit.readSetup({ place: blog, wait: false }, ctx));
	assert.deepEqual([seen.name, seen.from, seen.script], ["Without", pi.pi, "echo all > what"]);
	await pi.prepare(shop, "");
	await starts(shop, "all");
	await pi.prepare(pi.pi, "");
	await starts(shop, "");
	assert.deepEqual(pi.server.errors, []);
});

it("leaves no build's Sprite behind: not an older one's, a failed one's nor a deleted project's", async () => {
	const before = builds();
	const shop = await pi.project("Closed");
	for (const script of ["echo 1", "echo 2", "false"]) await pi.prepare(shop, script);
	await eventually("one is left", () => builds().length === before.length + 1);
	await pi.store.removeWorkspace({ workspace: shop }, pi.context);
	await pi.store.removeWorkspace({ workspace: (await pi.session("Any")).session }, pi.context);
	await eventually("none is", () => builds().length === before.length);
	assert.deepEqual(pi.server.errors, []);
});

it("deletes a session's Sprite with the session", async () => {
	const one = await pi.session("Gone");
	await made(one);
	await pi.store.removeWorkspace({ workspace: one.session }, pi.context);
	await eventually("it is deleted", () => pi.spriteOf(one.session) === undefined);
	await pi.settings(async (edit, ctx) => {
		const gone = (setup: SpritesSetup | undefined) =>
			setup !== undefined && !setup.sprites.some(({ box }) => box === one.session);
		await until(edit.setup, gone, within("forgotten", ctx));
	});
	assert.deepEqual(pi.server.errors, []);
});

it("keeps only a token for its own Sprites, and never where it can be read", async () => {
	const session = await pi.session("Narrow");
	await made(session);
	const kept = [...pi.fly.tokens].filter(([token]) => token !== ROOT);
	assert.ok(kept.length > 0);
	for (const [token, { prefix, actions }] of kept) {
		assert.equal(prefix, "pi-sandbox-");
		assert.deepEqual(actions?.toSorted(), ["checkpoint", "create", "destroy", "exec", "fork", "read"]);
		for (const file of await readdir(pi.server.dataDir, { recursive: true, withFileTypes: true })) {
			if (!file.isFile()) continue;
			const text = await readFile(join(file.parentPath, file.name));
			assert.ok(!text.includes(token) && !text.includes(ROOT), file.name);
		}
	}
});

it("refuses a token Fly doesn't know, without repeating it", async () => {
	const { said } = await pi.typeToken("fm2_wrong");
	assert.match(said, /Fly doesn't know this token/);
	assert.ok(!said.includes("fm2_wrong"));
});

it("asks again when Fly is busy for a moment, and works on with a new token", async () => {
	const session = await pi.session("Busy");
	await run(session, "echo ok:$?", "ok:0");
	await eventually("it sleeps", () => session.box.asleep);
	pi.fly.busy = 2;
	const { view } = await pi.terminal(session);
	await view.run("echo back:$?", "back:0");

	const { attempt } = await pi.typeToken(ROOT);
	await pi.settings((edit, ctx) => edit.renew({ attempt }, ctx));
	const [old] = [...pi.fly.tokens.keys()].filter((token) => token !== ROOT);
	pi.fly.tokens.delete(old!);
	await eventually("it sleeps", () => session.box.asleep);
	await view.run("echo renewed:$?", "renewed:0");
	assert.deepEqual(pi.server.errors, []);
});

it("says what is wrong when its access ended, or its sandbox was deleted at Fly", async () => {
	const [ended, deleted] = [await pi.session("Ended"), await pi.session("Deleted")];
	await Promise.all([made(ended), made(deleted)]);
	pi.fly.forget([...pi.fly.sprites.keys()].find((name) => name.endsWith(deleted.session))!);
	await assert.rejects(pi.terminal(deleted), /Fly refused \(404\): sprite not found/);

	pi.fly.expires = new Date(Date.now() + 1500).toISOString();
	const { attempt } = await pi.typeToken(ROOT);
	await pi.settings((edit, ctx) => edit.renew({ attempt }, ctx));
	await run(ended, "umask; echo $SHELL:$?", /00?22\s+\/bin\/bash:0/);
	const end = Date.parse(pi.fly.expires);
	await eventually("its access ended", () => ended.box.asleep && Date.now() > end);
	await assert.rejects(pi.terminal(ended), /give it a new token in its Settings/);

	pi.fly.expires = null;
	const again = await pi.typeToken(ROOT);
	await pi.settings((edit, ctx) => edit.renew({ attempt: again.attempt }, ctx));
	await run(ended, "echo back:$?", "back:0");
});

it("runs a script again that Pi's stop cut short, and finds again what was being made", async () => {
	const shop = await pi.project("Interrupted");
	await pi.settings((edit, ctx) => edit.writeSetup({ place: shop, script: "sleep 1; echo base > file" }, ctx));
	await eventually("it runs", () => pi.fly.calls.some((call) => call.endsWith("/exec")));
	await pi.restart();
	const ran = await pi.settings((edit, ctx) => edit.readSetup({ place: shop, wait: true }, ctx));
	assert.equal(ran.run.status, "ready", ran.log);

	const held = Promise.withResolvers<void>();
	pi.fly.gate = held.promise;
	pi.fly.calls.length = 0;
	const session = await pi.session("Cut short", {}, shop);
	await eventually("its copy is asked for", () => pi.fly.calls.some((call) => call.endsWith("/fork")));
	await pi.restart();
	held.resolve();
	pi.fly.gate = Promise.resolve();
	await run(session, "echo in:$PWD:$(cat file)", `in:${session.folder}:base`);
	assert.equal([...pi.fly.sprites.keys()].filter((name) => name.endsWith(session.session)).length, 1);
});
