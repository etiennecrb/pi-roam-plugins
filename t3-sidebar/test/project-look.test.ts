import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { emojiIn, iconOf, lookOf } from "../project-look.ts";

it("reads back every icon it writes", () => {
	for (const icon of [
		"bot:violet",
		"emoji:🚀",
		"image:pi",
		"upload:abc1",
		"image:blue",
		"upload:rose",
		"chef-hat:cyan",
		"monogram:rose",
	])
		assert.equal(iconOf(lookOf(icon, "x")), icon);
});

it("falls back to initials", () => {
	for (const icon of ["", "bot", "bot:none", "image:none", ":"])
		assert.equal(lookOf(icon, "Something").kind, "monogram");
});

it("takes one whole emoji from what was typed", () => {
	assert.equal(emojiIn("a👩‍💻b"), "👩‍💻");
	assert.equal(emojiIn("🇫🇷"), "🇫🇷");
	assert.equal(emojiIn("abc 12"), undefined);
});

it("comes with the whole of Lucide, every name short enough to keep with its colour", async () => {
	const icons = JSON.parse(await readFile(new URL("../lucide.json", import.meta.url), "utf8"));
	const names = Object.keys(icons);
	assert.ok(names.length > 2000);
	assert.ok(names.every((name) => /^[a-z0-9-]+$/.test(name) && `${name}:fuchsia`.length <= 64));
});
