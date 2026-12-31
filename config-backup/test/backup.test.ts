// A backup against a stand-in for gh's API: what is asked of GitHub, and when a pull request is merged.

import assert from "node:assert/strict";
import { it } from "node:test";
import { backUp, type Known } from "../backup.ts";
import type { Run } from "../git.ts";
import { fileText, type Snapshot } from "../places.ts";

const TARGET = { repository: "someone/setup", path: "pi/workspaces.json" };
const BEFORE: Snapshot = { workspaces: { Home: { folder: "~/home" } } };
const NOW: Snapshot = { workspaces: { Home: { folder: "~/home" }, Shop: { folder: "~/shop" } } };

type Runs = readonly { status: string; conclusion: string | null; event: string }[];

/** GitHub with `text` as the file on main, whose checks answer each of `checks` in turn (the last one stays). */
function gitHub(text: string | undefined, checks: readonly Runs[], open: readonly unknown[] = []) {
	const asked: { readonly call: string; readonly body?: Record<string, unknown> }[] = [];
	let looked = 0;
	const answer = (method: string, path: string): unknown => {
		if (path === "") return { default_branch: "main" };
		if (path.startsWith("/git/ref/heads/main")) return { object: { sha: "main1" } };
		if (path.startsWith("/contents/")) {
			if (text === undefined) throw new Error("gh: Not Found (HTTP 404)");
			return { content: Buffer.from(text).toString("base64") };
		}
		if (path === "/git/commits/main1") return { tree: { sha: "tree1" } };
		if (path === "/git/trees") return { sha: "tree2" };
		if (path === "/git/commits") return { sha: "commit2" };
		if (path.startsWith("/git/matching-refs/")) return open.length > 0 ? [{ ref: "refs/heads/config-backup" }] : [];
		if (path.startsWith("/pulls?")) return open;
		if (path === "/pulls" && method === "POST") return { number: 7, html_url: "https://example.com/pull/7" };
		if (path.startsWith("/actions/runs?head_sha=commit2"))
			return { workflow_runs: checks[Math.min(looked++, checks.length - 1)] };
		return undefined;
	};
	const run: Run = async (command, [, , method = "", path = ""], input) => {
		assert.equal(command, "gh");
		const at = path.slice(`repos/${TARGET.repository}`.length);
		asked.push({ call: `${method} ${at}`, ...(input === undefined ? {} : { body: JSON.parse(input) }) });
		return JSON.stringify(answer(method, at)) ?? "";
	};
	const writes = () => asked.filter(({ call }) => !call.startsWith("GET")).map(({ call }) => call);
	return { run, asked, writes };
}

const checked = (conclusion: string): Runs => [
	{ status: "completed", conclusion, event: "pull_request" },
	{ status: "completed", conclusion: "failure", event: "push" },
];
const RUNNING: Runs = [{ status: "in_progress", conclusion: null, event: "pull_request" }];

/** Backs `snapshot` up to `run`'s GitHub, no time passing but what is waited. */
async function back(run: Run, snapshot: Snapshot, known: Partial<Known> = {}) {
	const proposed: string[] = [];
	let clock = 0;
	const waiting = {
		now: () => clock,
		pause: async (ms: number) => {
			clock += ms;
		},
	};
	const all = { deployed: fileText(BEFORE), proposed: [], ...known };
	const outcome = await backUp(run, TARGET, snapshot, all, async (text) => void proposed.push(text), waiting);
	return { outcome, proposed };
}

it("merges its pull request once the checks pass, what was checked alone", async () => {
	const { run, asked, writes } = gitHub(fileText(BEFORE), [[], RUNNING, checked("success")]);
	const { outcome, proposed } = await back(run, NOW);
	assert.equal(outcome.kind, "merged");
	assert.deepEqual(proposed, [fileText(NOW)]);
	assert.deepEqual(writes(), [
		"POST /git/trees",
		"POST /git/commits",
		"POST /git/refs",
		"POST /pulls",
		"PUT /pulls/7/merge",
		"DELETE /git/refs/heads/config-backup",
	]);
	const tree = asked.find(({ call }) => call === "POST /git/trees")?.body;
	assert.deepEqual(tree, {
		base_tree: "tree1",
		tree: [{ path: TARGET.path, mode: "100644", type: "blob", content: fileText(NOW) }],
	});
	const merge = asked.find(({ call }) => call.endsWith("/merge"))?.body;
	assert.equal(merge?.sha, "commit2");
	assert.equal(merge?.merge_method, "rebase");
});

for (const [title, checks] of [
	["a check fails", [checked("failure")]],
	["a check is cancelled", [checked("cancelled")]],
	["no check ever starts", [[]]],
	["the checks never end", [RUNNING]],
] as const)
	it(`leaves its pull request open when ${title}`, async () => {
		const { run, writes } = gitHub(fileText(BEFORE), checks);
		assert.equal((await back(run, NOW)).outcome.kind, "open");
		assert.equal(writes().at(-1), "POST /pulls");
	});

it("merges as the repository allows, and gives up on any other refusal", async () => {
	const { run, asked } = gitHub(fileText(BEFORE), [checked("success")]);
	const refusing =
		(allowed: string, status: number): Run =>
		async (command, args, input) => {
			const answer = await run(command, args, input);
			if (args[3]?.endsWith("/merge") && JSON.parse(input ?? "{}").merge_method !== allowed)
				throw new Error(`gh: Not allowed on this repository (HTTP ${status})`);
			return answer;
		};
	assert.equal((await back(refusing("squash", 405), NOW)).outcome.kind, "merged");
	const methods = () => asked.filter(({ call }) => call.endsWith("/merge")).map(({ body }) => body?.merge_method);
	assert.deepEqual(methods(), ["rebase", "squash"]);
	await assert.rejects(back(refusing("squash", 409), NOW), /409/);
	assert.deepEqual(methods(), ["rebase", "squash", "rebase"]);
});

it("brings the pull request it left open up to date", async () => {
	const left = { number: 5, html_url: "https://example.com/pull/5" };
	const { run, writes } = gitHub(fileText(BEFORE), [checked("success")], [left]);
	assert.equal((await back(run, NOW)).outcome.kind, "merged");
	assert.ok(writes().includes("PATCH /git/refs/heads/config-backup"));
	assert.ok(!writes().includes("POST /pulls"));
	assert.ok(writes().includes("PUT /pulls/5/merge"));
});

it("writes nothing when nothing changed, however the file is laid out", async () => {
	const { run, writes } = gitHub(JSON.stringify(NOW), [[]]);
	assert.equal((await back(run, NOW)).outcome.kind, "unchanged");
	assert.deepEqual(writes(), []);
});

it("makes the file where there is none", async () => {
	const { run } = gitHub(undefined, [checked("success")]);
	assert.equal((await back(run, NOW, { deployed: undefined })).outcome.kind, "merged");
});

it("refuses to undo what someone changed in the repository", async () => {
	const theirs = fileText({ workspaces: { Theirs: { folder: "~/theirs" } } });
	const { run, writes } = gitHub(theirs, [checked("success")]);
	await assert.rejects(back(run, NOW), /deploy it first/);
	assert.deepEqual(writes(), []);
	// Its own earlier one is no one else's change.
	assert.equal((await back(run, NOW, { proposed: [theirs] })).outcome.kind, "merged");
});

it("asks GitHub nothing when the file looks like it holds a secret", async () => {
	const { run, asked } = gitHub(fileText(BEFORE), [checked("success")]);
	const leak: Snapshot = { mcpServers: { x: { url: "https://mcp.example.com/?key=hidden" } } };
	await assert.rejects(back(run, leak), (error: Error) => !error.message.includes("hidden"));
	assert.deepEqual(asked, []);
});
