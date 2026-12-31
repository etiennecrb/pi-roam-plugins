// The whole app in Chromium: a session with a terminal below its chat. `npm run test:browser`.

import assert from "node:assert/strict";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { endTerminals } from "../../test-support/end-terminals.ts";

// A copy without node_modules: a build takes no file of Pi Roam's from inside the plugin's own root.
const PLUGIN = join(await mkdtemp(join(tmpdir(), "kbd-")), "kbd");
await cp(join(import.meta.dirname, ".."), PLUGIN, {
	recursive: true,
	filter: (path) =>
		!/\/(node_modules|test|package(-lock)?\.json)(\/|$)/.test(path.slice(import.meta.dirname.length - 5)),
});

const COMPOSER = `document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable`;
const TERMINAL = `document.activeElement?.closest("[data-terminals-pane]") != null`;

it("focuses the composer when a key focuses the chat's pane", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own terminals" },
		ctx,
	);
	const { browser, server } = page;
	const store = await thingsStore(server.host, ctx);
	const made: WorkspaceId[] = [];
	try {
		const by = { kind: "person", person: page.as.person } as const;
		const session = await store.makeWorkspace(
			{ workspace: store.pi, kind: SessionWorkspace.name, name: "Chat", input: { model: null }, by },
			ctx,
		);
		made.push(session);
		const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
		const mod = mac ? 4 : 2;
		const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
			const press = { key: name, code, windowsVirtualKeyCode, modifiers };
			await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		};
		const focusPane = async (side: "Up" | "Down") => {
			await key(";", "Semicolon", 186, mod);
			await key(`Arrow${side}`, `Arrow${side}`, side === "Up" ? 38 : 40);
		};

		await page.open(`/w/${store.pi}/${session}?app=pi.coding.app`);
		await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "one two" });
		await key("ArrowLeft", "ArrowLeft", 37);
		await key("T", "KeyT", 84, mod + 8);
		await browser.wait(TERMINAL);

		await focusPane("Up");
		await browser.wait(COMPOSER);
		// The caret is where it was.
		await browser.call("Input.insertText", { text: "X" });
		await browser.wait(`document.activeElement.textContent.includes("one twXo")`);

		await focusPane("Down");
		await browser.wait(TERMINAL);

		// A press on the conversation leaves the focus there.
		const body = `document.querySelector("[data-composer]").closest("[data-pane-body]")`;
		const at = await browser.evaluate<{ x: number; y: number }>(
			`(() => { const r = ${body}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 120 }; })()`,
		);
		for (const type of ["mousePressed", "mouseReleased"])
			await browser.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
		await browser.wait(`document.activeElement?.matches("[data-transcript-scroller]") === true`);
		assert.equal(await browser.evaluate(COMPOSER), false);
	} finally {
		await endTerminals(store, made, ctx);
		await page.close(ctx);
	}
});
