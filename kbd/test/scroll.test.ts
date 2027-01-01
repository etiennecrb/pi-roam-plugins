// The whole app in Chromium: keys scrolling a chat and a terminal, and a message sent. `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { COMPOSER, IN_SIDEBAR, NORMAL, openApp, SCREEN, TERMINAL } from "./app.ts";

const LONG = Array.from({ length: 150 }, (_, at) => `Paragraph ${at + 1} of a long answer.`).join("\n\n");
/** Pixels between what the chat shows and its end. */
const BELOW = `(() => { const s = document.querySelector("[data-transcript-scroller]"); const end = s.scrollTop < 0 || s.dataset.reversed !== undefined ? 0 : s.scrollHeight - s.clientHeight; return Math.round(end - s.scrollTop); })()`;
const ANSWERS = `(document.querySelector("[data-transcript-scroller]").textContent.split("Paragraph 150 of").length - 1)`;
const framed = (pane: string) =>
	`getComputedStyle(document.querySelector('${pane}').closest("[data-pane-group]"), "::after").borderTopWidth === "2px"`;

it("scrolls the pane in use", { skip: BROWSER_SKIP }, async () => {
	const app = await openApp(["kbd"], "its own terminals", [LONG]);
	const { browser, press, type } = app;
	try {
		await app.show(await app.session("Chat"));
		await press("i");
		await browser.wait(COMPOSER);
		await type("Go");
		await press("enter");
		await browser.wait(`${ANSWERS} === 1 && ${BELOW} < 3 && ${NORMAL}`);
		assert.equal(await browser.evaluate(framed("[data-composer]")), false, "a pane alone has no frame");

		const half = await browser.evaluate<number>(
			`document.querySelector("[data-transcript-scroller]").clientHeight / 2`,
		);
		const near = (at: number) => browser.wait(`Math.abs(${BELOW} - ${at}) < 40`);
		await press("u");
		await near(half);
		await press("u");
		await near(2 * half);
		await press("d");
		await near(half);
		await press("j");
		await near(half - 66);
		await press("k", "k");
		await near(half + 66);
		await press("g", "g");
		await browser.wait(`${BELOW} > ${4 * half}`);
		await press("shift+g");
		await browser.wait(`${BELOW} < 3`);

		// A message sent while reading further up: the chat goes to its end, and follows the answer.
		await press("u", "u");
		await near(2 * half);
		await press("i");
		await browser.wait(COMPOSER);
		await type("Again");
		await press("enter");
		await browser.wait(`${ANSWERS} === 2 && ${BELOW} < 3`);

		// A terminal: what its first and last rows say.
		await press("ctrl+enter");
		await browser.wait(TERMINAL);
		await browser.wait(framed("[data-terminal-screen]"));
		assert.equal(await browser.evaluate(framed("[data-composer]")), false);
		await browser.wait(`/[%$#]/.test(${SCREEN})`);
		await type("seq -f 'line-%g.' 1 300");
		await press("enter");
		const says = (text: string) => `${SCREEN}.includes("${text}")`;
		await browser.wait(says("line-300."));
		await press("ctrl+b");
		await browser.wait(NORMAL);
		await press("u");
		await browser.wait(`!${says("line-300.")}`);
		await press("g", "g");
		await browser.wait(says("line-1."));
		await press("shift+g");
		await browser.wait(says("line-300."));

		// From the sidebar, whose row then has the mark instead of the pane.
		await press("ctrl+h");
		await browser.wait(IN_SIDEBAR);
		assert.equal(await browser.evaluate(framed("[data-terminal-screen]")), false);
		await press("g", "g");
		await browser.wait(says("line-1."));
	} finally {
		await app.close();
	}
});
