// The whole app in Chromium on a phone: no bar over the chat, the sidebar by a swipe, and a lost connection still said.
// `npm run test:browser`; screenshots go to PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const PLUGIN = await copyPlugins(["phone-bar"]);
const WITH_SIDEBAR = await copyPlugins(["phone-bar", "t3-sidebar"]);
const BAR = `document.querySelector("[data-title-bar]") !== null`;
const HIDDEN = `document.querySelector("[data-phone-bar]") !== null`;
const DRAWER = `document.querySelector("[data-coding-drawer]") !== null`;

for (const [plugins, name] of [
	[PLUGIN, "Pi's sidebar"],
	[WITH_SIDEBAR, "t3-sidebar"],
] as const)
	it(`leaves a phone's chat the whole screen, and ${name} a swipe away`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage({ plugins: [plugins], as: owner, viewport: PHONE, colorScheme: "dark" }, ctx);
		const { browser, server } = page;
		try {
			const store = await thingsStore(server.host, ctx);
			const by = { kind: "person", person: page.as.person } as const;
			const session = await store.makeWorkspace(
				{ workspace: store.pi, kind: SessionWorkspace.name, name: "Lighthouse", input: { model: null }, by },
				ctx,
			);
			await page.open(`/w/${store.pi}/${session}?app=pi.coding.app`);
			await browser.wait(HIDDEN);
			await browser.wait(`document.querySelector("[data-composer]") !== null`);
			assert.equal(await browser.evaluate(BAR), false);
			assert.equal((await browser.box("[data-coding-app]")).y, 0, "the app starts at the top of the screen");
			// For a screen reader, what the page shows is still named.
			await browser.wait(
				`document.querySelector("[data-phone-bar] [data-coding-title]")?.textContent.includes("Lighthouse")`,
			);
			// Connected, nothing lies over the chat.
			await browser.wait(`document.querySelector("[data-phone-trouble]").getBoundingClientRect().height === 0`);
			await browser.screenshot(join(SHOTS, `phone-bar-${plugins === PLUGIN ? "pi" : "t3"}.png`));

			await browser.swipe(120, 300, 360, 300);
			await browser.wait(DRAWER);
			await browser.settled("[data-coding-drawer]");
			await browser.back();
			await browser.wait(`!(${DRAWER})`);

			// The home page has no sidebar: its bar stays, the way back.
			await page.open("/?app=pi.home.app");
			await browser.wait(BAR);
			assert.equal(await browser.evaluate(HIDDEN), false);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(ctx);
		}
	});

it("keeps a desktop's bar", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins: [PLUGIN], as: owner, viewport: DESKTOP }, ctx);
	try {
		await page.open("/?app=pi.coding.app");
		await page.browser.wait(BAR);
		assert.equal(await page.browser.evaluate(HIDDEN), false);
		assert.deepEqual(page.browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("says over the chat that the connection is lost", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins: [PLUGIN], as: owner, viewport: PHONE, ownServer: "it stops" }, ctx);
	const { browser, server } = page;
	try {
		await page.open("/?app=pi.coding.app");
		await browser.wait(HIDDEN);
		await browser.wait(`document.querySelector("[data-composer]") !== null`);
		await server.stop(ctx);
		await browser.wait(`document.querySelector("[data-phone-trouble] [data-connection]") !== null`);
		assert.ok((await browser.box("[data-phone-trouble]")).height > 20, "the mark is seen");
		await browser.screenshot(join(SHOTS, "phone-bar-offline.png"));
	} finally {
		await page.close(ctx);
	}
});
