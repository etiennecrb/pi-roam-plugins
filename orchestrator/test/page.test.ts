// The children of a session in the whole app, in Chromium. `npm run test:browser`; screenshots go to PI_ROAM_SHOTS (else
// /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { EpochMs, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { ChildrenKind, type Last } from "../contract.ts";
import { linkChild } from "./link-child.ts";

const PLUGIN = await copyPlugins(["orchestrator"]);

it("lists a session's children beside it, each leading there and back", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: DESKTOP, colorScheme: "dark", ownServer: "its own children" },
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const make = (workspace: WorkspaceId, kind: string, name: string, input: object) =>
			store.makeWorkspace({ workspace, kind, name, input, by } as never, ctx);
		const shop = await make(store.pi, Project.name, "Webshop", { folder: server.home, model: null });
		const session = (name: string) => make(shop, SessionWorkspace.name, name, { model: null });
		const parent = await session("Move the checkout to the new API");
		const child = async (name: string, last: Last) => {
			const id = await session(name);
			await linkChild(server.host, parent, id, name, ctx, last);
			return id;
		};
		const at = (ago: number) => (Date.now() - ago * 60_000) as EpochMs;
		const basket = await child("Port the basket", {
			ending: "finished",
			text: "The basket reads its prices from the new API. Two tests changed: rounding.test.ts and basket.test.ts.",
			at: at(12),
		});
		await child("Port the payment step", {
			ending: "question",
			text: "Question: the new API has no partial refunds. Keep the old call for those, or drop them?",
			at: at(3),
		});
		await child("Rewrite the order emails", { ending: "failed", text: "overloaded", at: at(1) });

		await page.open(`/w/${store.pi}/${shop}/${parent}?app=pi.coding.app`);
		await browser.wait(`document.querySelector("[data-orchestrator-chip]") !== null`);
		await browser.click("[data-orchestrator-chip]");
		await browser.wait(`document.querySelectorAll("[data-orchestrator-child]").length === 3`);
		await browser.wait(
			`document.querySelector('[data-orchestrator-child="${basket}"][data-state="finished"]') !== null`,
		);
		await browser.screenshot(join(SHOTS, "orchestrator-pane.png"));

		await browser.click(`[data-orchestrator-child="${basket}"]`);
		await browser.wait(`document.querySelector('[data-orchestrator-parent="${parent}"]') !== null`);
		await browser.screenshot(join(SHOTS, "orchestrator-child.png"));
		await browser.click("[data-orchestrator-parent]");
		await browser.wait(`location.href.includes("${parent}")`);
		await browser.wait(`document.querySelector("[data-orchestrator-chip]") !== null`);

		// Global's item in Settings: a switch per tool, and how many work at once.
		const thing = await server.host.root(
			async (root) => (await root.get(OneThing, { kind: ChildrenKind.name })).thing.value,
			ctx,
		);
		await page.open(`/w/${store.pi}/t/${thing}/settings`);
		await browser.wait(`document.querySelector('[data-orchestrator-at-once="15"]') !== null`);
		await browser.screenshot(join(SHOTS, "orchestrator-settings.png"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});
