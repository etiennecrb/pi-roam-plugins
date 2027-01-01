// A folder that is in no repository but has some below it, as one repository to Pi's reviews: each path starts with its
// repository's. What is read of a repository is read by Pi's own git backend.

import { appendedPath, type Context, type FolderPath, invalid } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { VcsBackend } from "@earendil-works/pi-roam/v1/server/vcs";
import { type ChangedFiles, FILES_MAX, type VcsRange } from "@earendil-works/pi-roam/v1/vcs";
import { type Combined, combine, type Repository, rangesOf } from "./combined.ts";
import { eachOf, findRepositories, isRepository } from "./find.ts";
import { messages } from "./messages.ts";

const NAME = "nested-repos";

/** How many repositories are read at once: each takes git several commands. */
const AT_ONCE = 4;

/** The folders whose stack is remembered. */
const REMEMBERED_MAX = 20;

/** The backend; `git` is Pi's own, when it is on. */
export function nestedBackend(git: () => VcsBackend | undefined): VcsBackend {
	const gitNow = () => {
		const backend = git();
		if (backend === undefined)
			throw invalid("args", "nested-repos: the git backend is off", { message: messages.message("noGit") });
		return backend;
	};

	/**
	 * Each folder's stack as last read: a file's patch is asked with the stack's own entries, and reading every
	 * repository again for each would be slow. An entry it lacks has it read again.
	 */
	const remembered = new Map<string, Combined>();
	const keyOf = (env: ExecutionEnv, root: FolderPath) => `${env.id}\n${root}`;

	const read = async (env: ExecutionEnv, root: FolderPath, context: Context): Promise<Combined> => {
		const backend = gitNow();
		const paths = await findRepositories(env, root, context);
		const repositories = await eachOf(paths, AT_ONCE, async (path): Promise<Repository | undefined> => {
			const own = await rootOf(backend, env, root, path, context);
			return own === undefined ? undefined : { path, root: own, stack: await backend.stack(env, own, context) };
		});
		const combined = combine(
			root,
			NAME,
			repositories.filter((repository) => repository !== undefined),
		);
		const key = keyOf(env, root);
		remembered.delete(key);
		remembered.set(key, combined);
		if (remembered.size > REMEMBERED_MAX) remembered.delete(remembered.keys().next().value!);
		return combined;
	};

	const rangesNow = async (env: ExecutionEnv, root: FolderPath, range: VcsRange, context: Context) => {
		const known = remembered.get(keyOf(env, root));
		const ranges =
			(known === undefined ? undefined : rangesOf(known, range)) ?? rangesOf(await read(env, root, context), range);
		if (ranges === undefined) throw badRange();
		return [...ranges];
	};

	/** Refuses a repository that isn't there any more, or whose git now answers for another folder. */
	const still = async (env: ExecutionEnv, root: FolderPath, repository: Repository, context: Context) => {
		const backend = gitNow();
		if ((await rootOf(backend, env, root, repository.path, context)) === undefined) throw badRange();
		return backend;
	};

	return {
		name: NAME,
		// After every other: a folder in a repository is that repository's.
		priority: -100,
		root: async (env, folder, context) => {
			if (git() === undefined) return undefined;
			const known = remembered.get(keyOf(env, folder))?.repositories[0];
			if (known !== undefined && (await isRepository(env, folder, known.path, context))) return folder;
			return (await findRepositories(env, folder, context, true)).length > 0 ? folder : undefined;
		},
		stack: async (env, root, context) => (await read(env, root, context)).stack,
		files: async (env, root, range, folder, context) => {
			const ranges = (await rangesNow(env, root, range, context)).filter(
				([{ path }]) => folder === undefined || folder.startsWith(`${path}/`),
			);
			const parts = await eachOf(ranges, AT_ONCE, async ([repository, own]) => {
				const backend = await still(env, root, repository, context);
				const within = folder?.slice(repository.path.length + 1);
				return below(repository.path, await backend.files(env, repository.root, own, within, context));
			});
			const files = parts.flatMap((part) => part.files).sort(byPath);
			const folders = parts.flatMap((part) => part.folders).sort(byPath);
			return {
				files: files.slice(0, FILES_MAX),
				folders: folders.slice(0, FILES_MAX),
				cut: parts.some(({ cut }) => cut) || files.length > FILES_MAX || folders.length > FILES_MAX,
			};
		},
		patch: async (env, root, range, { path, previous }, full, context) => {
			const found = (await rangesNow(env, root, range, context)).find(([repository]) =>
				path.startsWith(`${repository.path}/`),
			);
			if (found === undefined) throw badRange();
			const [repository, own] = found;
			const backend = await still(env, root, repository, context);
			const inside = (each: string) => each.slice(repository.path.length + 1);
			const file = { path: inside(path), previous: previous === undefined ? undefined : inside(previous) };
			return backend.patch(env, repository.root, own, file, full, context);
		},
	};
}

/**
 * The root of the repository at `path` below `root`, as git says it. None when git reads none there or answers another
 * folder (a configured work tree): a review shows nothing from outside the folder it is of.
 */
async function rootOf(
	git: VcsBackend,
	env: ExecutionEnv,
	root: FolderPath,
	path: string,
	context: Context,
): Promise<FolderPath | undefined> {
	const folder = appendedPath(root, path)! as FolderPath;
	const own = await git.root(env, folder, context);
	return own === folder ? own : undefined;
}

/** `changed` with every path below `folder`. */
function below(folder: string, changed: ChangedFiles): ChangedFiles {
	return {
		...changed,
		files: changed.files.map((file) => ({
			...file,
			path: `${folder}/${file.path}`,
			...(file.previous === undefined ? {} : { previous: `${folder}/${file.previous}` }),
		})),
		folders: changed.folders.map((each) => ({ ...each, path: `${folder}/${each.path}` })),
	};
}

const byPath = (a: { readonly path: string }, b: { readonly path: string }) =>
	a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

const badRange = () =>
	invalid("args", "nested-repos: no such range of these repositories", { message: messages.message("badRange") });
