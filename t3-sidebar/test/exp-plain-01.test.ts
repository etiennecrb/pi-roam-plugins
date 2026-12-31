// The sidebar beside the Terminal sessions plugin, in Chromium as in `sidebar.test.ts`.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { EpochMs, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { OldTerminalMark, SettledAt } from "../contract.ts";

const _PLUGIN = await copyPlugins(["t3-sidebar"]);
const WITH_TERMINALS = await copyPlugins(["t3-sidebar", "terminal-sessions"]);
const MINUTE = 60_000;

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
