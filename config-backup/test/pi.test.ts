// A real Pi filled from the file, read back, and started again.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import type { Snapshot } from "../places.ts";
import { restore } from "../restore.ts";
import { projectsBelow, takeSnapshot } from "../snapshot.ts";
import { BackupStore } from "../store.ts";

const PLUGIN = await copyPlugins(["config-backup"]);
const FILE = "etienne.config-backup.workspaces.json";

const asServer = <T>(t: TestServer, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => t.host.root(fn, context);

/** A repository with one commit, to clone from. */
async function repository(): Promise<string> {
	const folder = await mkdtemp(join(tmpdir(), "config-backup-origin-"));
	await writeFile(join(folder, "README.md"), "Hello");
	const git = (...args: string[]) =>
		execFileSync("git", ["-C", folder, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
	git("init", "--quiet");
	git("add", ".");
	git("commit", "--quiet", "--message", "first");
	return folder;
}

/** Waits for `ready`, at most twenty seconds. */
async function until(ready: () => Promise<boolean>, what: string): Promise<void> {
	for (const end = Date.now() + 20_000; Date.now() < end; ) {
		if (await ready()) return;
		await new Promise((done) => setTimeout(done, 50));
	}
	assert.fail(`never: ${what}`);
}

/** What `pi-roam config check` finds wrong with the workspaces file. */
const problemsOf = (t: TestServer) =>
	asServer(t, async (ctx) => {
		const runtime = (await t.host.registry(ServerRuntime, context)).value!;
		return JSON.stringify(await runtime.config.check(ctx));
	});

it("fills a new Pi, reads the same back, and makes nothing again that was removed", async () => {
	const origin = await repository();
	const dataDir = await mkdtemp(join(tmpdir(), "config-backup-pi-"));
	const file: Snapshot = {
		settings: {
			agentsFiles: { serverGlobal: true, machineGlobal: false, workingFolder: true },
			codingTools: { disabled: ["bash"], maxLines: 1000, maxBytes: 51200 },
			promptTemplates: { user: true, project: false },
			skills: { user: false, project: true },
			subagents: { enabled: true, manage: false },
		},
		mcpServers: { everywhere: { url: "http://127.0.0.1:9/mcp" } },
		workspaces: {
			Home: {
				folder: "~/Workspace",
				mcpServers: {
					notes: { command: "/bin/sh", args: ["-c", "exit 1"], cwd: "~/Workspace", alias: "my_notes" },
				},
				projects: {
					Garden: { folder: "~/Workspace/garden", repository: origin },
					Shed: { folder: "~/Workspace/shed", repository: "/nowhere/shed.git" },
				},
			},
			Shop: { folder: "~/Workspace" },
		},
	};
	await writeFile(join(dataDir, FILE), JSON.stringify(file));
	const t = await testServer({ plugins: [PLUGIN], dataDir }, context);
	try {
		const { home } = (await t.host.registry(ServerRuntime, context)).value!;
		assert.doesNotMatch(await problemsOf(t), /not-applied/);
		const pi = await asServer(t, async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
		const names = () => asServer(t, async (ctx) => [...(await projectsBelow(pi, ctx)).keys()].sort());
		assert.deepEqual(await names(), ["Home", "Shop"]);
		await until(
			() =>
				readFile(join(home, "Workspace/garden/README.md"), "utf8").then(
					() => true,
					() => false,
				),
			"the project's repository cloned",
		);
		// The one that couldn't be cloned keeps its repository.
		assert.deepEqual(await asServer(t, (ctx) => takeSnapshot(home, file, ctx)), file);

		// Made once each: again, nothing more.
		const kept = await asServer(t, async (ctx) => (await ctx.get(BackupStore, {})).kept.value.made);
		const made = { has: (key: string) => kept.includes(key), add: async (key: string) => assert.fail(key) };
		assert.deepEqual(await asServer(t, (ctx) => restore(home, file, made, ctx)), []);
		assert.deepEqual(await asServer(t, (ctx) => takeSnapshot(home, file, ctx)), file);

		// Known by name even when nothing is remembered: a Pi that has them already gets no second one.
		const none = { has: () => false, add: async () => {} };
		assert.deepEqual(await asServer(t, (ctx) => restore(home, file, none, ctx)), []);
		assert.deepEqual(await names(), ["Home", "Shop"]);

		// Removed here, it stays removed though the file still has it.
		const gone = { workspaces: { Gone: { folder: "~/gone", projects: { Inner: { folder: "~/gone/inner" } } } } };
		const all = { has: (key: string) => key === "/workspaces/Gone", add: async () => {} };
		assert.deepEqual(await asServer(t, (ctx) => restore(home, gone, all, ctx)), []);
		assert.deepEqual(await names(), ["Home", "Shop"]);
		assert.deepEqual(t.errors, []);
	} finally {
		await t.close(context);
	}
});

it("says which entry it can't make, and makes the others", async () => {
	const dataDir = await mkdtemp(join(tmpdir(), "config-backup-pi-"));
	await mkdir(dataDir, { recursive: true });
	await writeFile(
		join(dataDir, FILE),
		JSON.stringify({ workspaces: { Bad: { folder: "/dev/null/no" }, Good: { folder: "~/good" } } }),
	);
	const t = await testServer({ plugins: [PLUGIN], dataDir }, context);
	try {
		assert.match(await problemsOf(t), /\/workspaces\/Bad/);
		const names = await asServer(t, async (ctx) => {
			const pi = await (await ctx.get(Things, {})).pi({}, ctx);
			return [...(await projectsBelow(pi, ctx)).keys()];
		});
		assert.deepEqual(names, ["Good"]);
	} finally {
		await t.close(context);
	}
});
