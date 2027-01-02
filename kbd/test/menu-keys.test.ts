// The whole app in Chromium: Ctrl+N and Ctrl+P in the command menu, the project picker and a dropdown, and not elsewhere.
// `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

const COMPOSER = `document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable`;
/** The choice Enter takes, of a list whose field has the focus. */
const CHOICE = `(document.activeElement?.getAttribute("aria-activedescendant") ?? "")`;
/** The item focused in a menu. */
const ITEM = `[...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].indexOf(document.activeElement)`;

it("moves in menus with Ctrl+N and Ctrl+P", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [await copyPlugins(["kbd", "sidebar"])],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "its own projects",
		},
		ctx,
	);
	const { browser, server } = page;
	try {
		await giveKeys(server, {
			"etiennecrb.kbd.next-choice": ["ctrl+n"],
			"etiennecrb.kbd.previous-choice": ["ctrl+p"],
			"etiennecrb.sidebar.new-session": ["mod+shift+o"],
		});
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: server.home, model: null };
		const project = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Lighthouse", input, by },
			ctx,
		);
		const session = await store.makeWorkspace(
			{ workspace: project, kind: SessionWorkspace.name, name: "Chat", input: { model: null }, by },
			ctx,
		);
		const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
			const press = { key: name, code, windowsVirtualKeyCode, modifiers };
			await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		};
		const next = () => key("n", "KeyN", 78, 2);
		const previous = () => key("p", "KeyP", 80, 2);
		const mod = (await browser.evaluate<boolean>("/Mac/.test(navigator.platform)")) ? 4 : 2;
		/** Down the list open in the focused field, and back up. */
		const moves = async () => {
			await browser.wait(`${CHOICE} !== ""`);
			const first = await browser.evaluate<string>(CHOICE);
			await next();
			await browser.wait(`${CHOICE} !== "" && ${CHOICE} !== ${JSON.stringify(first)}`);
			await previous();
			await browser.wait(`${CHOICE} === ${JSON.stringify(first)}`);
		};

		await page.open(`/w/${store.pi}/${project}/${session}?app=pi.coding.app`);
		await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 1`);
		await delay(1000);

		// In a text they move no focus and write nothing.
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "draft" });
		await next();
		await previous();
		await browser.wait(COMPOSER);
		assert.equal(await browser.evaluate(`document.activeElement.textContent.includes("draft")`), true);

		// The command menu.
		await key("K", "KeyK", 75, mod + 8);
		if (mod === 4) await key("k", "KeyK", 75, mod);
		await browser.wait(`document.activeElement?.closest("[data-command-menu]") != null`);
		await moves();
		await key("Escape", "Escape", 27);
		await browser.wait(`document.querySelector("[data-command-menu]") === null`);

		// The project a new session asks for.
		await key("O", "KeyO", 79, mod + 8);
		await browser.wait(`document.activeElement?.matches('[data-t3-projects="pick"] input') === true`);
		await moves();
		await key("Escape", "Escape", 27);
		await browser.wait(`document.querySelector("[data-t3-projects]") === null`);

		// A menu whose items have the focus themselves.
		const { x, y } = await browser.box("[data-t3-session]");
		const point = { x: x + 40, y: y + 10, button: "right", clickCount: 1 };
		await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
		await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
		await browser.settled('[role="menu"]');
		await browser.wait(`document.activeElement?.closest('[role="menu"]') != null`);
		await next();
		await browser.wait(`${ITEM} >= 0`);
		const at = await browser.evaluate<number>(ITEM);
		await next();
		await browser.wait(`${ITEM} > ${at}`);
		await previous();
		await browser.wait(`${ITEM} === ${at}`);
	} finally {
		await page.close(ctx);
	}
});
