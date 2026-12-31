// The whole app in Chromium with the sidebar in it, over a real Pi with projects and sessions made in its store.
// `npm run test:browser`; screenshots go to PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { EpochMs, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { OldTerminalMark, SettledAt } from "../contract.ts";

const PLUGIN = await copyPlugins(["t3-sidebar"]);
const WITH_TERMINALS = await copyPlugins(["t3-sidebar", "terminal-sessions"]);
const MINUTE = 60_000;

for (const scheme of ["dark", "light"] as const)
	it(`is T3 Code's sidebar over Pi's sessions (${scheme})`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: scheme, ownServer: "facts live in memory" },
			ctx,
		);
		const { browser, server } = page;
		try {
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
		assert.deepEqual(page.browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("changes, renames, archives and deletes a project from the filter", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own projects" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const make = (workspace: WorkspaceId, kind: typeof Project.name, name: string, input: object) =>
			store.makeWorkspace({ workspace, kind, name, input, by }, ctx);
		const folder = { folder: server.home, model: null };
		const recipes = await make(store.pi, Project.name, "Recipes", folder);
		const old = await make(store.pi, Project.name, "Old experiment", folder);
		const gone = await make(store.pi, Project.name, "Throwaway", folder);
		await make(old, SessionWorkspace.name, "Inside the old one", { model: null });
		await page.open("/?app=pi.coding.app");
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 1`);

		const rightClick = async (project: WorkspaceId) => {
			const selector = `[data-t3-project="${project}"]`;
			await browser.click('[data-t3-head="projects"]');
			await browser.settled(selector);
			const box = await browser.box(selector);
			const point = { x: box.x + 60, y: box.y + 10, button: "right", clickCount: 1 };
			await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
			await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
			await browser.wait(`document.querySelector('[data-t3-action="pi.coding.archive"]') !== null`);
			await browser.settled("[data-t3-project-menu]");
		};
		const act = async (project: WorkspaceId, action: string) => {
			await rightClick(project);
			await browser.click(`[data-t3-action="${action}"]`);
		};
		const closed = `document.querySelector("[data-t3-projects]") === null`;

		await rightClick(recipes);
		await new Promise((done) => setTimeout(done, 700));
		await browser.screenshot(join(SHOTS, "t3-project-menu.png"));
		const stays = `document.querySelector("[data-t3-project-menu]")?.checkVisibility({ opacityProperty: true }) === true`;
		assert.ok(await browser.evaluate(stays), "the menu stays open");
		await browser.click('[data-t3-action="pi.coding.rename"]');
		await browser.wait(closed);
		await browser.settled("[data-t3-rename]");
		// The whole name is selected, to type over.
		await browser.wait(
			`(() => { const f = document.querySelector("[data-t3-rename] input"); return document.activeElement === f && f.selectionStart === 0 && f.selectionEnd === 7; })()`,
		);
		await browser.call("Input.insertText", { text: "Recipe" });
		await browser.enter();
		await browser.wait(`document.querySelector("[data-t3-rename]") === null`);

		// Its initials, until a pick replaces them.
		await act(recipes, "icon");
		await browser.settled("[data-t3-icons]");
		await browser.wait(`document.querySelector('[data-t3-icon^="monogram:"]')?.ariaPressed === "true"`);
		await browser.click('[data-t3-color="violet"]');
		await browser.screenshot(join(SHOTS, "t3-project-icon.png"));
		await browser.click('[data-t3-icon="rocket:violet"]');
		await browser.wait(`document.querySelector('[data-t3-icon="rocket:violet"]')?.ariaPressed === "true"`);
		await browser.click('[data-t3-color="rose"]');
		await browser.wait(`document.querySelector('[data-t3-icon="rocket:rose"]')?.ariaPressed === "true"`);
		await browser.type("[data-t3-emoji]", "🦊");
		await browser.wait(`document.querySelectorAll('[data-t3-icon][aria-pressed="true"]').length === 0`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-t3-icons]") === null`);
		await browser.click('[data-t3-head="projects"]');
		await browser.wait(`document.querySelector('[data-t3-project="${recipes}"]')?.textContent === "🦊Recipe"`);
		await browser.screenshot(join(SHOTS, "t3-project-renamed.png"));
		await browser.escape();
		await browser.wait(closed);

		// From the project's Settings, the sidebar's item is about that project's icon.
		const item = `[...document.querySelectorAll("[data-things-list] *")].find((e) => e.childElementCount <= 1 && e.textContent.startsWith("T3 sidebar"))`;
		await browser.click('[data-t3-head="projects"]');
		await browser.click(`[data-t3-project="${recipes}"] a`);
		await browser.wait(`document.querySelector('[data-things-workspace-settings="${recipes}"]') !== null`);
		await browser.wait(`(() => { const e = ${item}; e?.click(); return e !== undefined; })()`);
		await browser.settled("[data-t3-settings] [data-t3-icons]");
		await browser.screenshot(join(SHOTS, "t3-project-settings.png"));
		await browser.click('[data-t3-icon="image:pi"]');
		await browser.wait(`document.querySelector('[data-t3-icon="image:pi"]')?.ariaPressed === "true"`);

		// An image of the person's own: shrunk, kept, and shown wherever the project's icon is.
		const choose = async (...files: string[]) => {
			const { root } = (await browser.call("DOM.getDocument")) as { root: { nodeId: number } };
			const field = { nodeId: root.nodeId, selector: "[data-t3-upload]" };
			const { nodeId } = (await browser.call("DOM.querySelector", field)) as { nodeId: number };
			await browser.call("DOM.setFileInputFiles", { nodeId, files });
		};
		const folder96 = await mkdtemp(join(tmpdir(), "t3-image-"));
		const [svg, text] = [join(folder96, "logo.svg"), join(folder96, "notes.png")];
		await writeFile(
			svg,
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1000"><rect width="2000" height="1000" fill="tomato"/></svg>',
		);
		await writeFile(text, "not an image");
		await choose(text);
		await browser.wait(`document.querySelector("[data-t3-settings]").textContent.includes("notes.png")`);
		await choose(svg);
		const uploaded = `document.querySelector('[data-t3-icon^="upload:"][aria-pressed="true"] img')`;
		await browser.wait(`${uploaded}?.naturalWidth === 96`);
		assert.ok((await browser.evaluate<number>(`${uploaded}.src.length`)) < 16_000, "shrunk");
		await browser.wait(`!document.querySelector("[data-t3-settings]").textContent.includes("notes.png")`);
		await browser.screenshot(join(SHOTS, "t3-upload.png"));
		await browser.reload();
		await browser.wait(`${uploaded}?.naturalWidth === 96`);
		await browser.click('[data-t3-head="projects"]');
		await browser.wait(
			`document.querySelector('[data-t3-projects] [data-t3-project="${recipes}"] img')?.src.startsWith("data:image/webp") === true`,
		);
		await browser.escape();
		await browser.wait(closed);
		await browser.click("[data-t3-delete-image]");
		await browser.wait(`document.querySelectorAll('[data-t3-icon^="upload:"]').length === 0`);
		await browser.wait(`document.querySelector('[data-t3-icon^="monogram:"][aria-pressed="true"]') !== null`);
		await browser.click('[data-t3-icon="image:pi"]');
		await browser.wait(`document.querySelector('[data-t3-icon="image:pi"]')?.ariaPressed === "true"`);

		// Any other Lucide icon, by a search; the big file is asked for only then.
		const asked = `performance.getEntriesByType("resource").filter((e) => e.name.includes("lucide")).length`;
		assert.equal(await browser.evaluate(asked), 0, "not loaded before");
		await browser.type("[data-t3-icon-search]", "chef");
		await browser.wait(`document.querySelector('[data-t3-icon^="chef-hat:"] svg path') !== null`);
		await browser.screenshot(join(SHOTS, "t3-icon-search.png"));
		await browser.click('[data-t3-icon^="chef-hat:"]');
		await browser.wait(`document.querySelector('[data-t3-icon^="chef-hat:"]')?.ariaPressed === "true"`);
		await browser.reload();
		await browser.wait(
			`document.querySelector('[data-t3-icon^="chef-hat:"][aria-pressed="true"] svg path') !== null`,
		);
		await browser.click('[data-t3-icon^="image:"]:has(svg)');
		await browser.wait(`document.querySelector('[data-t3-icon^="image:"]:has(svg)')?.ariaPressed === "true"`);
		await browser.click('[data-t3-icon="image:pi"]');
		await browser.wait(`document.querySelector('[data-t3-icon="image:pi"]')?.ariaPressed === "true"`);

		// From Global's it lists every project, the pick just made among them.
		await browser.click("[data-coding-pi-settings]");
		await browser.wait(`document.querySelector('[data-things-workspace-settings="${store.pi}"]') !== null`);
		await browser.wait(`(() => { const e = ${item}; e?.click(); return e !== undefined; })()`);
		await browser.wait(`document.querySelectorAll("[data-t3-settings-project]").length === 3`);
		await browser.wait(`document.querySelector('[data-t3-settings-project="${recipes}"] img') !== null`);
		await browser.screenshot(join(SHOTS, "t3-global-settings.png"));

		// Archived with one of its sessions open: that goes too, and the start screen shows.
		await browser.click("[data-t3-session] a");
		await browser.wait(`document.querySelector('[data-t3-session] [aria-current="page"]') !== null`);
		await act(old, "pi.coding.archive");
		await browser.wait(`${closed} && document.querySelectorAll("[data-t3-session]").length === 0`);
		await browser.wait(`location.href.includes("~new/${store.pi}")`);

		// No shelf holds it: it is in the sidebar's Settings, and Restore there brings it back with its session.
		await browser.click("[data-coding-pi-settings]");
		await browser.wait(`document.querySelector('[data-things-workspace-settings="${store.pi}"]') !== null`);
		await browser.wait(`(() => { const e = ${item}; e?.click(); return e !== undefined; })()`);
		const archived = `[data-t3-archived="${old}"]`;
		await browser.settled(archived);
		await browser.screenshot(join(SHOTS, "t3-archived.png"));
		await browser.click(`${archived} [data-t3-act="restore"]`);
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 1`);
		await browser.wait(`document.querySelector('${archived}') === null`);

		await act(gone, "pi.coding.remove");
		await browser.wait(`document.querySelector('[role="dialog"], [role="alertdialog"]')?.checkVisibility() === true`);
		await browser.screenshot(join(SHOTS, "t3-project-delete.png"));
		assert.ok((await store.workspace(gone, ctx)) !== undefined, "asked first");
		await browser.evaluate(
			`[...document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button')].find((b) => /^(Delete|Supprimer)$/.test(b.textContent.trim())).click()`,
		);
		await browser.click('[data-t3-head="projects"]');
		await browser.wait(`document.querySelectorAll("[data-t3-project]").length === 4`);
		assert.ok((await store.workspace(gone, ctx)) === undefined, "deleted");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("switches between workspaces, the projects that hold others", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own workspaces" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const project = (workspace: WorkspaceId, name: string) =>
			store.makeWorkspace(
				{ workspace, kind: Project.name, name, input: { folder: server.home, model: null }, by },
				ctx,
			);
		const session = (workspace: WorkspaceId, name: string) =>
			store.makeWorkspace({ workspace, kind: SessionWorkspace.name, name, input: { model: null }, by }, ctx);
		const work = await project(store.pi, "Work");
		const personal = await project(store.pi, "Personal");
		await page.open("/?app=pi.coding.app");
		await browser.wait(`document.querySelector('[data-t3-head="new"]') !== null`);
		const hidden = `document.querySelector('[data-t3-head="area"]') === null`;
		const shop = await project(work, "Webshop");
		await browser.click('[data-t3-head="projects"]');
		await browser.wait(`document.querySelector('[data-t3-project="${shop}"]') !== null`);
		assert.ok(await browser.evaluate(hidden), "one workspace leaves nothing to switch to");
		await browser.escape();
		const recipes = await project(personal, "Recipes");
		const quote = await session(shop, "Fix the basket rounding");
		const notes = await session(recipes, "Draft the release notes");
		await session(store.pi, "Loose in Global");
		const count = (number: number) =>
			browser.wait(`document.querySelectorAll("[data-t3-session]").length === ${number}`);
		const pick = async (choice: string) => {
			await browser.click('[data-t3-head="area"]');
			await browser.settled('[data-t3-projects="area"]');
			await browser.click(`[data-t3-projects="area"] [data-t3-project="${choice}"]`);
			await browser.wait(`document.querySelector('[data-t3-projects="area"]') === null`);
		};
		await count(3);
		await browser.click('[data-t3-head="area"]');
		await browser.settled('[data-t3-projects="area"]');
		await browser.screenshot(join(SHOTS, "t3-workspaces.png"));
		await browser.click(`[data-t3-projects="area"] [data-t3-project="${work}"]`);
		await count(1);
		await browser.wait(`document.querySelector('[data-t3-session="${quote}"]') !== null`);
		await browser.wait(`document.querySelector('[data-t3-projects="area"]') === null`);
		await browser.screenshot(join(SHOTS, "t3-workspace.png"));

		// The filter lists the workspace's projects alone, and search stays in it.
		await browser.click('[data-t3-head="projects"]');
		await browser.settled('[data-t3-projects="filter"]');
		assert.deepEqual(
			await browser.evaluate(
				`[...document.querySelectorAll('[data-t3-projects="filter"] [data-t3-project]')].map((e) => e.dataset.t3Project)`,
			),
			["add", "all", shop],
		);
		await browser.escape();
		await browser.type("[data-t3-search]", "release");
		await count(0);
		await browser.click("[data-t3-search] + button");
		await count(1);

		// A session in no project of it starts in the workspace itself.
		await browser.click('[data-t3-head="new"]');
		await browser.click('[data-t3-projects="pick"] [data-t3-project="none"]');
		await browser.wait(`location.href.includes("~new/${work}")`);

		// Switching leaves the open session open; coming back to one of another workspace shows that one.
		await browser.click(`[data-t3-session="${quote}"] a`);
		await browser.wait(`document.querySelector('[data-t3-session="${quote}"] [aria-current="page"]') !== null`);
		await pick(personal);
		await browser.wait(`document.querySelector('[data-t3-session="${notes}"]') !== null`);
		await count(1);
		await browser.click(`[data-t3-session="${notes}"] a`);
		await browser.wait(`document.querySelector('[data-t3-session="${notes}"] [aria-current="page"]') !== null`);
		await browser.evaluate("history.back()");
		await browser.wait(`document.querySelector('[data-t3-session="${quote}"] [aria-current="page"]') !== null`);

		await pick("all");
		await count(3);

		// With the other workspace gone, the one picked no longer narrows anything.
		await pick(work);
		await count(1);
		await store.setArchived({ workspace: personal, parent: store.pi, archived: true }, ctx);
		await browser.wait(hidden);
		await count(2);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("starts a terminal session of the Terminal sessions plugin", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [WITH_TERMINALS], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own terminals" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: server.home, model: null };
		const make = (kind: typeof Project.name, name: string, workspace: WorkspaceId, input: object) =>
			store.makeWorkspace({ workspace, kind, name, input, by }, ctx);
		const shop = await make(Project.name, "Webshop", store.pi, input);
		// One made while this plugin made them is handed over.
		const old = await make(SessionWorkspace.name, "Terminal", shop, { model: null });
		await store.setMark(
			{ workspace: old, row: old, person: page.as.person, mark: OldTerminalMark.name, value: true },
			ctx,
		);
		await page.open("/?app=pi.coding.app");
		await browser.wait(`document.querySelector('[data-t3-session="${old}"] [data-t3-terminal]') !== null`);
		// Its button is the head's, not one more below the list.
		assert.ok(await browser.evaluate(`document.querySelector("[data-terminal-sessions-new]") === null`));

		await browser.click('[data-t3-head="terminal"]');
		await browser.click(`[data-t3-projects="pick"] [data-t3-project="${shop}"]`);
		await browser.wait(`document.querySelectorAll("[data-t3-session] [data-t3-terminal]").length === 2`);
		await browser.wait(
			`[...document.querySelectorAll("[data-t3-session] a")].some((a) => a.textContent === "Terminal 2")`,
		);
		const focused = (pane: string) => browser.wait(`document.querySelector('[data-coding-area="${pane}"]') !== null`);
		await browser.wait(`document.activeElement?.closest("[data-terminals-pane]") !== null`);
		await browser.screenshot(join(SHOTS, "t3-terminal.png"));

		// Its menu shows the chat; a click on the card, the terminal.
		const box = await browser.box('[data-t3-session]:has([aria-current="page"])');
		const point = { x: box.x + 60, y: box.y + 20, button: "right", clickCount: 1 };
		await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
		await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
		await browser.settled("[data-t3-menu]");
		await browser.click('[data-t3-action="chat"]');
		await focused("transcript");
		await browser.click('[data-t3-session]:has([aria-current="page"]) a');
		await focused("side:pi.terminals.pane");

		// Settling one stops nothing; archiving it does, so that asks first while a command runs in it.
		const nap = `sleep ${10_000 + process.pid}`;
		const naps = () => spawnSync("pgrep", ["-f", `^${nap}$`]).status === 0;
		const napping = async (on: boolean) => {
			while (naps() !== on) await new Promise((done) => setTimeout(done, 50));
		};
		await browser.evaluate(
			`document.querySelector("[data-terminals-pane] :is(textarea, input, [contenteditable])")?.focus()`,
		);
		await browser.wait(
			`document.activeElement?.closest("[data-terminals-pane]") !== null && document.activeElement?.matches("textarea, input, [contenteditable]")`,
		);
		await browser.call("Input.insertText", { text: nap });
		await browser.enter();
		await napping(true);
		const card = '[data-t3-session]:has([aria-current="page"])';
		const press = (act: string) =>
			`(() => { const b = document.querySelector('${card} [data-t3-act="${act}"]'); b?.click(); return b !== null; })()`;
		const dialog = `document.querySelector('[role="dialog"], [role="alertdialog"]')`;
		await browser.wait(press("settle"));
		await browser.click('[data-t3-fold="settled"] > button');
		await browser.wait(`document.querySelector('${card}')?.dataset.t3Shelf === "settled"`);
		assert.ok(naps(), "still running");
		assert.ok(await browser.evaluate(`${dialog} === null`), "nothing to ask");
		await browser.wait(press("unsettle"));
		await browser.wait(`document.querySelector('${card}')?.dataset.t3Shelf === "active"`);

		const archive = async () => {
			const at = await browser.box(card);
			const point = { x: at.x + 60, y: at.y + 20, button: "right", clickCount: 1 };
			await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
			await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
			await browser.wait(`document.querySelector('[data-t3-action="pi.coding.archive"]') !== null`);
			await browser.settled("[data-t3-menu]");
			await browser.click('[data-t3-action="pi.coding.archive"]');
		};
		await archive();
		await browser.wait(`${dialog}?.checkVisibility() === true`);
		await browser.screenshot(join(SHOTS, "t3-archive-terminal.png"));
		await browser.escape();
		await browser.wait(`${dialog} === null`);
		assert.ok(naps(), "kept");

		// Back at its prompt, it goes at once, and its project's start screen takes its place.
		spawnSync("pkill", ["-f", `^${nap}$`]);
		await napping(false);
		await new Promise((done) => setTimeout(done, 500));
		await archive();
		await browser.wait(`document.querySelectorAll("[data-t3-session]").length === 1`);
		await browser.wait(`location.href.includes("~new/${shop}")`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("archives by itself what stayed settled for the days in Settings", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [WITH_TERMINALS], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own settling" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const settled = async (name: string, days: number) => {
			const make = { workspace: store.pi, kind: SessionWorkspace.name, name, input: { model: null }, by };
			const id = await store.makeWorkspace(make, ctx);
			const at = (Date.now() - days * 24 * 60 * MINUTE) as EpochMs;
			const summary = { run: "idle", busy: 0, answeredAt: 0, main: ROOT_MAIN };
			await store.setFacts(
				{ row: id, kind: SessionWorkspace.name, touchedAt: at, attention: "none", summary } as never,
				ctx,
			);
			await store.setMark(
				{ workspace: id, row: id, person: page.as.person, mark: SettledAt.name, value: at + 1 },
				ctx,
			);
			return id;
		};
		const week = await settled("Settled eight days ago", 8);
		const days = await settled("Settled five days ago", 5);
		const archived = async (id: WorkspaceId) => ((await store.workspace(id, ctx))?.archivedAt ?? 0) > 0;
		const until = async (id: WorkspaceId) => {
			for (let tries = 0; !(await archived(id)); tries++) {
				assert.ok(tries < 200, "not archived in 10 s");
				await new Promise((done) => setTimeout(done, 50));
			}
		};
		await page.open("/?app=pi.coding.app");
		await until(week);
		assert.ok(!(await archived(days)));

		await browser.click("[data-coding-pi-settings]");
		const item = `[...document.querySelectorAll("[data-things-list] *")].find((e) => e.childElementCount <= 1 && e.textContent.startsWith("T3 sidebar"))`;
		await browser.wait(`(() => { const e = ${item}; e?.click(); return e !== undefined; })()`);
		await browser.settled(`[data-t3-archived="${week}"]`);
		assert.equal(await browser.evaluate(`document.querySelector("[data-t3-archive-after]").value`), "7");
		// Nothing goes for a number half typed.
		await browser.click("[data-t3-archive-after]");
		await browser.evaluate(`document.querySelector("[data-t3-archive-after]").select()`);
		await browser.call("Input.insertText", { text: "3" });
		assert.equal(await browser.evaluate(`document.querySelector("[data-t3-archive-after]").value`), "3");
		await new Promise((done) => setTimeout(done, 1500));
		assert.ok(!(await archived(days)));
		await browser.screenshot(join(SHOTS, "t3-archive-after.png"));
		await browser.enter();
		await until(days);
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
