// The connection alone, to a real pi-env daemon in a stand-in Sprite.

import assert from "node:assert/strict";
import { after, before, it, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Connection, RemoteExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { keptTerminals } from "@earendil-works/pi-roam/v1/server/environments";
import { parking } from "../parking.ts";
import { checkpoint, makeSprite, openSprite, PREFIX } from "../sprites.ts";
import { Fly, ROOT } from "./fly.ts";
import { eventually, SLOW } from "./stand-in.ts";

const Parking = parking(Connection);
const IDLE = 300;
const SCRATCH = "/home/sprite/.local/share/pi/scratch";
let fly: Fly;
let count = 0;
before(async () => {
	fly = await Fly.start();
	process.env.SPRITES_API_URL = fly.url;
});
after(() => fly.close());

async function box(t: TestContext, { programIdleMs = 60_000 } = {}) {
	const own = `${process.pid}-${count++}`;
	const name = `${PREFIX}${own}`;
	await makeSprite(name, undefined, ROOT);
	const standIn = fly.sprites.get(name)!;
	const folder = `${SCRATCH}/${own}`;
	const sprite = { name, folder: { scratch: SCRATCH, own, from: "" }, token: ROOT };
	const connection = new Parking({
		transport: (token, events, signal) => openSprite(sprite, token, events, signal),
		idleMs: IDLE,
		programIdleMs,
	});
	t.after(() => connection.close());
	const env = new RemoteExecutionEnv({ connection, id: name, cwd: folder });
	const run = async (command: string) => {
		const output: string[] = [];
		const ran = await env.exec(command, { onOutput: (text) => void output.push(text) }, context);
		assert.ok(ran.ok, JSON.stringify(ran));
		return output.join("").trim();
	};
	return { folder, standIn, connection, env, run, terminals: keptTerminals(connection) };
}

const SIZE = { cols: 80, rows: 24 };
const keep = { scope: "test" };

it("lets its machine sleep once nobody works, and wakes it for the next command", async (t) => {
	const { run, standIn } = await box(t);
	assert.equal(await run("echo $BOX"), standIn.name);
	await eventually("it sleeps", () => standIn.asleep);
	assert.equal(await run("echo again"), "again");
	assert.equal(standIn.woken, 2);
});

it("stays for a command that takes longer than the idle time", async (t) => {
	const { run, standIn } = await box(t);
	assert.equal(await run(`sleep ${(IDLE * 4) / 1000}; echo done`), "done");
	assert.equal(standIn.woken, 1);
});

it("stays while a file is being read", async (t) => {
	const { env, folder, standIn } = await box(t);
	await env.writeFile("a.txt", "first\nsecond\n", context);
	const opened = await env.openBinaryReader(`${folder}/a.txt`, undefined, context);
	assert.ok(opened.ok);
	await delay(IDLE * 4);
	assert.equal(standIn.asleep, false);
	await opened.value.close(context);
	await eventually("it sleeps", () => standIn.asleep);
});

it("keeps an open terminal through a sleep, and a key wakes it where it was", async (t) => {
	const { folder, standIn, terminals } = await box(t);
	let screen = "";
	const terminal = await terminals.open({
		...SIZE,
		cwd: folder,
		keep,
		onData: (bytes) => {
			screen += Buffer.from(bytes);
		},
	});
	let ended = false;
	void terminal.exited
		.catch(() => {})
		.then(() => {
			ended = true;
		});
	terminal.write("here=$((40 + 2)); echo is:$BOX\r");
	await eventually("it answers", () => screen.includes(`is:${standIn.name}`));
	await eventually("it sleeps", () => standIn.asleep);

	// Looked at and resized, as a page does: it sleeps on.
	terminal.resize(100, 30);
	assert.deepEqual(await terminal.foreground(), { kind: "program" });
	await delay(IDLE);
	assert.equal(standIn.asleep, true);
	assert.equal(standIn.woken, 1);

	screen = "";
	terminal.write("echo still:$here; stty size\r");
	await eventually("it answers again", () => /still:42\s+30 100/.test(screen));
	assert.equal(standIn.woken, 2);
	assert.equal(ended, false);
	terminal.write("exit 3\r");
	assert.equal(await terminal.exited, 3);
});

it("gives a terminal that runs a program longer", async (t) => {
	const { folder, standIn, terminals } = await box(t, { programIdleMs: IDLE * 6 });
	const terminal = await terminals.open({ ...SIZE, cwd: folder, keep, onData: () => {} });
	terminal.write("sleep 600\r");
	await delay(IDLE * 4);
	assert.equal(standIn.asleep, false);
	await eventually("it sleeps in the end", () => standIn.asleep);
	terminal.write("\u0003");
	await eventually("the shell is back", async () => (await terminal.foreground()).kind === "program");
});

it("keeps watching through a sleep, without waking for it, and says what it may have missed", async (t) => {
	const { env, folder, run, standIn } = await box(t);
	const seen: string[] = [];
	const watching = await env.watch([{ path: folder }], (change) => void seen.push(change.kind), context);
	assert.ok(watching.ok);
	await run("echo 1 > seen.txt");
	await eventually("the change is told", () => seen.includes("paths"));
	await eventually("it sleeps", () => standIn.asleep);
	// Longer than pi-env's watcher waits before it connects again by itself.
	await delay(2500);
	assert.equal(standIn.woken, 1);
	seen.length = 0;
	await run("true");
	await eventually("it says so", () => seen.includes("overflow"));
	await run("echo 2 > seen.txt");
	await eventually("it watches again", () => seen.includes("paths"));
	await watching.value.stop(context);
	assert.equal(standIn.woken, 2);
});

it("stops watching while asleep without waking", async (t) => {
	const { env, folder, standIn } = await box(t);
	const watching = await env.watch([{ path: folder }], () => {}, context);
	assert.ok(watching.ok);
	await eventually("it sleeps", () => standIn.asleep);
	await watching.value.stop(context);
	assert.equal(standIn.woken, 1);
});

it("tells a terminal's owner when its connection is really lost", async (t) => {
	const { folder, standIn, terminals } = await box(t);
	const terminal = await terminals.open({ ...SIZE, cwd: folder, keep, onData: () => {} });
	const daemon = standIn.pids().find((pid) => pid !== terminal.pid);
	assert.ok(daemon !== undefined);
	process.kill(Math.min(...standIn.pids()), "SIGKILL");
	await assert.rejects(terminal.exited);
});

it("sets a new Sprite's folder up once, however many connect to it first", async (t) => {
	const first = await box(t);
	await first.run("echo base > file");
	const name = first.standIn.name;
	await checkpoint(name, "template", "test", ROOT);
	const from = first.folder.slice(SCRATCH.length + 1);
	// Each waits a moment between looking and making, where another would come in between.
	fly.programs = { mv: SLOW("mv"), mkdir: SLOW("mkdir") };
	t.after(() => {
		fly.programs = {};
	});
	for (const template of [undefined, { name, checkpoint: "template" }]) {
		const copy = `${PREFIX}${process.pid}-${template === undefined ? "empty" : "copy"}`;
		await makeSprite(copy, template, ROOT);
		const folder = { scratch: SCRATCH, own: "own", from: template === undefined ? "" : from };
		const envs = Array.from({ length: 4 }, () => {
			const connection = new Parking({
				transport: (token, events, signal) =>
					openSprite({ name: copy, folder, token: ROOT }, token, events, signal),
				idleMs: 60_000,
				programIdleMs: 60_000,
			});
			t.after(() => connection.close());
			return new RemoteExecutionEnv({ connection, id: copy, cwd: `${SCRATCH}/own` });
		});
		const listed = await Promise.all(envs.map((env) => env.listDir(SCRATCH, context)));
		const names = template === undefined ? ["own:directory"] : [`${from}:symlink`, "own:directory"];
		for (const list of listed)
			assert.deepEqual(
				list.ok ? list.value.map((entry) => `${entry.name}:${entry.kind}`).toSorted() : list.error.message,
				names.toSorted(),
			);
		assert.equal((await envs[0]!.readTextFile("file", context)).ok, template !== undefined);
	}
});
