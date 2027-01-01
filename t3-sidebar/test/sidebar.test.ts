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
const WITH_TERMINALS = await copyPlugins(["t3-sidebar", "terminal-sessions"]);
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

			// A new session asks which project.
			await browser.click('[data-t3-head="new"]');
			await browser.settled("[data-t3-projects]");
			await browser.screenshot(join(SHOTS, `t3-${scheme}-projects.png`));
			await browser.click(`[data-t3-projects="pick"] [data-t3-project="${recipes}"]`);
			await browser.wait(`location.href.includes("~new/${recipes}")`);
			// Its composer takes the focus once it is there, which would close a menu opened before.
			await browser.wait(`document.activeElement?.matches('[data-composer] [contenteditable="true"]') === true`);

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

/** A phone with the drawer open over two workspaces, a project in each and 16 sessions. */
async function phone() {
	const page = await openPage(
		{ plugins: [WITH_TERMINALS], as: owner, viewport: PHONE, colorScheme: "dark", ownServer: "its own projects" },
		ctx,
	);
	const { browser, server } = page;
	const store = await thingsStore(server.host, ctx);
	const by = { kind: "person", person: page.as.person } as const;
	const input = { folder: server.home, model: null };
	const make = (name: string, workspace = store.pi) =>
		store.makeWorkspace({ workspace, kind: Project.name, name, input, by }, ctx);
	const shop = await make("Webshop", await make("Work"));
	const recipes = await make("Recipes", await make("Personal"));
	for (let number = 1; number <= 16; number++) {
		const session = { workspace: number % 3 === 0 ? recipes : shop, kind: SessionWorkspace.name, by };
		await store.makeWorkspace({ ...session, name: `Session number ${number}`, input: { model: null } }, ctx);
	}
	await page.open("/?app=pi.coding.app");
	await browser.click("[data-coding-rail-open]");
	await browser.settled("[data-coding-drawer]");
	await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 16`);
	await browser.screenshot(join(SHOTS, "t3-phone.png"));
	return { page, browser, shop, recipes };
}

it("fills a phone's drawer", { skip: BROWSER_SKIP }, async () => {
	const { page, browser, shop, recipes } = await phone();
	try {
		// As wide as the screen, without Pi's foot; its × closes it, and so does a swipe, on a card too.
		const drawer = await browser.box("[data-coding-drawer]");
		assert.deepEqual([drawer.x, drawer.width], [0, PHONE.width]);
		assert.ok(await browser.evaluate(`!document.querySelector("[data-coding-rail-foot]").checkVisibility()`));
		const gone = `document.querySelector("[data-coding-drawer]") === null`;
		await browser.click('[data-t3-head="close"]');
		await browser.wait(gone);
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.swipe(300, 420, 40, 420);
		await browser.wait(gone);
		// A slow one is no long press.
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		const finger = (type: string, ...at: number[]) =>
			browser.call("Input.dispatchTouchEvent", { type, touchPoints: at.map((x) => ({ x, y: 420 })) });
		await finger("touchStart", 300);
		for (let at = 280; at >= 40; at -= 20) {
			await finger("touchMove", at);
			await new Promise((done) => setTimeout(done, 80));
		}
		await finger("touchEnd");
		await browser.wait(gone);
		assert.ok(await browser.evaluate(`document.querySelector("[data-t3-menu]") === null`), "no menu");
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		// Its buttons are as large as a thumb needs, and the last session isn't under the floating one.
		for (const button of [
			'[data-t3-head="area"]',
			"[data-command-menu-button]",
			'[data-t3-head="close"]',
			'[data-t3-head="new"]',
		])
			assert.ok((await browser.box(`[data-t3-sidebar] ${button}`)).height >= 44, button);
		await browser.evaluate(`document.querySelector("[data-coding-rail-scroll]").scrollTo(0, 1e6)`);
		assert.ok(
			await browser.evaluate(
				`[...document.querySelectorAll("[data-t3-session]")].at(-1).getBoundingClientRect().bottom <= document.querySelector('[data-t3-head="new"]').getBoundingClientRect().top`,
			),
			"the list scrolls clear of it",
		);
		await page.browser.screenshot(join(SHOTS, "t3-phone-end.png"));

		// A new session asks its project in a sheet at the bottom, as wide as the screen, without the keyboard.
		await browser.click('[data-t3-head="new"]');
		const sheet = '[data-t3-projects="pick"]';
		await browser.settled(sheet);
		await browser.screenshot(join(SHOTS, "t3-phone-projects.png"));
		const { x, y, width, height } = await browser.box(sheet);
		assert.deepEqual([x, width, Math.round(y + height)], [0, PHONE.width, PHONE.height]);
		assert.ok(await browser.evaluate(`document.activeElement?.matches("input") === false`), "no keyboard");
		// Escape closes the sheet alone; a pick closes the drawer too.
		await browser.escape();
		await browser.wait(`document.querySelector('${sheet}') === null`);
		assert.ok(await browser.evaluate(`document.querySelector("[data-coding-drawer]") !== null`), "the drawer stays");
		await browser.click('[data-t3-head="new"]');
		await browser.settled(sheet);
		await browser.click(`${sheet} [data-t3-project="${recipes}"]`);
		await browser.wait(`location.href.includes("~new/${recipes}")`);
		await browser.wait(`document.querySelector("[data-coding-drawer]") === null`);
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.click('[data-t3-head="new"]');
		await browser.settled(sheet);
		// A swipe down on a row closes the sheet alone.
		const from = await browser.box(`${sheet} [data-t3-project="none"]`);
		await browser.swipe(from.x + 80, from.y + 20, from.x + 80, PHONE.height - 5);
		await browser.wait(`document.querySelector('${sheet}') === null`);
		await browser.click('[data-t3-head="close"]');
		await browser.wait(gone);
		// By a finger too, which the sheet reads apart from a mouse.
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.click('[data-t3-head="new"]');
		await browser.settled(sheet);
		const row = await browser.box(`${sheet} [data-t3-project="${shop}"]`);
		const touchPoints = [{ x: row.x + 80, y: row.y + row.height / 2 }];
		await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
		await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		await browser.wait(`location.href.includes("~new/${shop}")`);
		await browser.wait(`document.querySelector("[data-coding-drawer]") === null`);
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");

		// No key opens the command menu there: the head's search does, the drawer closing first, and the menu stays.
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
		// A command opens the sheet too, with the drawer closed.
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.click("[data-t3-command-menu] [data-command-menu-button]");
		await browser.settled(menu);
		await browser.click('[data-command-row="New session in"]');
		await browser.settled(sheet);
		await browser.screenshot(join(SHOTS, "t3-phone-command-sheet.png"));
		await browser.escape();
		await browser.wait(`document.querySelector('${sheet}') === null`);
		// The drawer opens again, at that size.
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await browser.screenshot(join(SHOTS, "t3-phone-bigger.png"));

		// The same + starts a terminal, by the switch in its sheet.
		await browser.click('[data-t3-head="new"]');
		await browser.settled(sheet);
		await browser.click('[data-t3-start="terminal"]');
		await browser.wait(`document.querySelector('[data-t3-start="terminal"]').ariaPressed === "true"`);
		await browser.screenshot(join(SHOTS, "t3-phone-terminal.png"));
		await browser.click(`${sheet} [data-t3-project="${shop}"]`);
		await browser.wait(`document.querySelectorAll("[data-t3-session] [data-t3-terminal]").length === 1`);
		assert.deepEqual(page.browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("opens a row's menu as a sheet by a long press on a phone", { skip: BROWSER_SKIP }, async () => {
	const { page, browser, recipes } = await phone();
	try {
		const sheet = '[data-t3-projects="pick"]';
		// A finger held on a card opens its menu as a sheet, and lifted, it neither opens the session nor closes the sheet.
		const nap = (ms: number) => new Promise((done) => setTimeout(done, ms));
		const hold = async (selector: string, menu: string) => {
			const on = await browser.box(selector);
			const touchPoints = [{ x: on.x + 100, y: on.y + 20 }];
			await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
			await browser.settled(menu);
			await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
			await nap(400);
			await browser.settled(menu);
			const { x, y, width, height } = await browser.box(menu);
			assert.deepEqual([x, width, Math.round(y + height)], [0, PHONE.width, PHONE.height]);
		};
		const session = await browser.evaluate<string>(`document.querySelector("[data-t3-session]").dataset.t3Session`);
		const card = `[data-t3-session="${session}"]`;
		const cardMenu = "[data-t3-menu]";
		const closed = `document.querySelector("${cardMenu}") === null`;
		await hold(card, cardMenu);
		await browser.screenshot(join(SHOTS, "t3-phone-card.png"));
		// A tap beside it closes the sheet alone.
		await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 20 }] });
		await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		await browser.wait(closed);
		await browser.settled("[data-coding-drawer]");
		assert.ok(!(await browser.evaluate<string>("location.href")).includes(session), "the session stays closed");
		// Rename is done in the sheet's title.
		await hold(card, cardMenu);
		await browser.click(`${cardMenu} [data-t3-action="pi.coding.rename"]`);
		await browser.type(`${cardMenu} input`, "A new name");
		await browser.screenshot(join(SHOTS, "t3-phone-rename.png"));
		await browser.enter();
		await browser.wait(`document.querySelector('${card} a').textContent.includes("A new name")`);
		// Snooze shows its times in the sheet.
		await browser.click(`${cardMenu} [data-t3-action="snooze"]`);
		await browser.wait(`document.querySelector('${cardMenu} [data-t3-action="tomorrow"]') !== null`);
		await browser.screenshot(join(SHOTS, "t3-phone-snooze.png"));
		await browser.click(`${cardMenu} [data-t3-action="tomorrow"]`);
		await browser.wait(`${closed} && document.querySelector('[data-t3-fold="snoozed"]') !== null`);
		// Delete asks first, once the sheet is gone.
		await hold("[data-t3-session]", cardMenu);
		await browser.click(`${cardMenu} [data-t3-action="pi.coding.remove"]`);
		await browser.wait(`${closed} && document.querySelector('[role="dialog"] button') !== null`);
		await browser.settled('[role="dialog"]:not([data-coding-drawer-kept])');
		await browser.screenshot(join(SHOTS, "t3-phone-delete.png"));
		await browser.escape();
		await browser.wait(`document.querySelector('[role="dialog"]:not([data-coding-drawer-kept])') === null`);
		await browser.settled("[data-coding-drawer]");
		await browser.click('[data-t3-head="new"]');
		await browser.settled(sheet);
		// A project held has its menu as a sheet over this one.
		await hold(`${sheet} [data-t3-project="${recipes}"]`, "[data-t3-project-menu]");
		await browser.screenshot(join(SHOTS, "t3-phone-project.png"));
		await browser.click('[data-t3-project-menu] [data-t3-action="icon"]');
		await browser.settled("[data-t3-icons]");
		await browser.wait(`document.querySelector('${sheet}') === null`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-t3-icons]") === null`);
		assert.deepEqual(browser.errors, []);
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
