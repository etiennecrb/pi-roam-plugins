// Folders of repositories to test with.

import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Runs git in `folder`, a commit made at `at` (seconds). */
export function git(folder: string, args: readonly string[], at = 1_700_000_000): string {
	const env = { ...process.env, GIT_AUTHOR_DATE: `${at} +0000`, GIT_COMMITTER_DATE: `${at} +0000` };
	const who = ["-c", "user.name=Ada", "-c", "user.email=ada@example.com"];
	return execFileSync("git", ["-C", folder, ...who, ...args], { encoding: "utf8", env, stdio: "pipe" }).trim();
}

export async function write(path: string, text: string): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
}

/** Writes `files` in repository `folder` and commits them at `at`. Answers the commit. */
export async function commit(
	folder: string,
	title: string,
	at: number,
	files: Readonly<Record<string, string>>,
): Promise<string> {
	for (const [path, text] of Object.entries(files)) await write(join(folder, path), text);
	git(folder, ["add", "."]);
	git(folder, ["commit", "--quiet", "--message", title], at);
	return git(folder, ["rev-parse", "HEAD"]);
}

/** A new repository at `folder`, on `branch` from a first commit of `files` on `main`. */
export async function repository(
	folder: string,
	branch: string,
	files: Readonly<Record<string, string>>,
): Promise<void> {
	await mkdir(folder, { recursive: true });
	git(folder, ["init", "--quiet", "--initial-branch", "main"]);
	await commit(folder, "first", 1_700_000_000, files);
	if (branch !== "main") git(folder, ["switch", "--quiet", "--create", branch]);
}
