// The machine made in Pi's own form and its Settings, in Chromium (`npm run test:browser`).

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { FlySprites } from "../contract.ts";
import { Machines } from "../store.ts";
import { Fly, ROOT } from "./fly.ts";
import { eventually } from "./stand-in.ts";

const PROMPT = '[data-providers-prompt="secret"]';

it("takes a token in a masked field, and a project's setup script, which it runs", { skip: BROWSER_SKIP }, async () => {
	const fly = await Fly.start();
	process.env.SPRITES_API_URL = fly.url;
	const page = await openPage(
		{ plugins: [await copyPlugins(["fly-sprites"])], as: owner, viewport: DESKTOP, ownServer: "a Fly of its own" },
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
		await press(`[data-things-interface="${Machine.name}"]`);
		await press(`[data-things-make="${FlySprites.name}"]`);
		await browser.wait(there(PROMPT));
		assert.equal(await browser.evaluate(`document.querySelector('${PROMPT}').type`), "password");
		await browser.screenshot(`${SHOTS}/fly-sprites-make.png`);
		await browser.type(PROMPT, ROOT);
		await browser.click("[data-providers-submit]");
		await press("[data-things-make-go]:not([disabled])");
		await browser.wait(`!(${there("[data-things-add-thing]")})`);

		const { machines } = await server.host.get(Machines, {}, context);
		await eventually("the machine is made", () => Object.keys(machines.value ?? {}).length === 1);
		const [machine] = Object.keys(machines.value ?? {});
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: server.home, model: null };
		const shop = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Webshop", input, by },
			context,
		);
		await page.open(`/w/${store.pi}/t/${machine}/settings`);
		const row = `[data-fly-sprites-setup="${shop}"]`;
		const script = "[data-fly-sprites-script]";
		const run = (status: string) => there(`[data-fly-sprites-run="${status}"]`);
		await press(`${row} button, button${row}`);
		await browser.wait(there(script));
		await browser.type(script, "echo setting up; false");
		await press("[data-fly-sprites-save]:not([disabled])");
		await browser.wait(run("failed"));
		await browser.wait(`document.querySelector("[data-fly-sprites-log]")?.value.includes("exit code 1")`);
		await browser.screenshot(`${SHOTS}/fly-sprites-failed.png`);
		// What an agent writes meanwhile shows too.
		const held = await server.host.get(Machines, {}, context);
		await held.save(
			{ machine: machine as never, place: shop, script: "echo mended", id: "abcd", at: Date.now() },
			context,
		);
		await browser.wait(run("ready"));
		await browser.wait(`document.querySelector("${script}").value === "echo mended"`);
		await browser.wait(`document.querySelector("[data-fly-sprites-log]")?.value === "mended"`);
		await browser.screenshot(`${SHOTS}/fly-sprites-settings.png`);
		assert.equal(await browser.evaluate(`document.documentElement.outerHTML.includes("${ROOT}")`), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await browser.screenshot(`${SHOTS}/fly-sprites-last.png`).catch(() => undefined);
		await page.close(context);
		await fly.close();
	}
});
