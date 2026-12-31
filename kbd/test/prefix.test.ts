// The whole app in Chromium with keys given to the commands: Ctrl+B and a key, and Ctrl+H, J, K and L between panes.
// `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { endTerminals } from "../../test-support/end-terminals.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

const COMPOSER = `document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable`;
const TERMINAL = `document.activeElement?.matches("[data-terminal-input]") === true`;
const PENDING = `document.querySelector("[data-key-pending]") !== null`;
const SCREEN = `(document.querySelector("[data-terminal-screen]")?.textContent ?? "")`;
const PICKER = `document.activeElement?.matches('[data-t3-projects="pick"] input') === true`;
/** The picker lists what was typed, and nothing else. */
const FOUND = `document.querySelectorAll('[data-t3-projects="pick"] [data-t3-project]').length === 1`;
const TERMINALS = `document.querySelectorAll("[data-terminals-item]").length`;

it("runs commands by Ctrl+B and a key, from anywhere", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [await copyPlugins(["kbd", "t3-sidebar", "terminal-sessions"])],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "its own keys and terminals",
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
			"pi.layout.focus-up": ["ctrl+k"],
			"pi.layout.focus-down": ["ctrl+j"],
			"pi.terminals.new": ["ctrl+b enter"],
			"etienne.t3sidebar.new-session": ["ctrl+b n"],
			"etienne.terminal-sessions.new": ["ctrl+b t"],
		});
		const by = { kind: "person", person: page.as.person } as const;
		const project = await store.makeWorkspace(
			{
				workspace: store.pi,
				kind: Project.name,
				name: "Lighthouse",
				input: { folder: server.home, model: null },
				by,
			},
			ctx,
		);
		made.push(project);
		const session = await store.makeWorkspace(
			{ workspace: project, kind: SessionWorkspace.name, name: "Chat", input: { model: null }, by },
			ctx,
		);
		const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0, text?: string) => {
			const press = { key: name, code, windowsVirtualKeyCode, modifiers };
			await browser.call("Input.dispatchKeyEvent", {
				type: text === undefined ? "rawKeyDown" : "keyDown",
				...press,
				...(text === undefined ? {} : { text }),
			});
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		};
		const ctrl = (letter: string) => key(letter, `Key${letter.toUpperCase()}`, letter.toUpperCase().charCodeAt(0), 2);
		const plain = (letter: string) =>
			key(letter, `Key${letter.toUpperCase()}`, letter.toUpperCase().charCodeAt(0), 0, letter);
		const enter = () => key("Enter", "Enter", 13, 0, "\r");
		const prefix = async () => {
			await ctrl("b");
			await browser.wait(PENDING);
		};

		const at = `/w/${store.pi}/${project}/${session}?app=pi.coding.app`;
		await page.open(at);
		await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 1`);
		await delay(1000);
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "draft" });

		// A key bound to nothing does nothing, and the next one is typed.
		await prefix();
		await plain("x");
		await browser.wait(`!(${PENDING})`);
		await plain("s");
		await browser.wait(`document.activeElement.textContent.includes("drafts")`);

		// Enter opens a terminal, the draft not sent.
		await prefix();
		await enter();
		await browser.wait(TERMINAL);
		assert.equal(
			await browser.evaluate(`document.querySelector("[data-composer]").textContent.includes("drafts")`),
			true,
		);

		// Between the panes.
		await ctrl("k");
		await browser.wait(COMPOSER);
		await ctrl("j");
		await browser.wait(TERMINAL);

		// From the terminal: a second one; and Ctrl+B twice is its program's (cat shows ^B).
		await prefix();
		await enter();
		await browser.wait(`${TERMINALS} === 2`);
		await browser.wait(TERMINAL);
		await browser.wait(`/[%$#]/.test(${SCREEN})`);
		await browser.call("Input.insertText", { text: "cat -v" });
		await enter();
		await delay(500);
		await prefix();
		await ctrl("b");
		await enter();
		await browser.wait(`${SCREEN}.includes("^B")`);

		// From the sidebar, a third.
		const before = await browser.evaluate<string>("location.pathname");
		await ctrl("h");
		await browser.wait(`document.activeElement?.closest("[data-coding-sidebar]") != null`);
		await prefix();
		await enter();
		await browser.wait(`${TERMINALS} === 3`);
		// Shown too: Pi opens it a moment after it made it, over whatever screen was gone to meanwhile.
		await browser.wait(`location.pathname !== ${JSON.stringify(before)}`);
		await browser.wait(TERMINAL);

		// n and t ask for the project, by its name.
		await prefix();
		await plain("n");
		await browser.wait(PICKER);
		await browser.call("Input.insertText", { text: "ligh" });
		await browser.wait(FOUND);
		await enter();
		await browser.wait(`location.href.includes("~new/${project}")`);
		await browser.wait(COMPOSER);
		await prefix();
		await plain("t");
		await browser.wait(PICKER);
		await browser.call("Input.insertText", { text: "ligh" });
		await browser.wait(FOUND);
		await enter();
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 2`);
		await browser.wait(TERMINAL);
	} finally {
		await endTerminals(store, made, ctx);
		await page.close(ctx);
	}
});
