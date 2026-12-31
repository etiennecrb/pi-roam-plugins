// The file's way into its GitHub repository, through gh's API: one commit on a branch of the plugin's, its pull request,
// its checks, its merge. No clone: nothing on the machine can be left half done.

import type { Run } from "./git.ts";

/** The branch the plugin writes: one alone, so a pull request left open is brought up to date, never doubled. */
export const BRANCH = "config-backup";

/** The first line of the commit on the base branch. */
const TITLE = "chore: back up pi's config";

const BODY =
	"Pi's workspaces, projects and MCP servers, as its Config backup plugin found them. It merges this pull request by itself once the checks pass, and leaves it open when they don't.";

/** What a backup came to. `text` says it for people. */
export type Outcome = { readonly kind: "merged" | "unchanged" | "open"; readonly text: string };

export type Target = { readonly repository: string; readonly path: string };

export type Waiting = { readonly pause: (ms: number) => Promise<void>; readonly now: () => number };

const POLL = 15_000;
/** How long the checks may take to appear, and to end. */
const APPEAR = 5 * 60_000;
const END = 60 * 60_000;

/** `run`'s gh, on the API of `repository`. */
function apiOf(run: Run, repository: string) {
	return async (method: string, path: string, body?: unknown): Promise<unknown> => {
		const args = ["api", "--method", method, `repos/${repository}${path}`];
		const answer =
			body === undefined ? await run("gh", args) : await run("gh", [...args, "--input", "-"], JSON.stringify(body));
		return answer.trim() === "" ? undefined : JSON.parse(answer);
	};
}

const isMissing = (error: unknown) => error instanceof Error && /HTTP 404/.test(error.message);

/** The file on the repository's default branch: its text (`undefined`: none yet), and the commit it was read at. */
export async function fileOnMain(run: Run, { repository, path }: Target) {
	const api = apiOf(run, repository);
	const { default_branch: base } = (await api("GET", "")) as { default_branch: string };
	const { object } = (await api("GET", `/git/ref/heads/${base}`)) as { object: { sha: string } };
	const at = object.sha;
	try {
		const { content } = (await api("GET", `/contents/${path}?ref=${at}`)) as { content: string };
		return { base, at, text: Buffer.from(content, "base64").toString("utf8") };
	} catch (error) {
		if (!isMissing(error)) throw error;
		return { base, at, text: undefined };
	}
}

/** Puts `text` on the default branch `main` was read from: a pull request, merged once its checks pass. */
export async function propose(
	run: Run,
	{ repository, path }: Target,
	main: { readonly base: string; readonly at: string },
	text: string,
	{ pause, now }: Waiting,
): Promise<Outcome> {
	const api = apiOf(run, repository);
	const parent = (await api("GET", `/git/commits/${main.at}`)) as { tree: { sha: string } };
	const tree = (await api("POST", "/git/trees", {
		base_tree: parent.tree.sha,
		tree: [{ path, mode: "100644", type: "blob", content: text }],
	})) as { sha: string };
	const { sha } = (await api("POST", "/git/commits", {
		message: TITLE,
		tree: tree.sha,
		parents: [main.at],
	})) as { sha: string };
	const refs = (await api("GET", `/git/matching-refs/heads/${BRANCH}`)) as { ref: string }[];
	if (refs.some(({ ref }) => ref === `refs/heads/${BRANCH}`))
		await api("PATCH", `/git/refs/heads/${BRANCH}`, { sha, force: true });
	else await api("POST", "/git/refs", { ref: `refs/heads/${BRANCH}`, sha });

	const owner = repository.split("/")[0];
	const [open] = (await api("GET", `/pulls?state=open&base=${main.base}&head=${owner}:${BRANCH}`)) as Pull[];
	const pull =
		open ?? ((await api("POST", "/pulls", { title: TITLE, body: BODY, head: BRANCH, base: main.base })) as Pull);

	const checks = await checksOf(api, sha, { pause, now });
	if (checks !== "passed") return { kind: "open", text: `${pull.html_url} is left open: its checks ${checks}` };
	await merge(api, pull, sha);
	await api("DELETE", `/git/refs/heads/${BRANCH}`).catch(() => {});
	return { kind: "merged", text: `${pull.html_url} is merged` };
}

const isRefusedMethod = (error: unknown) => error instanceof Error && /HTTP 405/.test(error.message);

/** Merges `pull` in the first way its repository allows; `sha`: only what was checked. All leave its one commit. */
async function merge(api: ReturnType<typeof apiOf>, pull: Pull, sha: string): Promise<void> {
	for (const merge_method of ["rebase", "squash"]) {
		try {
			await api("PUT", `/pulls/${pull.number}/merge`, { sha, merge_method });
			return;
		} catch (error) {
			if (!isRefusedMethod(error)) throw error;
		}
	}
	await api("PUT", `/pulls/${pull.number}/merge`, { sha, merge_method: "merge" });
}

type Pull = { readonly number: number; readonly html_url: string };

type WorkflowRun = { readonly status: string; readonly conclusion: string | null; readonly event: string };

/** Follows the workflows GitHub runs for commit `sha`'s pull request. None ever starting is no pass. */
async function checksOf(
	api: ReturnType<typeof apiOf>,
	sha: string,
	{ pause, now }: Waiting,
): Promise<"passed" | "failed" | "never started" | "took too long"> {
	const start = now();
	for (;;) {
		await pause(POLL);
		const answer = (await api("GET", `/actions/runs?head_sha=${sha}&per_page=100`)) as {
			workflow_runs: WorkflowRun[];
		};
		const runs = answer.workflow_runs.filter(({ event }) => event === "pull_request");
		if (runs.length > 0 && runs.every(({ status }) => status === "completed"))
			return runs.every(({ conclusion }) => conclusion === "success" || conclusion === "skipped")
				? "passed"
				: "failed";
		const waited = now() - start;
		if (runs.length === 0 && waited > APPEAR) return "never started";
		if (waited > END) return "took too long";
	}
}
