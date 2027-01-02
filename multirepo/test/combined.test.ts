import assert from "node:assert/strict";
import { it } from "node:test";
import { type EpochMs, epochOf, type FolderPath } from "@earendil-works/pi-roam/v1";
import { type Revision, STACK_MAX } from "@earendil-works/pi-roam/v1/vcs";
import { combine, type Repository, rangesOf } from "../combined.ts";

const ROOT = "/work" as FolderPath;

/** Repository `path` with a commit at each of `times`, newest first. */
function repositoryAt(path: string, times: readonly number[], branch = "main"): Repository {
	const root = `${ROOT}/${path}` as FolderPath;
	const revisions = times.map((at, index): Revision => {
		const time: EpochMs = epochOf(at);
		return { revision: `c${index}`, kind: "commit", short: `c${index}`, title: "t", author: "Ada", at: time };
	});
	return { path, root, stack: { root, backend: "git", branch, base: null, revisions, cut: false } };
}

it("keeps a repository's order where its commits' times don't", () => {
	// c1 was made after c0, which a rebase put over it.
	const { rows } = combine(ROOT, "x", [repositoryAt("a", [10, 30, 5]), repositoryAt("b", [20])]);
	assert.deepEqual(
		rows.map(({ revision }) => revision.revision),
		["c0@b", "c0@a", "c1@a", "c2@a"],
	);
});

it("tells the same commit in two clones apart, and clones of one name by their whole path", () => {
	const combined = combine(ROOT, "x", [repositoryAt("one/app", [1]), repositoryAt("two/app", [1])]);
	assert.deepEqual(
		combined.stack.revisions.map(({ title }) => title),
		["one/app: t", "two/app: t"],
	);
	const ranges = rangesOf(combined, { from: "c0@two/app", to: "c0@two/app" })!;
	assert.deepEqual(
		[...ranges.keys()].map(({ path }) => path),
		["two/app"],
	);
});

it("stays within what a stack may hold, and says it was cut", () => {
	const times = Array.from({ length: STACK_MAX }, (_, index) => 1000 - index);
	const many = Array.from({ length: 40 }, (_, index) => repositoryAt(`repository-${index}`, times, "b".repeat(30)));
	const { stack } = combine(ROOT, "x", many);
	assert.equal(stack.revisions.length, STACK_MAX);
	assert.equal(stack.cut, true);
	assert.equal(stack.branch.length, 300);
});

it("heads the pane with the repositories that changed, else with all", () => {
	const idle = repositoryAt("idle", []);
	assert.equal(combine(ROOT, "x", [idle, repositoryAt("busy", [1], "topic")]).stack.branch, "busy: topic");
	assert.equal(combine(ROOT, "x", [idle]).stack.branch, "idle: main");
});
