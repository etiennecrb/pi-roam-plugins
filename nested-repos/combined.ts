// Several repositories' stacks as one, and a range of it as a range of each repository. A row is one entry of the one
// stack: what is uncommitted in any repository, then every commit, newest first. Each repository's commits keep their
// own order, so that a span of rows is always a span of each repository's stack.

import type { FolderPath } from "@earendil-works/pi-roam/v1";
import { type Revision, STACK_MAX, type Stack, type VcsRange } from "@earendil-works/pi-roam/v1/vcs";

/** A repository: its path from the folder, with `/`, its root and its own stack. */
export type Repository = { readonly path: string; readonly root: FolderPath; readonly stack: Stack };

/** An entry of the one stack, and the repositories' own entries it stands for. */
type Row = {
	readonly revision: Revision;
	readonly of: readonly { readonly repository: Repository; readonly revision: string }[];
};

/** The one stack (`stack`), and what each of its entries stands for. */
export type Combined = {
	readonly stack: Stack;
	readonly repositories: readonly Repository[];
	readonly rows: readonly Row[];
};

/** The uncommitted changes of every repository: one entry. */
const WORKING = "working";

/** The stacks of `repositories` as one, of folder `root`. `backend`: the name it is read by. */
export function combine(root: FolderPath, backend: string, repositories: readonly Repository[]): Combined {
	const names = namesOf(repositories.map(({ path }) => path));
	const rows: Row[] = [];
	const uncommitted = repositories.flatMap((repository) =>
		repository.stack.revisions.filter(({ kind }) => kind === "working").map((revision) => ({ repository, revision })),
	);
	if (uncommitted.length > 0)
		rows.push({
			revision: { ...uncommitted[0]!.revision, revision: WORKING },
			of: uncommitted.map(({ repository, revision }) => ({ repository, revision: revision.revision })),
		});
	const queues = repositories.map((repository) => ({
		repository,
		commits: repository.stack.revisions.filter(({ kind }) => kind === "commit"),
		at: 0,
	}));
	let left = queues.reduce((count, { commits }) => count + commits.length, 0);
	const cut = left > STACK_MAX || repositories.some(({ stack }) => stack.cut);
	for (left = Math.min(left, STACK_MAX); left > 0; left--) {
		const queue = queues
			.filter(({ commits, at }) => at < commits.length)
			.reduce((a, b) => (b.commits[b.at]!.at > a.commits[a.at]!.at ? b : a));
		const { repository } = queue;
		const commit = queue.commits[queue.at++]!;
		rows.push({
			revision: {
				...commit,
				// The same commit can be in two clones. Never read back: looked up among the rows.
				revision: `${commit.revision}@${repository.path}`.slice(0, 200),
				title: `${names.get(repository.path)}: ${commit.title}`.slice(0, 500),
			},
			of: [{ repository, revision: commit.revision }],
		});
	}
	return {
		stack: { root, backend, ...headOf(repositories, names), revisions: rows.map((row) => row.revision), cut },
		repositories,
		rows,
	};
}

/** The branch and the base the pane's head says: those of the repositories with changes, else of all. */
function headOf(
	repositories: readonly Repository[],
	names: ReadonlyMap<string, string>,
): Pick<Stack, "branch" | "base"> {
	const changed = repositories.filter(({ stack }) => stack.revisions.length > 0);
	const shown = changed.length > 0 ? changed : repositories;
	const branch = shown.map(({ path, stack }) =>
		stack.branch === "" ? names.get(path)! : `${names.get(path)}: ${stack.branch}`,
	);
	const bases = shown.flatMap(({ stack }) => (stack.base === null ? [] : [stack.base]));
	return {
		branch: shortened(branch.join(" · ")),
		base:
			bases.length === 0
				? null
				: { name: shortened([...new Set(bases.map(({ name }) => name))].join(", ")), revision: bases[0]!.revision },
	};
}

/** `text` as long as a stack's names may be. */
const shortened = (text: string) => (text.length > 300 ? `${text.slice(0, 299)}…` : text);

/** Each path's last name, or the whole path where two end alike. */
function namesOf(paths: readonly string[]): ReadonlyMap<string, string> {
	const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);
	const count = new Map<string, number>();
	for (const path of paths) count.set(last(path), (count.get(last(path)) ?? 0) + 1);
	return new Map(paths.map((path) => [path, count.get(last(path)) === 1 ? last(path) : path]));
}

/** The range of each repository that has a part in `range`; none when an end of it is no entry. */
export function rangesOf({ rows }: Combined, { from, to }: VcsRange): ReadonlyMap<Repository, VcsRange> | undefined {
	const newest = rows.findIndex(({ revision }) => revision.revision === to);
	const oldest = rows.findIndex(({ revision }) => revision.revision === from);
	if (newest === -1 || oldest < newest) return undefined;
	const ranges = new Map<Repository, VcsRange>();
	for (const { of } of rows.slice(newest, oldest + 1))
		for (const { repository, revision } of of)
			ranges.set(repository, { from: revision, to: ranges.get(repository)?.to ?? revision });
	return ranges;
}
