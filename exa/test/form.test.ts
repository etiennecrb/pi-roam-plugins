// The key typed in Pi's own form, in Chromium (`npm run test:browser`).

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore, within } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { ExaKeyKind } from "../contract.ts";
import { ExaKeys } from "../store.ts";
import { KEY, standInForExa } from "./exa.ts";

const SHOTS = process.env.PI_ROAM_SHOTS ?? "/tmp/pi-roam-shots";
const PROMPT = '[data-providers-prompt="secret"]';

it("takes the key in a masked field, and makes its MCP server", { skip: BROWSER_SKIP }, async (t) => {
	const sent = standInForExa(t);
	const page = await openPage(
		{ plugins: [await copyPlugins(["exa"])], as: owner, viewport: DESKTOP, ownServer: "an Exa of its own" },
		context,
	);
	const { browser, server } = page;
	try {
		await mkdir(SHOTS, { recursive: true });
		const store = await thingsStore(server.host, context);
		const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
		const press = async (selector: string) => {
			await browser.wait(there(selector));
			await browser.click(selector);
		};
		await page.open(`/w/${store.pi}/settings`);
		await press("[data-things-new-here]");
		await browser.wait(there("[data-things-held]"));
		if (await browser.evaluate(there('[data-things-configuration-fold="folded"]')))
			await browser.click('[data-things-configuration-fold="folded"]');
		await press(`[data-things-make="${ExaKeyKind.name}"]`);
		await browser.wait(there(PROMPT));
		assert.equal(await browser.evaluate(`document.querySelector('${PROMPT}').type`), "password");
		await browser.screenshot(`${SHOTS}/exa-make.png`);
		await browser.type(PROMPT, KEY);
		await browser.click("[data-providers-submit]");
		await press("[data-things-make-go]:not([disabled])");
		await browser.wait(`!(${there("[data-things-add-thing]")})`);
		const { keys } = await server.host.get(ExaKeys, {}, context);
		const made = () => Object.values(keys.value ?? {}).some((row) => row.server !== "");
		await until(keys, made, within("its MCP server", context));
		assert.ok(sent.every(({ key }) => key === KEY));
		assert.equal(await browser.evaluate(`document.documentElement.outerHTML.includes("${KEY}")`), false);
		await browser.screenshot(`${SHOTS}/exa-made.png`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await browser.screenshot(`${SHOTS}/exa-last.png`).catch(() => undefined);
		await page.close(context);
	}
});
