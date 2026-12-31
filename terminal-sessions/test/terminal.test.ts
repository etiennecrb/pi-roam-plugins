// Terminal sessions in Chromium, in the coding app's own sidebar. `npm run test:browser`; screenshots go to
// PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const PLUGIN = await copyPlugins(["terminal-sessions"]);

for (const [form, viewport] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const)
	it(`makes a session with a terminal and the chat beside it (${form})`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{ plugins: [PLUGIN], as: owner, viewport, colorScheme: "dark", ownServer: "its own terminals" },
			ctx,
		);
		const { browser, server } = page;
		try {
			const store = await thingsStore(server.host, ctx);
			const by = { kind: "person", person: page.as.person } as const;
			const input = { folder: server.home, model: null };
			const make = { workspace: store.pi, kind: Project.name, name: "Webshop", input, by };
			const shop = await store.makeWorkspace(make, ctx);
			await page.open(`/w/${store.pi}/${shop}?app=pi.coding.app`);
			const press = async () => {
				if (form === "phone") {
					await browser.click("[data-coding-rail-open]");
					await browser.settled("[data-coding-drawer]");
					await browser.screenshot(join(SHOTS, "terminal-sessions-rail.png"));
				}
				await browser.click("[data-terminal-sessions-new]");
			};
			await press();
			await browser.wait(`document.querySelector('[data-coding-area="side:pi.terminals.pane"]') !== null`);
			await browser.wait(`document.querySelector("[data-terminals-pane]")?.checkVisibility() === true`);
			if (form === "desktop") {
				// The shell has the keys; on a phone that would raise the keyboard, so Pi waits for a tap.
				await browser.wait(
					`document.activeElement?.closest("[data-terminals-pane]") !== null && document.activeElement?.matches("textarea, input, [contenteditable]")`,
				);
				// The terminal at the left, the chat at the right, the smaller of the two.
				const groups = `[...document.querySelectorAll("[data-coding-area] [data-pane-group]")].map((group) => [...group.querySelectorAll("[data-pane-tab]")].map((tab) => tab.dataset.paneTab).join()).join("|")`;
				assert.equal(await browser.evaluate(groups), "side:pi.terminals.pane|transcript");
				assert.equal(await browser.evaluate(`document.querySelector("[data-pane-divider]").ariaValueNow`), "65");
			}
			await new Promise((done) => setTimeout(done, 1000));
			await browser.screenshot(join(SHOTS, `terminal-sessions-${form}.png`));

			// In the project shown, and its agent alone is told what it is for.
			const [first] = await store.children(shop, ctx);
			assert.equal(first?.kind, SessionWorkspace.name);
			assert.equal(first?.name, "Terminal");
			const [told] = await store.madeBy(by, InstructionsKind.name, ctx);
			assert.ok(told !== undefined);
			assert.equal((await store.placeOf(told.thing, ctx))?.workspace, first?.workspace);

			// From a session, another one goes beside it, with a name of its own.
			await press();
			while ((await store.children(shop, ctx)).length < 2) await new Promise((done) => setTimeout(done, 50));
			assert.deepEqual((await store.children(shop, ctx)).map((row) => row.name).sort(), ["Terminal", "Terminal 2"]);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(ctx);
		}
	});
