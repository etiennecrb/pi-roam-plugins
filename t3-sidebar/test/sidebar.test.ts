// The whole app in Chromium with the sidebar in it, over a real Pi with projects and sessions made in its store.
// `npm run test:browser`; screenshots go to PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { EpochMs, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

const PLUGIN = await copyPlugins(["t3-sidebar"]);
const _WITH_TERMINALS = await copyPlugins(["t3-sidebar", "terminal-sessions"]);
const MINUTE = 60_000;
const KEYS = {
	"etienne.t3sidebar.new-session": ["mod+shift+o"],
	"etienne.t3sidebar.settle-session": ["mod+shift+s"],
	"etienne.t3sidebar.jump": [{ key: "mod+1", args: 1 }],
};

for (const scheme of ["dark", "light"] as const)
	it(`is T3 Code's sidebar over Pi's sessions (${scheme})`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: scheme, ownServer: "facts live in memory" },
			ctx,
		);
		const { browser, server } = page;
		try {
			await giveKeys(server, KEYS);
			const store = await thingsStore(server.host, ctx);
			const by = { kind: "person", person: page.as.person } as const;
			const project = (name: string) =>
				store.makeWorkspace(
					{ workspace: store.pi, kind: Project.name, name, input: { folder: server.home, model: null }, by },
					ctx,
				);
			const session = async (
				workspace: WorkspaceId,
				name: string,
				ago: number,
				attention: "none" | "working" | "failed" = "none",
			) => {
				const id = await store.makeWorkspace(
					{ workspace, kind: SessionWorkspace.name, name, input: { model: null }, by },
					ctx,
				);
				const at = (Date.now() - ago * MINUTE) as EpochMs;
				const run = attention === "working" ? "busy" : attention === "failed" ? "failed" : "idle";
				const summary = { run, busy: run === "busy" ? 1 : 0, answeredAt: 0, main: ROOT_MAIN };
				await store.setFacts(
					{ row: id, kind: SessionWorkspace.name, touchedAt: at, attention, summary } as never,
					ctx,
				);
				return id;
			};
			const shop = await project("Webshop");
			const recipes = await project("Recipes");
			const models = await project("image-models");
			await project("Notes");
			const basket = await session(shop, "Fix the basket total rounding", 4);
			await session(shop, "Investigate slow catalogue import on staging", 65, "failed");
			await session(recipes, "Draft the release notes", 26 * 60);
			await session(models, "Compare two image models", 7, "working");
			const loose = await session(store.pi, "What is my default model", 12);

			await page.open("/?app=pi.coding.app");
			const row = (id: string) => `[data-t3-session="${id}"]`;
			const shelf = (id: string, name: string) =>
				browser.wait(`document.querySelector('${row(id)}[data-t3-shelf="${name}"]') !== null`);
			await shelf(basket, "active");
			await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 5`);
			// The Terminal sessions plugin is off here.
			assert.ok(await browser.evaluate(`document.querySelector('[data-t3-head="terminal"]') === null`));
			await browser.screenshot(join(SHOTS, `t3-${scheme}.png`));
			// The shelves stand at the bottom, right above the foot.
			const foot = await browser.box("[data-coding-rail-foot]");
			const last = await browser.box('[data-t3-fold="working"]');
			assert.ok(foot.y - (last.y + last.height) < 40, "the last shelf ends at the foot");

			// A session opens, and its card is the selected one.
			await browser.click(`${row(basket)} a`);
			await browser.wait(`document.querySelector('${row(basket)} [aria-current="page"]') !== null`);

			// Settle takes it to the Settled shelf, which starts folded; Un-settle brings it back.
			const press = (label: string) =>
				`(() => { const b = document.querySelector('${row(loose)} button[data-t3-act="${label}"]'); b?.click(); return b !== null; })()`;
			await browser.wait(press("settle"));
			await browser.wait(`document.querySelector('${row(loose)}') === null`);
			await browser.click('[data-t3-fold="settled"] > button');
			await shelf(loose, "settled");
			await browser.screenshot(join(SHOTS, `t3-${scheme}-settled.png`));
			await browser.wait(press("unsettle"));
			await shelf(loose, "active");

			// The menu, with Pi's own items; Pin takes it to the top.
			const box = await browser.box(row(loose));
			const point = { x: box.x + 60, y: box.y + 20, button: "right", clickCount: 1 };
			await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
			await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
			await browser.wait(`document.querySelector('[data-t3-action="pi.coding.archive"]') !== null`);
			await browser.settled("[data-t3-menu]");
			await browser.screenshot(join(SHOTS, `t3-${scheme}-menu.png`));
			await browser.click('[data-t3-menu] [role="menuitem"]');
			await browser.wait(`document.querySelector("[data-t3-session]")?.dataset.t3Session === "${loose}"`);

			// The project filter.
			await browser.click('[data-t3-head="projects"]');
			await browser.settled("[data-t3-projects]");
			await browser.screenshot(join(SHOTS, `t3-${scheme}-projects.png`));
			await browser.click(`[data-t3-project="${shop}"]`);
			await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 2`);
			// New session then starts in that project at once.
			await browser.click('[data-t3-head="new"]');
			await browser.wait(`location.href.includes("~new/${shop}")`);
			await browser.click('[data-t3-head="projects"]');
			await browser.click('[data-t3-project="all"]');
			await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 5`);
			// With no filter it asks which project.
			await browser.click('[data-t3-head="new"]');
			await browser.click(`[data-t3-projects="pick"] [data-t3-project="${recipes}"]`);
			await browser.wait(`location.href.includes("~new/${recipes}")`);

			// Hovering a card swaps its time for the controls; a snooze takes it to the Snoozed shelf.
			const over = await browser.box(row(basket));
			await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: over.x + 40, y: over.y + 20 });
			await browser.screenshot(join(SHOTS, `t3-${scheme}-hover.png`));
			await browser.click(`${row(basket)} button[aria-haspopup="menu"]`);
			await browser.settled("[data-t3-snooze]");
			await browser.screenshot(join(SHOTS, `t3-${scheme}-snooze.png`));
			await browser.click('[data-t3-snooze] [role="menuitem"]');
			await browser.wait(`document.querySelector('[data-t3-fold="snoozed"]') !== null`);
			await browser.click('[data-t3-fold="snoozed"] > button');
			await shelf(basket, "snoozed");

			// Cmd (Ctrl off a Mac) held shows the numbers; with 1 it opens the first session, with Shift+S settles it.
			const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
			const [name, modifier] = mac ? ["Meta", 4] : ["Control", 2];
			const key = (type: string, args: object) => browser.call("Input.dispatchKeyEvent", { type, ...args });
			await key("rawKeyDown", { key: name, code: `${name}Left`, modifiers: modifier });
			await browser.wait(`document.querySelectorAll("[data-t3-session] kbd").length === 5`);
			await browser.screenshot(join(SHOTS, `t3-${scheme}-keys.png`));
			const digit = { key: "1", code: "Digit1", windowsVirtualKeyCode: 49, modifiers: modifier };
			await key("rawKeyDown", digit);
			await key("keyUp", digit);
			await browser.wait(`document.querySelector('${row(loose)} [aria-current="page"]') !== null`);
			const letter = { key: "S", code: "KeyS", windowsVirtualKeyCode: 83, modifiers: modifier + 8 };
			await key("rawKeyDown", letter);
			await key("keyUp", letter);
			await key("keyUp", { key: name, code: `${name}Left` });
			await shelf(loose, "settled");

			// A double click renames in place.
			const renamed = `document.querySelector('${row(loose)} a')`;
			await browser.evaluate(
				`${renamed}.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }))`,
			);
			await browser.type(`${row(loose)} input`, "Default model");
			await browser.enter();
			await browser.wait(`${renamed}?.textContent.includes("Default model")`);

			// Search finds by name and by project.
			await browser.type("[data-t3-search]", "image");
			await browser.wait(`document.querySelectorAll("[data-t3-found] [data-t3-session]").length === 1`);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(ctx);
		}
	});

it("fills a phone's drawer", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins: [PLUGIN], as: owner, viewport: PHONE, colorScheme: "dark" }, ctx);
	try {
		await page.open("/?app=pi.coding.app");
		await page.browser.click("[data-coding-rail-open]");
		await page.browser.settled("[data-coding-drawer]");
		await page.browser.screenshot(join(SHOTS, "t3-phone.png"));

		// No key opens the command menu there: a row does, the drawer closing first, and the menu stays.
		const { browser } = page;
		const size = "parseFloat(getComputedStyle(document.documentElement).fontSize)";
		const before = await browser.evaluate(size);
		await browser.click("[data-t3-command-menu] [data-command-menu-button]");
		await browser.wait(`document.querySelector("[data-coding-drawer]") === null`);
		const menu = '[role="dialog"]:has([data-command-close])';
		await browser.wait(`document.querySelector('${menu}') !== null`);
		await browser.settled(menu);
		await browser.screenshot(join(SHOTS, "t3-phone-menu.png"));
		// It is the whole menu, commands of the page included: Pi's own Bigger text, to see one work.
		// By its English name, as the menu's rows carry no command id; the test's browser is in English.
		await browser.type(`${menu} input`, "Bigger text");
		await browser.wait(`document.querySelector('[data-command-row="Bigger text"]') !== null`);
		await browser.click('[data-command-row="Bigger text"]');
		await browser.wait(`${size} > ${before}`);
		// The drawer opens again, at that size.
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.screenshot(join(SHOTS, "t3-phone-bigger.png"));
		assert.deepEqual(page.browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("keeps the session open in sight and gives the focus on to what a pick starts", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, ownServer: "facts live in memory" },
		ctx,
	);
	const { browser, server } = page;
	try {
		await giveKeys(server, KEYS);
		const store = await thingsStore(server.host, ctx);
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
		const session = (name: string) =>
			store.makeWorkspace(
				{ workspace: project, kind: SessionWorkspace.name, name, input: { model: null }, by },
				ctx,
			);
		const [first, second] = [await session("First"), await session("Second")];
		const mac = await browser.evaluate<boolean>("/Mac/.test(navigator.platform)");
		const key = async (name: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
			const press = { key: name, code, windowsVirtualKeyCode, modifiers };
			await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		};
		const command = (letter: string) => key(letter, `Key${letter}`, letter.charCodeAt(0), (mac ? 4 : 2) + 8);
		const settled = (id: string) => `document.querySelector('[data-t3-fold="settled"] [data-t3-session="${id}"]')`;

		// Settled while it is open, a session stays in its folded shelf's sight; gone from, it doesn't.
		await page.open("/?app=pi.coding.app");
		await browser.click(`[data-t3-session="${first}"] a`);
		await browser.wait(`document.querySelector('[data-t3-session="${first}"] [aria-current="page"]') !== null`);
		await command("S");
		await browser.wait(`${settled(first)} !== null`);
		await browser.wait(`document.querySelector('[data-t3-fold="settled"] > button').ariaExpanded === "false"`);
		await browser.click(`[data-t3-session="${second}"] a`);
		await browser.wait(`${settled(first)} === null`);

		// Escape gives the focus back to the text; a pick gives it to the new session's.
		const text = `document.activeElement?.matches('[data-composer] [contenteditable="true"]') === true`;
		const picker = `document.activeElement?.matches('[data-t3-projects="pick"] input') === true`;
		await browser.click('[data-composer] [contenteditable="true"]');
		await command("O");
		await browser.wait(picker);
		await key("Escape", "Escape", 27);
		await browser.wait(text);
		await command("O");
		await browser.wait(picker);
		await browser.call("Input.insertText", { text: "ligh" });
		await browser.wait(`document.querySelectorAll('[data-t3-projects="pick"] [data-t3-project]').length === 1`);
		await key("Enter", "Enter", 13);
		await browser.wait(`location.href.includes("~new/${project}")`);
		await browser.wait(text);
	} finally {
		await page.close(ctx);
	}
});
