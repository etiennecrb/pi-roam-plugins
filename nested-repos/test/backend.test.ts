// Real repositories, read by the plugin and Pi's git backend in a real Pi.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context, type FolderPath } from "@earendil-works/pi-roam/v1";
import { type VcsBackend, VcsBackends } from "@earendil-works/pi-roam/v1/server/vcs";
import { type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { commit, git, repository, write } from "./repositories.ts";

const env = new NodeExecutionEnv({ cwd: tmpdir() });
let server: TestServer;
let backend: VcsBackend;

before(async () => {
	server = await testServer({ plugins: [await copyPlugins(["nested-repos"])] }, context);
	const backends = (await server.host.registry(VcsBackends, context)).value;
	assert.deepEqual([...backends.keys()].sort(), ["git", "nested-repos"]);
	backend = backends.get("nested-repos")!.value;
});

after(async () => {
	assert.deepEqual(server.errors, []);
	await server.close(context);
});

const newFolder = async () => (await realpath(await mkdtemp(join(tmpdir(), "nested-repos-")))) as FolderPath;

/** A folder with `web` and, one level further, `services/api`, each on a branch with commits of its own. */
async function project() {
	const root = await newFolder();
	const web = join(root, "web");
	const api = join(root, "services/api");
	await repository(web, "menu", { "index.ts": "one\n", "old.ts": "a\nb\nc\nd\n" });
	await repository(api, "menu-api", { "index.ts": "one\n" });
	return {
		root,
		web,
		api,
		first: await commit(web, "add the menu", 1_700_000_100, { "menu.ts": "menu\n" }),
		second: await commit(api, "serve the menu", 1_700_000_200, { "menu.ts": "serve\n" }),
		third: await commit(web, "close the menu", 1_700_000_300, { "menu.ts": "menu\nclose\n" }),
	};
}

const pathsOf = async (root: FolderPath, from: string, to: string) =>
	(await backend.files(env, root, { from, to }, undefined, context)).files.map(({ path }) => path);

it("takes a folder with repositories below it, two levels down and no further", async () => {
	const { root } = await project();
	assert.equal(await backend.root(env, root, context), root);
	const deep = await newFolder();
	await repository(join(deep, "a/b/c"), "main", { "x.ts": "x\n" });
	assert.equal(await backend.root(env, deep, context), undefined);
	assert.equal(await backend.root(env, join(deep, "a") as FolderPath, context), join(deep, "a"));
});

it("leaves out hidden folders, dependencies, links, and what a repository holds", async () => {
	const root = await newFolder();
	const elsewhere = await newFolder();
	await repository(elsewhere, "main", { "x.ts": "x\n" });
	await symlink(elsewhere, join(root, "link"));
	for (const path of [".worktrees/a", "node_modules/b"]) await repository(join(root, path), "main", { "x.ts": "x\n" });
	assert.equal(await backend.root(env, root, context), undefined);
	await repository(join(root, "web"), "main", { "x.ts": "x\n" });
	await repository(join(root, "web/inner"), "main", { "y.ts": "y\n" });
	// The same folder, a repository made in it since.
	assert.equal(await backend.root(env, root, context), root);
	assert.equal((await backend.stack(env, root, context)).branch, "web: main");
});

it("leaves out a repository whose files are elsewhere, or that git can't read", async () => {
	const root = await newFolder();
	const elsewhere = await newFolder();
	await write(join(elsewhere, "secret.txt"), "secret\n");
	await repository(join(root, "moved"), "main", { "x.ts": "x\n" });
	git(join(root, "moved"), ["config", "core.worktree", elsewhere]);
	await mkdir(join(root, "broken/.git"), { recursive: true });
	await repository(join(root, "web"), "main", { "x.ts": "x\n" });
	await write(join(root, "web/x.ts"), "y\n");
	const stack = await backend.stack(env, root, context);
	assert.equal(stack.branch, "web: main");
	assert.deepEqual(await pathsOf(root, "working", "working"), ["web/x.ts"]);
	// Since the stack was read, this one too.
	git(join(root, "web"), ["config", "core.worktree", elsewhere]);
	await assert.rejects(pathsOf(root, "working", "working"));
});

it("shows every repository's commits as one branch, newest first, each named by its repository", async () => {
	const { root, first, second, third } = await project();
	const { branch, base, revisions, cut } = await backend.stack(env, root, context);
	assert.equal(branch, "api: menu-api · web: menu");
	assert.equal(base?.name, "main");
	assert.equal(cut, false);
	assert.deepEqual(
		revisions.map(({ revision, title }) => [revision, title]),
		[
			[`${third}@web`, "web: close the menu"],
			[`${second}@services/api`, "api: serve the menu"],
			[`${first}@web`, "web: add the menu"],
		],
	);
});

it("shows a range's files in each repository it has commits of", async () => {
	const { root, web, api, first, second, third } = await project();
	await write(join(web, "new.ts"), "new\n");
	await write(join(api, "index.ts"), "two\n");
	const { revisions } = await backend.stack(env, root, context);
	assert.equal(revisions[0]!.kind, "working");
	assert.deepEqual(await pathsOf(root, "working", "working"), ["services/api/index.ts", "web/new.ts"]);
	assert.deepEqual(await pathsOf(root, `${second}@services/api`, `${second}@services/api`), ["services/api/menu.ts"]);
	assert.deepEqual(await pathsOf(root, `${second}@services/api`, `${third}@web`), [
		"services/api/menu.ts",
		"web/menu.ts",
	]);
	assert.deepEqual(await pathsOf(root, `${first}@web`, "working"), [
		"services/api/index.ts",
		"services/api/menu.ts",
		"web/menu.ts",
		"web/new.ts",
	]);
	await assert.rejects(pathsOf(root, `${third}@web`, `${first}@web`), /no such range/);
	await assert.rejects(pathsOf(root, "0000000@web", "working"), /no such range/);
});

it("reads a file's patch in its own repository, a renamed one's too", async () => {
	const { root, web, api, first, third } = await project();
	await write(join(api, "index.ts"), "two\n");
	git(web, ["mv", "old.ts", "renamed.ts"]);
	await backend.stack(env, root, context);
	const patch = (path: string, from: string, to: string, previous?: string) =>
		backend.patch(env, root, { from, to }, { path, previous }, false, context);
	assert.match((await patch("services/api/index.ts", "working", "working")).text, /-one\n\+two/);
	// From the range's start in that repository, not its last commit alone.
	assert.match((await patch("web/menu.ts", `${first}@web`, `${third}@web`)).text, /\+menu\n\+close/);
	const { files } = await backend.files(env, root, { from: "working", to: "working" }, "web", context);
	assert.deepEqual(files, []);
	const all = await backend.files(env, root, { from: "working", to: "working" }, undefined, context);
	const renamed = all.files.find(({ status }) => status === "renamed")!;
	assert.deepEqual([renamed.previous, renamed.path], ["web/old.ts", "web/renamed.ts"]);
	assert.match(
		(await patch(renamed.path, "working", "working", renamed.previous)).text,
		/rename from old\.ts\nrename to renamed\.ts/,
	);
	await assert.rejects(patch("elsewhere/index.ts", "working", "working"), /no such range/);
});

it("lists a new folder of many files as one, then its files", async () => {
	const { root, web } = await project();
	for (let index = 0; index < 100; index++) await write(join(web, `out/${index}.txt`), "x\n");
	await backend.stack(env, root, context);
	const working = { from: "working", to: "working" };
	const all = await backend.files(env, root, working, undefined, context);
	assert.deepEqual(all.folders, [{ path: "web/out", files: 100 }]);
	assert.deepEqual(all.files, []);
	const inside = await backend.files(env, root, working, "web/out", context);
	assert.equal(inside.files.length, 100);
	assert.ok(inside.files.every(({ path }) => path.startsWith("web/out/")));
});

it("keeps showing the others once a repository is gone, and nothing once all are", async () => {
	const { root, web, api } = await project();
	await backend.stack(env, root, context);
	await rm(api, { recursive: true });
	assert.equal(await backend.root(env, root, context), root);
	assert.equal((await backend.stack(env, root, context)).branch, "web: menu");
	await rm(web, { recursive: true });
	assert.equal(await backend.root(env, root, context), undefined);
});
