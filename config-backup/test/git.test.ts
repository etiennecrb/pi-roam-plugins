import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { cloneInto, originOf, run } from "../git.ts";

const newFolder = () => mkdtemp(join(tmpdir(), "config-backup-git-"));

it("leaves gh's sign-in in a clone, for its later pulls and pushes, and its origin as the file has it", async () => {
	const origin = await newFolder();
	await run("git", ["init", "--quiet", "--bare", origin]);
	const folder = join(await newFolder(), "clone");
	await cloneInto(folder, origin);
	const config = (key: string) => run("git", ["-C", folder, "config", "--local", key]);
	assert.equal((await config("credential.https://github.com.helper")).trim(), "!gh auth git-credential");
	await run("git", ["-C", folder, "remote", "set-url", "origin", "git@github.com:someone/garden.git"]);
	assert.equal(
		(await run("git", ["-C", folder, "ls-remote", "--get-url", "origin"])).trim(),
		"https://github.com/someone/garden.git",
	);
	// What a backup writes down is the address itself, not where git goes for it.
	assert.equal(await originOf(folder), "git@github.com:someone/garden.git");
});

it("clones nothing into a folder that has something", async () => {
	const folder = await newFolder();
	await writeFile(join(folder, "notes.txt"), "mine");
	assert.equal(await cloneInto(folder, "/nowhere/garden.git"), true);
});
