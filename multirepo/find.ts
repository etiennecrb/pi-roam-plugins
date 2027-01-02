// The repositories below a folder, by their `.git` (a folder, or a worktree's file), at most `DEPTH` levels down. Hidden
// folders, dependencies and symbolic links are never entered, nor is a repository: what it holds is its own.

import { appendedPath, type Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";

/** How far below the folder a repository is looked for. */
const DEPTH = 2;

/** The most folders looked into: past it (someone's home), the rest isn't looked at. */
const FOLDERS_MAX = 500;

/** How many folders are looked into at once. */
const AT_ONCE = 8;

/** The repositories below `folder`, as paths from it with `/`, in order; `first`: stops at the first ones found. */
export async function findRepositories(
	env: ExecutionEnv,
	folder: string,
	context: Context,
	first = false,
): Promise<string[]> {
	const found: string[] = [];
	let looked = 0;
	let level = await foldersIn(env, folder, "", context);
	for (let depth = 1; depth <= DEPTH && level.length > 0 && !(first && found.length > 0); depth++) {
		const next: string[] = [];
		const here = level.slice(0, FOLDERS_MAX - looked);
		looked += here.length;
		await eachOf(here, AT_ONCE, async (path) => {
			if (await isRepository(env, folder, path, context)) found.push(path);
			else if (depth < DEPTH) next.push(...(await foldersIn(env, folder, path, context)));
		});
		level = next.sort();
	}
	return found.sort();
}

/** Whether the folder at `path` below `folder` has a `.git`. */
export async function isRepository(
	env: ExecutionEnv,
	folder: string,
	path: string,
	context: Context,
): Promise<boolean> {
	const there = await env.exists(appendedPath(folder, `${path}/.git`)!, context);
	context.abortSignal?.throwIfAborted();
	return there.ok && there.value;
}

/** The folders in the one at `path` below `folder` that may be or hold a repository. One that can't be read has none. */
async function foldersIn(env: ExecutionEnv, folder: string, path: string, context: Context): Promise<string[]> {
	const listed = await env.listDir(appendedPath(folder, path)!, context);
	context.abortSignal?.throwIfAborted();
	if (!listed.ok) return [];
	return listed.value
		.filter(({ kind, name }) => kind === "directory" && !name.startsWith(".") && name !== "node_modules")
		.map(({ name }) => (path === "" ? name : `${path}/${name}`))
		.sort();
}

/** Runs `job` for each of `items`, at most `atOnce` together; the answers in the items' order. */
export async function eachOf<T, R>(items: readonly T[], atOnce: number, job: (item: T) => Promise<R>): Promise<R[]> {
	const answers: R[] = [];
	let next = 0;
	const worker = async () => {
		for (let at = next++; at < items.length; at = next++) answers[at] = await job(items[at]!);
	};
	await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
	return answers;
}
