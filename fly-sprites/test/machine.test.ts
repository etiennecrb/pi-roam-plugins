// One Fly Sprites machine in a real Pi, and a box per session behind it: Files, Changes and the terminals of each reach its
// own, and a box sleeps while nobody works in it.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { until } from "@earendil-works/pi-roam/v1";
import { Files, FolderListing } from "@earendil-works/pi-roam/v1/files";
import { within } from "@earendil-works/pi-roam/v1/testing";
import { Vcs } from "@earendil-works/pi-roam/v1/vcs";
import { SpritesPi } from "./pi.ts";
import { eventually } from "./stand-in.ts";

let pi: SpritesPi;
before(
	async () => {
		pi = await SpritesPi.start();
	},
	{ timeout: 120_000 },
);
after(() => pi?.close());

const asleep = (...sessions: { box: { asleep: boolean } }[]) =>
	eventually("they sleep", () => sessions.every(({ box }) => box.asleep));

it("gives each new session a box of its own, and a terminal in it", async () => {
	const [one, two] = [await pi.session("One"), await pi.session("Two")];
	const [first, second] = [await pi.terminal(one), await pi.terminal(two)];
	assert.notEqual(one.box, two.box);
	await first.view.run("echo in:$BOX:$PWD", `in:${one.box.name}:${one.folder}`);
	await second.view.run("echo in:$BOX:$PWD", `in:${two.box.name}:${two.folder}`);
	assert.deepEqual(pi.server.errors, []);
});

it("lets both sleep with their terminals open, and a key wakes only its own", async () => {
	const [one, two] = [await pi.session("Three"), await pi.session("Four")];
	const [first, second] = [await pi.terminal(one), await pi.terminal(two)];
	await first.view.run("kept=$((6 * 7)); echo ok:$kept", "ok:42");
	await second.view.run("echo ready:$BOX", `ready:${two.box.name}`);
	await asleep(one, two);
	const woken = [one.box.woken, two.box.woken];
	// Shown again by another page, as on a phone: what it had on its screen, without waking it.
	const phone = await pi.show(one.session, first.terminal);
	await eventually("its screen is there", () => phone.screen.includes("ok:42"));
	await delay(1000);
	assert.deepEqual([one.box.woken, two.box.woken], woken);
	await first.view.run("echo still:$kept", "still:42");
	assert.deepEqual([one.box.woken, two.box.woken], [woken[0]! + 1, woken[1]]);
	assert.equal(two.box.asleep, true);
	assert.deepEqual(pi.server.errors, []);
});

it("shows each session's own files, and the folders above them without waking any", async () => {
	const [one, two] = [await pi.session("Five"), await pi.session("Six")];
	const terminal = await pi.terminal(one);
	await terminal.view.run("mkdir src && echo hello > src/a.txt && echo made:$?", "made:0");
	await pi.asAda(async (ctx) => {
		const listed = async (path: string) => {
			const at = { workspace: one.session, machine: pi.machine, path, folders: false, hidden: false, screen: "t" };
			const folder = await ctx.get(FolderListing, at);
			// Its status stands for a read that goes on while the entries are followed.
			const [entries, status] = await Promise.all([
				until(folder.entries, (list) => list !== undefined, within(path, ctx)),
				until(folder.status, (now) => now !== undefined && now.kind !== "reading", within(path, ctx)),
			]);
			assert.equal(status?.kind, "read", JSON.stringify(status));
			return entries.rows.map(({ name }) => name);
		};
		assert.deepEqual(await listed(one.folder), ["src"]);
		assert.deepEqual(await listed(join(one.folder, "src")), ["a.txt"]);
		assert.deepEqual(await listed(two.folder), []);
		await asleep(one, two);
		const woken = [one.box.woken, two.box.woken];
		const sessions = await listed(join(one.folder, ".."));
		assert.ok(sessions.includes(one.session) && sessions.includes(two.session));
		const files = await ctx.get(Files, { workspace: one.session, machine: pi.machine });
		const home = await until(files.home, (now) => now !== undefined, within("home", ctx));
		assert.equal(home?.kind, "found", JSON.stringify(home));
		await assert.rejects(files.info({ path: "/etc/passwd" }, ctx));
		assert.deepEqual([one.box.woken, two.box.woken], woken);
	});
	assert.deepEqual(pi.server.errors, []);
});

it("shows a session's changes", async () => {
	const one = await pi.session("Seven");
	const { view } = await pi.terminal(one);
	await view.run(
		"git init -q -b main . && git config user.email a@b.c && git config user.name A && echo 1 > a && git add a && git commit -qm one && echo 2 > a; echo git:$?",
		"git:0",
	);
	const stack = await pi.asAda(async (ctx) =>
		(await ctx.get(Vcs, { session: one.session })).stack({ at: { machine: pi.machine, folder: one.folder } }, ctx),
	);
	assert.match(JSON.stringify(stack), /"one"/);
	assert.deepEqual(pi.server.errors, []);
});

it("finds every terminal again after Pi restarted", async () => {
	const [one, two] = [await pi.session("Eight"), await pi.session("Nine")];
	const [first, second] = [await pi.terminal(one), await pi.terminal(two)];
	await first.view.run("mine=one; echo set:$mine", "set:one");
	await second.view.run("mine=two; echo set:$mine", "set:two");
	await pi.restart();
	for (const [{ session, box }, { terminal }, mine] of [
		[one, first, "one"],
		[two, second, "two"],
	] as const) {
		const view = await pi.show(session, terminal);
		await view.run("echo again:$mine:$BOX", `again:${mine}:${box.name}`);
	}
	await asleep(one, two);
	assert.deepEqual(pi.server.errors, []);
});
