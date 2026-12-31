// Projects and workspaces in the sidebar, in Chromium as in `sidebar.test.ts`.

import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const PLUGIN = await copyPlugins(["t3-sidebar"]);
const _WITH_TERMINALS = await copyPlugins(["t3-sidebar", "terminal-sessions"]);
const _MINUTE = 60_000;

it("opens a project's settings and changes its icon from the new session menu", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own projects" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: server.home, model: null };
		const recipes = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Recipes", input, by },
			ctx,
		);
		await page.open("/?app=pi.coding.app");
		const choice = `[data-t3-projects="pick"] [data-t3-project="${recipes}"]`;
		const closed = `document.querySelector("[data-t3-projects]") === null`;
		const openMenu = async () => {
			await browser.click('[data-t3-head="new"]');
			await browser.settled(choice);
		};

		await openMenu();
		await browser.screenshot(join(SHOTS, "t3-new-session-projects.png"));
		const box = await browser.box(choice);
		const point = { x: box.x + 60, y: box.y + 10, button: "right", clickCount: 1 };
		await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point });
		await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point });
		await browser.settled("[data-t3-project-menu]");
		await browser.click('[data-t3-action="icon"]');
		await browser.wait(closed);
		await browser.settled("[data-t3-icons]");
		await browser.click('[data-t3-icon^="rocket:"]');
		await browser.wait(`document.querySelector('[data-t3-icon^="rocket:"]')?.ariaPressed === "true"`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-t3-icons]") === null`);

		// The gear opens the settings; it starts no session in the project it is on.
		await openMenu();
		const href = await browser.evaluate<string>(`document.querySelector('${choice} a').href`);
		await browser.click(`${choice} a`);
		await browser.wait(closed);
		await browser.wait(`location.href === ${JSON.stringify(href)}`);
		assert.ok(!href.includes("~new"));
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
