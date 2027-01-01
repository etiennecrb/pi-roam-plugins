// The sidebar beside the Orchestrator plugin, in Chromium as in `sidebar.test.ts`: children under their parents.

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { EpochMs, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { linkChild } from "../../orchestrator/test/link-child.ts";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const PLUGINS = await copyPlugins(["t3-sidebar", "orchestrator"]);
const MINUTE = 60_000;

it("shows child sessions under their parent", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGINS], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "facts live in memory" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: server.home, model: null };
		const shop = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Webshop", input, by },
			ctx,
		);
		const recipes = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Recipes", input, by },
			ctx,
		);
		const session = async (
			workspace: WorkspaceId,
			name: string,
			ago: number,
			attention: "none" | "working" | "failed" = "none",
			parent?: WorkspaceId,
		) => {
			const make = { workspace, kind: SessionWorkspace.name, name, input: { model: null }, by };
			const id = await store.makeWorkspace(make, ctx);
			if (parent !== undefined) await linkChild(server.host, parent, id, name, ctx);
			const at = (Date.now() - ago * MINUTE) as EpochMs;
			const run = attention === "working" ? "busy" : attention === "failed" ? "failed" : "idle";
			const summary = { run, busy: run === "busy" ? 1 : 0, answeredAt: 0, main: ROOT_MAIN };
			await store.setFacts(
				{ row: id, kind: SessionWorkspace.name, touchedAt: at, attention, summary } as never,
				ctx,
			);
			return id;
		};
		const checkout = await session(shop, "Move the checkout to the new API", 2);
		const basket = await session(shop, "Port the basket", 30, "none", checkout);
		const payment = await session(shop, "Port the payment step", 6, "working", checkout);
		const emails = await session(shop, "Rewrite the order emails", 12, "failed", checkout);
		await session(shop, "Fix the basket total rounding", 45);
		const notes = await session(recipes, "Draft the release notes", 90);
		const changes = await session(recipes, "Collect the changes since spring", 95, "none", notes);

		await page.open("/?app=pi.coding.app");
		const row = (id: string) => `[data-t3-session="${id}"]`;
		const order = () =>
			browser.evaluate<string[]>(
				`[...document.querySelectorAll("[data-t3-session]")].map((row) => row.dataset.t3Session)`,
			);
		const nested = (id: string, yes: boolean) =>
			browser.wait(
				`document.querySelector('${row(id)}') !== null && (document.querySelector('${row(id)}[data-t3-nested]') !== null) === ${yes}`,
			);
		for (const id of [basket, payment, emails, changes]) await nested(id, true);
		assert.deepEqual((await order()).slice(0, 4), [checkout, basket, payment, emails]);
		await browser.screenshot(join(SHOTS, "t3-children-dark.png"));
		const light = [{ name: "prefers-color-scheme", value: "light" }];
		await browser.call("Emulation.setEmulatedMedia", { features: light });
		await browser.screenshot(join(SHOTS, "t3-children-light.png"));
		await browser.call("Emulation.setEmulatedMedia", { features: [{ ...light[0], value: "dark" }] });

		const press = (id: string, act: string) =>
			browser.wait(
				`(() => { const b = document.querySelector('${row(id)} button[data-t3-act="${act}"]'); b?.click(); return b !== null; })()`,
			);
		// Settling the parent takes its quiet child along; one settled by itself leaves its parent, and names it.
		await press(notes, "settle");
		await browser.wait(`document.querySelector('${row(changes)}') === null`);
		await press(basket, "settle");
		await browser.wait(`document.querySelector('${row(basket)}') === null`);
		await browser.click('[data-t3-fold="settled"] > button');
		await nested(changes, true);
		await nested(basket, false);
		await browser.screenshot(join(SHOTS, "t3-children-settled.png"));
		await press(basket, "unsettle");
		await nested(basket, true);

		// The parent settled, the child that works stands on the Working shelf with its parent's name.
		await press(checkout, "settle");
		await nested(payment, false);
		await browser.wait(`document.querySelector('${row(payment)} [data-t3-parent="${checkout}"]') !== null`);
		await browser.screenshot(join(SHOTS, "t3-children-alone.png"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});
