// The whole app in Chromium: views added, tabs moved and panes split by keys, and the Files pane. `npm run test:browser`.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { NORMAL, openApp } from "./app.ts";

const FILES = "side:pi.files.pane";
const CHANGES = "side:pi.vcs.changes";
const GROUPS = `document.querySelectorAll("[data-coding-area] [data-pane-group]").length`;
/** The view shown in the pane in use. */
const IN_USE = `document.querySelector("[data-coding-area] [data-pane-group][data-focused] > [data-pane-body]")?.dataset.pane`;
const box = (pane: string) => `document.querySelector('[data-pane-body][data-pane="${pane}"]').getBoundingClientRect()`;

it("adds views, moves their tabs and splits panes at every side", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own keys");
	const { browser, press } = app;
	try {
		await app.show(await app.session("Chat"));
		/** Adds a view from the "+" of the pane in use, by going through its menu. */
		const add = async (part: string) => {
			await press("a");
			await browser.wait(`document.activeElement?.closest("[data-coding-add-menu]") != null`);
			await browser.settled("[data-coding-add-menu]");
			const at = `document.activeElement?.dataset.codingAddItem === "${part}"`;
			for (let tries = 0; !(await browser.evaluate<boolean>(at)); tries++) {
				assert.ok(tries < 12, `${part} is in the menu`);
				await press("ctrl+n");
			}
			await press("enter");
			await browser.wait(`${IN_USE} === "side:${part}"`);
			await browser.wait(`document.querySelector("[data-coding-add-menu]") === null && ${NORMAL}`);
			await browser.wait(`document.activeElement?.closest('[data-pane="side:${part}"]') != null`);
		};
		await add("pi.files.pane");
		await browser.wait(`${GROUPS} === 2`);
		await press("ctrl+h");
		await browser.wait(`${IN_USE} === "transcript"`);
		await press("ctrl+l");
		await browser.wait(`${IN_USE} === "${FILES}"`);
		await add("pi.vcs.changes");
		assert.equal(await browser.evaluate(GROUPS), 2, "a tab of the pane it was added from");

		// Through the tabs, round.
		await press("ctrl+shift+h");
		await browser.wait(`${IN_USE} === "${FILES}"`);
		await press("ctrl+shift+h");
		await browser.wait(`${IN_USE} === "${CHANGES}"`);

		// Down: a new pane, as there is none. Up: back with the other tab, then a new one above it.
		await press("shift+j");
		await browser.wait(`${GROUPS} === 3 && ${IN_USE} === "${CHANGES}"`);
		await browser.wait(`${box(CHANGES)}.top > ${box(FILES)}.top`);
		await press("shift+k");
		await browser.wait(`${GROUPS} === 2 && ${IN_USE} === "${CHANGES}"`);
		await press("shift+k");
		await browser.wait(`${GROUPS} === 3 && ${IN_USE} === "${CHANGES}"`);
		await browser.wait(`${box(CHANGES)}.top < ${box(FILES)}.top`);
		// The pane in use has the focus still.
		await browser.wait(`document.activeElement?.closest('[data-pane="${CHANGES}"]') != null`);
		await press("ctrl+j");
		await browser.wait(`${IN_USE} === "${FILES}"`);

		// Left: with the chat, then a new pane at its left.
		await press("shift+h");
		await browser.wait(`${GROUPS} === 2 && ${IN_USE} === "${FILES}"`);
		await press("shift+h");
		await browser.wait(`${GROUPS} === 3 && ${IN_USE} === "${FILES}"`);
		await browser.wait(`${box(FILES)}.left < ${box("transcript")}.left`);

		await press("x");
		await browser.wait(`${GROUPS} === 2 && ${IN_USE} !== "${FILES}"`);
	} finally {
		await app.close();
	}
});

it("goes through the files", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own folder");
	const { browser, press } = app;
	try {
		const folder = join(await realpath(await mkdtemp(join(tmpdir(), "kbd-files-"))), "lighthouse");
		await mkdir(join(folder, "lamp"), { recursive: true });
		await writeFile(join(folder, "lamp", "lens.txt"), "The lens turns.\n");
		await writeFile(join(folder, "log.txt"), "Calm sea.\n");
		const project = await app.project("Lighthouse", folder);
		await app.show(project, await app.session("Chat", project));

		let step = 0;
		const on = (name: string) =>
			browser.wait(`/* step ${++step} */ document.activeElement?.dataset.filesEntry === "${name}"`);
		const open = `document.activeElement?.ariaExpanded === "true"`;
		await press("e");
		await on("lamp");
		await press("j");
		await on("log.txt");
		await press("k");
		await on("lamp");
		await press("l");
		await browser.wait(open);
		await browser.wait(`document.querySelector('[data-files-entry="lens.txt"]') !== null`);
		await press("j");
		await on("lens.txt");
		await press("h");
		await on("lamp");
		await press("h");
		await browser.wait(`!(${open})`);
		await press("shift+g");
		await on("log.txt");
		await press("g", "g");
		await on("lamp");
		// Letters are commands, not the start of a name; Enter opens the file.
		await press("j", "enter");
		await browser.wait(`document.querySelector('[data-files-pane-file="${join(folder, "log.txt")}"]') !== null`);

		await press("e");
		await on("log.txt");
		await press("g", "g");
		await on("lamp");
		await press("h");
		await browser.wait(`document.querySelector("[data-files-path]")?.dataset.filesPath === "${dirname(folder)}"`);
		await on("lighthouse");
	} finally {
		await app.close();
	}
});
