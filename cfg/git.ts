// The programs the plugin runs: git, for where a folder comes from and to clone a project's, and GitHub's gh. Neither ever
// asks a question.

import { execFile } from "node:child_process";
import { mkdir, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** Runs a program and answers what it printed; `input` is given to it. It fails with what the program said. */
export type Run = (command: string, args: readonly string[], input?: string) => Promise<string>;

export const run: Run = (command, args, input) =>
	new Promise((done, failed) => {
		const env = {
			...process.env,
			GIT_TERMINAL_PROMPT: "0",
			GIT_SSH_COMMAND: "ssh -o BatchMode=yes -o ConnectTimeout=15",
			GH_PROMPT_DISABLED: "1",
		};
		const child = execFile(
			command,
			[...args],
			{ env, maxBuffer: 16 * 1024 * 1024, timeout: 10 * 60_000 },
			(error, stdout, stderr) => {
				if (error === null) done(stdout);
				else failed(new Error(stderr.trim() || error.message, { cause: error }));
			},
		);
		child.stdin?.on("error", () => {});
		child.stdin?.end(input ?? "");
	});

/** A folder as the file writes it, on this machine: `~/` is this user's home. */
export function folderHere(folder: string, home = homedir()): string {
	return folder.startsWith("~/") ? join(home, folder.slice(2)) : folder;
}

/** A folder of this machine as the file writes it. */
export function folderInFile(folder: string, home = homedir()): string {
	return folder.startsWith(`${home}/`) ? `~/${folder.slice(home.length + 1)}` : folder;
}

/** Where `folder` was cloned from, if it is a git repository's top folder with an origin. */
export async function originOf(folder: string, by: Run = run): Promise<string | undefined> {
	try {
		// A plain folder inside a repository isn't that repository.
		if ((await by("git", ["-C", folder, "rev-parse", "--show-prefix"])).trim() !== "") return undefined;
		// As written, not where git goes for it (`insteadOf`).
		return (await by("git", ["-C", folder, "config", "--get", "remote.origin.url"])).trim() || undefined;
	} catch {
		return undefined;
	}
}

/** gh's sign-in for GitHub's repositories, also those written as ssh addresses: `clone` keeps it for later pulls and pushes. */
const GITHUB = [
	"-c",
	"credential.https://github.com.helper=!gh auth git-credential",
	"-c",
	"url.https://github.com/.insteadOf=git@github.com:",
];

/** Clones `repository` into `folder` while that is empty; whether there is something in it now. */
export async function cloneInto(folder: string, repository: string, by: Run = run): Promise<boolean> {
	await mkdir(folder, { recursive: true });
	if ((await readdir(folder)).length > 0) return true;
	await by("git", ["clone", "--quiet", ...GITHUB, "--", repository, folder]);
	return true;
}
