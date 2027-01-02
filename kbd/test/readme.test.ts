// The README's configuration: every command of the plugin has a key in it, and every key is one.

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { parseKey } from "@earendil-works/pi-roam/v1";

const ROOT = join(import.meta.dirname, "..");

it("offers a key for each command", async () => {
	const readme = await readFile(join(ROOT, "README.md"), "utf8");
	const text = /```jsonc\n([\s\S]*?)```/.exec(readme)?.[1]?.replace(/^\s*\/\/.*$/gm, "") ?? "";
	const given = JSON.parse(text) as Record<string, { add: (string | { key: string })[] }>;
	const declared = new Set<string>();
	for (const file of (await readdir(ROOT)).filter((name) => name.endsWith(".tsx"))) {
		const source = await readFile(join(ROOT, file), "utf8");
		for (const [, id] of source.matchAll(/: Command(?:<number>)? = \{\s*id: kbdPlugin\.id\("([a-z-]+)"\)/g))
			declared.add(`etiennecrb.kbd.${id}`);
	}
	assert.ok(declared.size > 30);
	assert.deepEqual(
		Object.keys(given)
			.filter((id) => id.startsWith("etiennecrb.kbd."))
			.sort(),
		[...declared].sort(),
	);
	for (const [id, { add }] of Object.entries(given))
		for (const key of add) assert.equal(parseKey(typeof key === "string" ? key : key.key).kind, "key", id);
});
