// The whole app in Chromium: the Changes pane by keys, its files, and comments on its lines. `npm run test:browser`.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { NORMAL, openApp } from "./app.ts";

const lines = (word: string) => Array.from({ length: 60 }, (_, at) => `${word} ${at + 1}\n`).join("");
const LINE = `document.activeElement?.dataset.vcsLine`;
const PICKED = `document.querySelector('[data-vcs-tree-file][aria-current="true"]')?.dataset.vcsTreeFile`;

it("reviews the changes", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own folder");
	const { browser, press, type } = app;
	try {
		const folder = await realpath(await mkdtemp(join(tmpdir(), "kbd-changes-")));
		const git = (...args: string[]) => execFileSync("git", ["-C", folder, ...args], { stdio: "ignore" });
		git("init");
		for (const name of ["lamp.txt", "lens.txt"]) await writeFile(join(folder, name), lines("old"));
		git("add", ".");
		git("-c", "user.name=Keeper", "-c", "user.email=keeper@example.com", "commit", "-m", "first");
		for (const name of ["lamp.txt", "lens.txt"]) await writeFile(join(folder, name), lines("new"));
		const project = await app.project("Lighthouse", folder);
		await app.show(project, await app.session("Chat", project));

		await press("a");
		await browser.wait(`document.activeElement?.closest("[data-coding-add-menu]") != null`);
		await browser.click('[data-coding-add-item="pi.vcs.changes"]');
		await browser.wait(`document.querySelectorAll("[data-vcs-file]").length === 2`);
		await browser.wait(`document.querySelectorAll("[data-vcs-line]").length > 100`);
		await browser.wait(`document.activeElement?.closest('[data-pane="side:pi.vcs.changes"]') != null && ${NORMAL}`);

		// From file to file, to the last one.
		await press("ctrl+shift+j");
		await browser.wait(`${PICKED} !== undefined`);
		if ((await browser.evaluate(PICKED)) === "lamp.txt") await press("ctrl+shift+j");
		await browser.wait(`${PICKED} === "lens.txt"`);
		await press("ctrl+shift+k");
		await browser.wait(`${PICKED} === "lamp.txt"`);

		const viewed = `document.querySelector('[data-vcs-file="lamp.txt"] [data-vcs-viewed]').checked`;
		await press("m");
		await browser.wait(viewed);
		await press("m");
		await browser.wait(`!${viewed}`);
		await browser.wait(`document.querySelectorAll('[data-vcs-file="lamp.txt"] [data-vcs-line]').length > 50`);

		// A line, then three of them, commented.
		await press("c");
		await browser.wait(`${LINE} !== undefined`);
		const first = await browser.evaluate<string>(LINE);
		await press("j");
		await browser.wait(`${LINE} !== undefined && ${LINE} !== "${first}"`);
		await press("k");
		await browser.wait(`${LINE} === "${first}"`);
		await press("v", "j", "j");
		await browser.wait(`document.querySelectorAll("[data-kbd-selected]").length === 3`);
		await press("c");
		await browser.wait(`document.activeElement?.matches("[data-vcs-comment-text]")`);
		await browser.wait(`document.querySelectorAll("[data-vcs-diff] [data-selected]").length === 3`);
		await type("Why these?");
		await browser.wait(`document.activeElement?.value === "Why these?"`);
		// Pi's Send other, which is Cmd+Enter on a Mac.
		const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
		await press(mac ? "meta+enter" : "ctrl+enter");
		await browser.wait(`document.querySelector("[data-vcs-comment]")?.textContent.includes("Why these?")`);
		await browser.wait(`document.querySelector("[data-vcs-comment-form]") === null`);
		// Back on the line, and off it.
		await browser.wait(`${LINE} !== undefined && ${NORMAL}`);
		await press("escape");
		await browser.wait(`${LINE} === undefined`);

		await press("shift+c");
		await browser.wait(`document.querySelector("[data-vcs-send]") === null`);
		// As the agent's run ends, Pi reads the changes again, and its buttons wait.
		await browser.wait(`document.querySelector("[data-transcript-scroller]").textContent.includes("Done.")`);
		await delay(1500);
		await browser.wait(
			`document.querySelector('[data-vcs-file="lamp.txt"] [data-vcs-open-file]:not(:disabled)') !== null`,
		);

		await press("o");
		await browser.wait(`document.querySelector('[data-files-pane-file="${join(folder, "lamp.txt")}"]') !== null`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await app.close();
	}
});
