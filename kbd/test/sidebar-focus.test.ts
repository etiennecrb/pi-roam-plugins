// The whole app in Chromium: Ctrl+H, J, K and L between the sidebar, a chat and a terminal. `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { endTerminals } from "../../test-support/end-terminals.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

const COMPOSER = `document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable`;
const TERMINAL = `document.activeElement?.closest("[data-terminals-pane]") != null`;

for (const plugins of [["kbd"], ["kbd", "t3-sidebar"]])
	it(`moves with Ctrl+H, J, K and L through the sidebar (${plugins.join(", ")})`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{
				plugins: [await copyPlugins(plugins)],
				as: owner,
				viewport: DESKTOP,
				colorScheme: "dark",
				ownServer: "its own terminals",
			},
			ctx,
		);
		const { browser, server } = page;
		const store = await thingsStore(server.host, ctx);
		const made: WorkspaceId[] = [];
		try {
			await giveKeys(server, {
				"etienne.kbd.focus-sidebar": ["ctrl+h", "ctrl+left"],
				"etienne.kbd.leave-sidebar": ["ctrl+l", "ctrl+right"],
				"etienne.kbd.next-row": ["ctrl+j", "ctrl+down"],
				"etienne.kbd.previous-row": ["ctrl+k", "ctrl+up"],
				"etienne.t3sidebar.settle-session": ["mod+shift+s"],
			});
			const by = { kind: "person", person: page.as.person } as const;
			for (const name of ["One", "Two", "Three"])
				made.push(
					await store.makeWorkspace(
						{ workspace: store.pi, kind: SessionWorkspace.name, name, input: { model: null }, by },
						ctx,
					),
				);
			const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
				const press = { key: name, code, windowsVirtualKeyCode, modifiers };
				await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
				await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
			};
			const ctrl = (side: "Left" | "Up" | "Right" | "Down") =>
				key(`Arrow${side}`, `Arrow${side}`, { Left: 37, Up: 38, Right: 39, Down: 40 }[side], 2);

			await page.open("/?app=pi.coding.app");
			await browser.wait(`document.querySelectorAll("[data-coding-sidebar] [data-coding-row]").length === 3`);
			const rows = await browser.evaluate<string[]>(
				`[...document.querySelectorAll("[data-coding-sidebar] [data-coding-row]")].map((row) => row.dataset.codingRow)`,
			);
			/** Row `at` is focused and its session shown, also once that session had the time to take the focus. */
			const onRow = async (at: number) => {
				const there = `document.activeElement?.dataset.codingRow === "${rows[at]}" && location.pathname.includes("${rows[at]}") && document.querySelector("[data-composer] [contenteditable]") !== null`;
				await browser.wait(there);
				await delay(700);
				assert.equal(await browser.evaluate(there), true, `row ${at} keeps the focus`);
			};

			// From the start screen, then down the list and back up.
			await browser.wait(COMPOSER);
			await ctrl("Left");
			await browser.wait(`document.activeElement?.dataset.codingRow === "${rows[0]}"`);
			await ctrl("Right");
			await browser.wait(COMPOSER);
			await browser.click(`[data-coding-row="${rows[0]}"]`);
			await browser.wait(`location.pathname.includes("${rows[0]}")`);
			await browser.wait(COMPOSER);
			await ctrl("Left");
			await onRow(0);
			await ctrl("Down");
			await onRow(1);
			await ctrl("Down");
			await onRow(2);
			await ctrl("Down");
			await onRow(2);
			await ctrl("Up");
			await onRow(1);

			// Back in the chat, Ctrl+Down is no longer the sidebar's.
			await ctrl("Right");
			await browser.wait(COMPOSER);
			await ctrl("Down");
			await delay(300);
			assert.equal(await browser.evaluate(`location.pathname.includes("${rows[1]}")`), true);

			// The letters do as the arrows, and touch no text where they move nowhere.
			const letter = (code: "KeyH" | "KeyJ" | "KeyK" | "KeyL") =>
				key(code.slice(3).toLowerCase(), code, code.charCodeAt(3), 2);
			await browser.call("Input.insertText", { text: "ok" });
			await browser.wait(`document.activeElement.textContent.includes("ok")`);
			await key("ArrowLeft", "ArrowLeft", 37);
			// Off a Mac, Ctrl+K is the command menu's too, which opens where there is no pane above.
			for (const code of ["KeyJ", "KeyL"] as const) await letter(code);
			await browser.wait(COMPOSER);
			assert.equal(await browser.evaluate(`document.activeElement.textContent.includes("ok")`), true);
			await letter("KeyH");
			await onRow(1);
			await letter("KeyJ");
			await onRow(2);
			await letter("KeyK");
			await onRow(1);
			await letter("KeyL");
			await browser.wait(COMPOSER);

			// The row is ringed and the pane's line gone, also after a press of the mouse, whose focus a browser doesn't ring.
			const ringed = `getComputedStyle(document.activeElement, "::after").outlineStyle === "solid"`;
			const line = `getComputedStyle(document.querySelector("[data-coding-area] [data-active]"), "::before").borderBlockStartColor`;
			const lit = await browser.evaluate<string>(line);
			await browser.click("[data-transcript-scroller]");
			await letter("KeyH");
			await onRow(1);
			assert.equal(await browser.evaluate(ringed), true);
			assert.notEqual(await browser.evaluate(line), lit);
			await letter("KeyL");
			await browser.wait(COMPOSER);
			assert.equal(await browser.evaluate(line), lit);

			// From a terminal, and back to it.
			const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
			await key("T", "KeyT", 84, (mac ? 4 : 2) + 8);
			await browser.wait(TERMINAL);
			await ctrl("Left");
			await browser.wait(`document.activeElement?.dataset.codingRow === "${rows[1]}"`);
			await ctrl("Right");
			await browser.wait(TERMINAL);

			// Its letters leave it as well; Ctrl+J at its end runs nothing, and Ctrl+L, with no pane at the right, clears it.
			const screen = `document.querySelector("[data-terminal-screen]").textContent`;
			await browser.wait(`/[%$#]/.test(${screen})`);
			await browser.call("Input.insertText", { text: "echo a-$((40+2))" });
			await browser.wait(`${screen}.includes("40+2")`);
			await letter("KeyJ");
			await delay(400);
			assert.equal(await browser.evaluate(`${screen}.includes("a-42")`), false);
			await key("Enter", "Enter", 13);
			await browser.wait(`${screen}.includes("a-42")`);
			await letter("KeyL");
			await browser.wait(`!${screen}.includes("a-42")`);
			await letter("KeyH");
			await browser.wait(`document.activeElement?.dataset.codingRow === "${rows[1]}"`);
			await letter("KeyL");
			await browser.wait(TERMINAL);

			// A session showing a terminal doesn't take the focus either.
			await ctrl("Left");
			await ctrl("Up");
			await onRow(0);
			await ctrl("Down");
			await onRow(1);

			// A settled session's shelf is folded, yet the sidebar focuses it while it is the one shown.
			if (plugins.includes("t3-sidebar")) {
				await ctrl("Right");
				await browser.wait(COMPOSER);
				await key("S", "KeyS", 83, (mac ? 4 : 2) + 8);
				await browser.wait(
					`document.querySelector('[data-t3-fold="settled"] [data-coding-row="${rows[1]}"]') !== null`,
				);
				await ctrl("Left");
				await browser.wait(`document.activeElement?.dataset.codingRow === "${rows[1]}"`);
			}

			// The command menu's field keeps its keys.
			// Off a Mac its Ctrl+K is taken for the move, and Ctrl+Shift+K left.
			await key("k", "KeyK", 75, mac ? 4 : 2 + 8);
			await browser.wait(`document.activeElement?.closest('[data-command-scope="overlay"]') != null`);
			await ctrl("Left");
			await delay(200);
			assert.equal(
				await browser.evaluate(`document.activeElement?.closest('[data-command-scope="overlay"]') != null`),
				true,
			);
		} finally {
			await endTerminals(store, made, ctx);
			await page.close(ctx);
		}
	});
