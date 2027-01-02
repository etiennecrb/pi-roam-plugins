import assert from "node:assert/strict";
import { it } from "node:test";
import { fileText, keysOf, readSnapshot, secretIn } from "../places.ts";

it("leaves a bad entry out with its reason, and keeps the others", () => {
	const { snapshot, problems } = readSnapshot({
		workspaces: {
			Home: {
				folder: "~/home",
				mcpServers: { good: { url: "https://mcp.example.com" }, bad: { url: "nowhere" } },
				projects: { Garden: { folder: "garden" }, Shed: { folder: "~/shed" } },
			},
		},
	});
	assert.deepEqual(snapshot, {
		workspaces: {
			Home: {
				folder: "~/home",
				mcpServers: { good: { url: "https://mcp.example.com" } },
				projects: { Shed: { folder: "~/shed" } },
			},
		},
	});
	assert.deepEqual(
		problems.map(({ at }) => at),
		["/workspaces/Home/mcpServers/bad", "/workspaces/Home/projects/Garden"],
	);
});

it("takes a project without a folder, but not one to clone nowhere", () => {
	const { snapshot, problems } = readSnapshot({
		workspaces: {
			Attic: { projects: { Trunk: { folder: "~/trunk" } } },
			Lost: { repository: "git@example.com:a.git" },
		},
	});
	assert.deepEqual(snapshot, { workspaces: { Attic: { projects: { Trunk: { folder: "~/trunk" } } } } });
	assert.deepEqual(
		problems.map(({ at }) => at),
		["/workspaces/Lost"],
	);
});

it("writes one text for one content, whatever its order", () => {
	assert.equal(fileText({ b: [2, 1], a: { d: 1, c: 2 } }), fileText({ a: { c: 2, d: 1 }, b: [2, 1] }));
	assert.notEqual(fileText({ b: [2, 1] }), fileText({ b: [1, 2] }));
});

it("names every entry by its path", () => {
	assert.deepEqual(
		keysOf({
			settings: { skills: {} },
			workspaces: {
				"A/B": {
					folder: "~/a",
					mcpServers: { x: { url: "https://x.example" } },
					projects: { C: { folder: "~/c" } },
				},
			},
		}),
		["/settings/skills", "/workspaces/A~1B", "/workspaces/A~1B/mcpServers/x", "/workspaces/A~1B/projects/C"],
	);
});

it("finds what looks like a secret, and lets through a variable or a command's answer", () => {
	const program = (...args: string[]) => ({ mcpServers: { x: { command: "/bin/sh", args } } });
	for (const leak of [
		{ mcpServers: { x: { url: "https://mcp.example.com/?key=1" } } },
		{ mcpServers: { x: { url: "https://me:pass@mcp.example.com" } } },
		{ workspaces: { a: { folder: "~/a", repository: "https://me@example.com/a.git" } } },
		program("-c", "API_TOKEN=abcdef exec server"),
		program("--token", "abcdef"),
		program("ghp_abcdef"),
		program("Authorization: Bearer abcdef"),
	])
		assert.notEqual(secretIn(leak), undefined, JSON.stringify(leak));
	for (const fine of [
		{ mcpServers: { x: { url: "https://mcp.example.com/api" } } },
		{ workspaces: { a: { folder: "~/a", repository: "git@example.com:me/a.git" } } },
		{ workspaces: { a: { folder: "~/a", repository: "ssh://git@example.com/me/a.git" } } },
		program("-c", 'API_TOKEN="$(gh auth token)" exec server --read-only'),
		program("--token", "$TOKEN"),
	])
		assert.equal(secretIn(fine), undefined, JSON.stringify(fine));
});
