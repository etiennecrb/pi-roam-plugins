// The whole app in Chromium: normal and insert mode, in a composer and a terminal. `npm run test:browser`.

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { COMPOSER, INSERT, NORMAL, openApp, SCREEN, TERMINAL } from "./app.ts";

const TEXT = `document.querySelector("[data-composer] [contenteditable]").textContent`;
/** What the composer says of the mode. */
const SAYS = `[...document.querySelectorAll("[data-kbd-says]")].filter((each) => each.checkVisibility()).map((each) => each.textContent).join()`;
/** Attach is at the composer's start, and the mode after it. */
const AT_START = `(() => { const at = (each) => document.querySelector(each)?.getBoundingClientRect(); const field = at("[data-composer-field]"); const attach = at("[data-composer-attach]"); const mark = at("[data-kbd-mode-mark]"); return attach.left - field.left < 40 && (mark.width === 0 || (mark.left >= attach.right && mark.left - attach.right < 20)); })()`;

it("writes in a composer in insert mode alone", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own keys");
	const { browser, press, type } = app;
	try {
		await app.show(await app.session("Chat"));
		// Pi gives the composer the focus by itself: not for long.
		await delay(1000);
		assert.equal(await browser.evaluate(`${NORMAL} && !${COMPOSER}`), true);
		await browser.wait(`${SAYS} === "NORMAL"`);
		assert.equal(await browser.evaluate(AT_START), true);
		await press("q", "w");
		assert.equal((await browser.evaluate<string>(TEXT)).trim(), "");

		await press("i");
		await browser.wait(`${INSERT} && ${COMPOSER} && ${SAYS} === "INSERT"`);
		assert.equal(await browser.evaluate(AT_START), true);
		await type("one two");
		await press("left", "ctrl+b");
		await browser.wait(`${NORMAL} && !${COMPOSER}`);
		assert.equal(await browser.evaluate(SAYS), "NORMAL");
		assert.equal(await browser.evaluate("getSelection().rangeCount"), 0, "no caret stays behind");
		// The caret is back where it was.
		await press("i");
		await browser.wait(COMPOSER);
		await type("X");
		await browser.wait(`${TEXT}.includes("one twXo")`);

		// The keys between panes are the text's.
		await press("ctrl+j", "ctrl+l");
		await delay(200);
		assert.equal(await browser.evaluate(COMPOSER), true);

		// A message sent, back to normal mode; the mouse writes as well.
		await press("enter");
		await browser.wait(`${NORMAL} && !${COMPOSER}`);
		await browser.wait(`document.querySelector("[data-transcript-scroller]").textContent.includes("Done.")`);
		await browser.click("[data-composer] [contenteditable]");
		await browser.wait(`${INSERT} && ${COMPOSER}`);
		await press("ctrl+b");
		await browser.wait(NORMAL);

		// A new session is to be written in.
		await press("n");
		await browser.wait(`location.pathname.includes("~new") && ${COMPOSER}`);

		// A Pi's own texts, read as its file is saved.
		const file = { modeText: { normal: "", insert: "I" } };
		await writeFile(join(app.server.dataDir, "etiennecrb.kbd.json"), JSON.stringify(file));
		await browser.wait(`${SAYS} === "I"`);
		await press("ctrl+b");
		await browser.wait(`${NORMAL} && ${SAYS} === ""`);
		assert.equal(await browser.evaluate(AT_START), true);

		// A phone has no modes, and its Attach stays where it is.
		await browser.size(PHONE);
		await browser.wait(
			`matchMedia("(pointer: coarse)").matches && document.documentElement.dataset.kbdMode === undefined`,
		);
		await browser.wait(AT_START);
	} finally {
		await app.close();
	}
});

it("writes in a terminal in insert mode alone", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own terminals");
	const { browser, press, type } = app;
	try {
		await app.show(await app.session("Chat"));
		const before = await browser.evaluate<string>("location.pathname");
		await press("ctrl+enter");
		await browser.wait(`${TERMINAL} && ${INSERT}`);
		// Shown too: Pi opens it a moment after it made it.
		await browser.wait(`location.pathname !== ${JSON.stringify(before)}`);
		await browser.wait(`/[%$#]/.test(${SCREEN})`);

		// Its keys are its program's, Escape and Ctrl+L too; twice, the normal mode's is as well.
		await type("echo a-$((40+2))");
		await press("enter");
		await browser.wait(`${SCREEN}.includes("a-42")`);
		await press("ctrl+l");
		await browser.wait(`!${SCREEN}.includes("a-42")`);
		await type("cat -v");
		await press("enter");
		await delay(500);
		await press("escape");
		await press("ctrl+b");
		await browser.wait(`${NORMAL} && !${TERMINAL}`);
		await delay(700);
		assert.equal(
			await browser.evaluate(`${NORMAL} && !${TERMINAL}`),
			true,
			"the terminal doesn't take the focus back",
		);
		await press("q");
		await press("ctrl+b");
		await browser.wait(TERMINAL);
		await press("enter");
		await browser.wait(`${SCREEN}.includes("^[^B")`);

		// A second one, gone through, and ended.
		await press("ctrl+b", "ctrl+enter");
		const shown = `[...document.querySelectorAll("[data-terminals-item]")].findIndex((item) => item.matches("[data-current]"))`;
		const count = `document.querySelectorAll("[data-terminals-item]").length`;
		await browser.wait(`${count} === 2 && ${shown} === 1 && ${TERMINAL}`);
		await browser.wait(`/[%$#]/.test(${SCREEN})`);
		await press("ctrl+b", "ctrl+shift+k");
		await browser.wait(`${shown} === 0`);
		await press("ctrl+shift+k");
		await browser.wait(`${shown} === 1`);
		await delay(700);
		await press("shift+x");
		await browser.wait(`${count} === 1`);
		// A program runs in the first: Pi asks.
		await delay(700);
		await press("shift+x");
		await browser.wait(`document.querySelector('[role="dialog"], [role="alertdialog"]') !== null`);
		await press("escape");
		await browser.wait(`document.querySelector('[role="dialog"], [role="alertdialog"]') === null`);
		assert.equal(await browser.evaluate(count), 1);
	} finally {
		await app.close();
	}
});

it("has no modes until insert mode has a key", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [await copyPlugins(["kbd"])],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "no keys",
		},
		ctx,
	);
	try {
		await page.open("/?app=pi.coding.app");
		await page.browser.wait(COMPOSER);
		await delay(1000);
		assert.equal(await page.browser.evaluate(COMPOSER), true);
		assert.equal(await page.browser.evaluate(`${NORMAL} || ${INSERT}`), false);
	} finally {
		await page.close(ctx);
	}
});
