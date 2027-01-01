// Which box a path is in, and what the machine answers without one.

import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type FolderPath } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { boxOf, routingEnv } from "../routing.ts";

const layout = { home: "/home/box" as FolderPath, uploads: "/home/box/pi/uploads" };

it("finds a session's box by its folder or its attachments, and none elsewhere", () => {
	assert.equal(boxOf(layout, "/home/box/pi/scratch/one"), "one");
	assert.equal(boxOf(layout, "/home/box/pi/scratch/one/src/a.ts"), "one");
	assert.equal(boxOf(layout, "/home/box/pi/uploads/two/a.png"), "two");
	assert.equal(boxOf(layout, "/home/box/pi/scratch/one/../two"), "two", "where it leads, not where it starts");
	assert.equal(boxOf(layout, "/home/box/pi/scratch/one/../../../.ssh/id"), undefined);
	for (const path of ["/", "/home/box", "/home/box/pi/scratch", "/home/box/pi/scratches/one", "/etc/passwd"])
		assert.equal(boxOf(layout, path), undefined, path);
});

it("asks no box about the folders above the sessions', nor for one that isn't there", async () => {
	const asked: string[] = [];
	const env = routingEnv({
		id: "test",
		layout,
		names: () => ["one"],
		make: async (box) => void asked.push(`make ${box}`),
		env: (box) => {
			asked.push(box);
			return {} as ExecutionEnv;
		},
	});
	const listed = await env.listDir("/home/box/pi/scratch", context);
	assert.deepEqual(listed.ok && listed.value.map(({ name }) => name), ["one"]);
	assert.deepEqual(await env.canonicalPath("~", context), { ok: true, value: "/home/box" });
	for (const path of ["/home/box/pi/scratch/other/a", "/etc/passwd"]) {
		const read = await env.readTextFile(path, context);
		assert.equal(!read.ok && read.error.code, "not_found", path);
		// Writing makes no box either: only a new session's own folder does.
		assert.equal((await env.createDir(path, { recursive: true }, context)).ok, false, path);
	}
	assert.equal((await env.exec("true", { cwd: "/home/box" }, context)).ok, false);
	assert.deepEqual(asked, []);
});
