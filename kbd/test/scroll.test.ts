// The whole app in Chromium: keys scrolling a chat and a terminal, and the frame of the pane in use. `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { endTerminals } from "../../test-support/end-terminals.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

const LONG = Array.from({ length: 150 }, (_, at) => `Paragraph ${at + 1} of a long answer.`).join("\n\n");
const COMPOSER = `document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable`;
const TERMINAL = `document.activeElement?.matches("[data-terminal-input]") === true`;
/** Pixels between what the chat shows and its end. */
const BELOW = `(() => { const s = document.querySelector("[data-transcript-scroller]"); const end = s.scrollTop < 0 || s.dataset.reversed !== undefined ? 0 : s.scrollHeight - s.clientHeight; return Math.round(end - s.scrollTop); })()`;
const framed = (pane: string) =>
	`getComputedStyle(document.querySelector('${pane}').closest("[data-pane-group]"), "::after").borderTopWidth === "2px"`;

it("scrolls the pane in use, the focus staying in the text", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [await copyPlugins(["kbd"]), TEST_MODEL_PROVIDER],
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
			"etienne.kbd.prefix": ["ctrl+b"],
			"etienne.kbd.focus-sidebar": ["ctrl+h"],
			"etienne.kbd.scroll-half-down": ["ctrl+d"],
			"etienne.kbd.scroll-half-up": ["ctrl+u", "ctrl+shift+u"],
			"etienne.kbd.scroll-down": ["ctrl+shift+j"],
			"etienne.kbd.scroll-top": ["ctrl+g", "ctrl+b g"],
			"etienne.kbd.scroll-bottom": ["ctrl+shift+g"],
		});
		const by = { kind: "person", person: page.as.person } as const;
		const provider = await testModelProvider(server, { workspace: store.pi, by: page.as, script: [LONG] }, ctx);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const session = await store.makeWorkspace(
			{ workspace: store.pi, kind: SessionWorkspace.name, name: "Chat", input: { model }, by },
			ctx,
		);
		made.push(session);
		const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
			const press = { key: name, code, windowsVirtualKeyCode, modifiers };
			await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		};
		const ctrl = (letter: "b" | "d" | "u" | "g" | "h" | "j", shift = false) =>
			key(
				shift ? letter.toUpperCase() : letter,
				`Key${letter.toUpperCase()}`,
				letter.toUpperCase().charCodeAt(0),
				shift ? 10 : 2,
			);

		await page.open(`/w/${store.pi}/${session}?app=pi.coding.app`);
		await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "Go" });
		await key("Enter", "Enter", 13);
		await browser.wait(`document.body.textContent.includes("Paragraph 150 of")`);
		await browser.wait(`${BELOW} < 3`);
		assert.equal(await browser.evaluate(framed("[data-composer]")), false, "a pane alone has no frame");

		await browser.call("Input.insertText", { text: "half a sen" });
		const half = await browser.evaluate<number>(
			`document.querySelector("[data-transcript-scroller]").clientHeight / 2`,
		);
		const near = (at: number) => browser.wait(`Math.abs(${BELOW} - ${at}) < 40`);
		await ctrl("u");
		await near(half);
		await ctrl("u");
		await near(2 * half);
		await ctrl("d");
		await near(half);
		await ctrl("j", true);
		await near(half - 66);
		await ctrl("g");
		await browser.wait(`${BELOW} > ${4 * half}`);
		await ctrl("g", true);
		await browser.wait(`${BELOW} < 3`);
		// Nothing was typed, and the sentence goes on.
		await browser.call("Input.insertText", { text: "tence" });
		await browser.wait(COMPOSER);
		await browser.wait(`document.activeElement.textContent.includes("half a sentence")`);

		// Opened within a scroll, a terminal has Pi put the chat back where it was, after a wheel's too.
		await delay(400);
		// A terminal: what its first and last rows say.
		const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
		await key("T", "KeyT", 84, (mac ? 4 : 2) + 8);
		await browser.wait(TERMINAL);
		await browser.wait(framed("[data-terminal-screen]"));
		assert.equal(await browser.evaluate(framed("[data-composer]")), false);
		await browser.wait(`/[%$#]/.test(document.querySelector("[data-terminal-screen]").textContent)`);
		await browser.call("Input.insertText", { text: "seq -f 'line-%g.' 1 300" });
		await key("Enter", "Enter", 13);
		const says = (text: string) => `document.querySelector("[data-terminal-screen]").textContent.includes("${text}")`;
		await browser.wait(says("line-300."));
		// Its program keeps Ctrl+U, which clears what was typed.
		await browser.call("Input.insertText", { text: "unsent" });
		await browser.wait(says("unsent"));
		await ctrl("u");
		await browser.wait(`!${says("unsent")}`);
		assert.equal(await browser.evaluate(says("line-300.")), true);
		await ctrl("u", true);
		await browser.wait(`!${says("line-300.")}`);
		await ctrl("b");
		await browser.wait(`document.querySelector("[data-key-pending]") !== null`);
		await key("g", "KeyG", 71);
		await browser.wait(says("line-1."));
		await ctrl("g", true);
		await browser.wait(says("line-300."));
		await browser.wait(TERMINAL);

		// From the sidebar, whose row then has the mark instead of the pane.
		await ctrl("h");
		await browser.wait(`document.activeElement?.closest("[data-coding-sidebar]") != null`);
		assert.equal(await browser.evaluate(framed("[data-terminal-screen]")), false);
		await ctrl("g");
		await browser.wait(says("line-1."));
	} finally {
		await endTerminals(store, made, ctx);
		await page.close(ctx);
	}
});
