// The whole app in Chromium: the sidebar as a pane, a session by its number, and the one shown before. `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { COMPOSER, IN_SIDEBAR, NORMAL, openApp, TERMINAL } from "./app.ts";

const CHOSEN = `document.querySelector("[data-kbd-chosen]")?.dataset.codingRow`;

for (const plugins of [["kbd"], ["kbd", "t3-sidebar"]])
	it(`goes through the sidebar (${plugins.join(", ")})`, { skip: BROWSER_SKIP }, async () => {
		const app = await openApp(plugins, "its own terminals");
		const { browser, press } = app;
		try {
			for (const name of ["One", "Two", "Three"]) await app.session(name);
			await app.open("/?app=pi.coding.app");
			await browser.wait(`document.querySelectorAll("[data-coding-sidebar] [data-coding-row]").length === 3`);
			const rows = await browser.evaluate<WorkspaceId[]>(
				`[...document.querySelectorAll("[data-coding-sidebar] [data-coding-row]")].map((row) => row.dataset.codingRow)`,
			);
			const shows = (at: number) => `location.pathname.includes("${rows[at]}")`;
			/** Row `at` is focused and its session shown, also once that session had the time to take the focus. */
			const onRow = async (at: number) => {
				const there = `document.activeElement?.dataset.codingRow === "${rows[at]}" && ${shows(at)} && document.querySelector("[data-composer] [contenteditable]") !== null`;
				await browser.wait(there);
				await delay(700);
				assert.equal(await browser.evaluate(there), true, `row ${at} keeps the focus`);
			};

			// A click opens a session, in normal mode.
			await browser.click(`[data-coding-row="${rows[0]}"]`);
			await browser.wait(`${shows(0)} && document.querySelector("[data-composer] [contenteditable]") !== null`);
			await delay(700);
			assert.equal(await browser.evaluate(`${NORMAL} && !${COMPOSER}`), true);

			await press("ctrl+h");
			await onRow(0);
			await press("j");
			await onRow(1);
			await press("j");
			await onRow(2);
			await press("j");
			await onRow(2);
			await press("k");
			await onRow(1);
			await press("ctrl+j");
			await onRow(2);
			await press("ctrl+k");
			await onRow(1);
			await press("l");
			await browser.wait(`!${IN_SIDEBAR} && ${NORMAL}`);
			// The row is ringed also after a press of the mouse, whose focus a browser doesn't ring.
			await browser.click("[data-transcript-scroller]");
			await press("ctrl+h");
			await onRow(1);
			assert.equal(
				await browser.evaluate(`getComputedStyle(document.activeElement, "::after").outlineStyle`),
				"solid",
			);
			await press("l");
			await browser.wait(`!${IN_SIDEBAR} && ${NORMAL}`);
			// Back in the pane, J scrolls.
			await press("j");
			await delay(300);
			assert.equal(await browser.evaluate(shows(1)), true);

			// By its number.
			await press("3");
			await browser.wait(shows(2));
			await delay(700);

			// The ones shown before, in turn, while Ctrl is down: nothing opens until it is let go.
			await app.holdCtrl();
			await press("ctrl+tab");
			await browser.wait(`${CHOSEN} === "${rows[1]}"`);
			assert.equal(
				await browser.evaluate(
					`getComputedStyle(document.querySelector("[data-kbd-chosen]"), "::after").outlineStyle`,
				),
				"solid",
			);
			await press("ctrl+tab");
			await browser.wait(`${CHOSEN} === "${rows[0]}"`);
			await press("ctrl+shift+tab");
			await browser.wait(`${CHOSEN} === "${rows[1]}"`);
			assert.equal(await browser.evaluate(shows(2)), true);
			await app.letCtrlGo();
			await browser.wait(`${shows(1)} && ${CHOSEN} === undefined`);
			await delay(700);
			await app.holdCtrl();
			await press("ctrl+tab");
			await browser.wait(`${CHOSEN} === "${rows[2]}"`);
			await press("ctrl+escape");
			await browser.wait(`${CHOSEN} === undefined`);
			await app.letCtrlGo();
			await delay(300);
			assert.equal(await browser.evaluate(shows(1)), true);

			// From a terminal: its keys are its own until normal mode.
			await press("ctrl+enter");
			await browser.wait(TERMINAL);
			await press("ctrl+h");
			await delay(300);
			assert.equal(await browser.evaluate(TERMINAL), true);
			await press("ctrl+b", "ctrl+h");
			await browser.wait(`document.activeElement?.dataset.codingRow === "${rows[1]}"`);
			await press("l");
			await browser.wait(`!${IN_SIDEBAR}`);
			await delay(300);
			assert.equal(await browser.evaluate(`${NORMAL} && !${TERMINAL}`), true);

			// A settled session's shelf is folded: it unfolds while the session is chosen.
			if (plugins.includes("t3-sidebar")) {
				await press("shift+q");
				await browser.wait(
					`document.querySelector('[data-t3-fold="settled"] [data-coding-row="${rows[1]}"]') !== null`,
				);
				await press("1");
				await browser.wait(`!${shows(1)} && document.querySelector('[data-coding-row="${rows[1]}"]') === null`);
				await delay(700);
				const unfolded = `document.querySelector('[data-t3-fold="settled"] > button')?.ariaExpanded === "true"`;
				await app.holdCtrl();
				await press("ctrl+tab");
				await browser.wait(`${unfolded} && ${CHOSEN} === "${rows[1]}"`);
				await app.letCtrlGo();
				await browser.wait(`${shows(1)} && !(${unfolded})`);
			}

			// A menu's field keeps its keys.
			const inMenu = `document.activeElement?.closest("[data-command-menu]") != null`;
			await press("s");
			await browser.wait(inMenu);
			await press("ctrl+h");
			await delay(300);
			assert.equal(await browser.evaluate(inMenu), true);
		} finally {
			await app.close();
		}
	});
