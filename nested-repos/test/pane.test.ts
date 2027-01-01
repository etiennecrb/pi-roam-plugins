// The Changes pane in Chromium, for a session in a folder of two repositories. `npm run test:browser`; the screenshot goes
// to PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { commit, repository, write } from "./repositories.ts";

it("shows the changes of both repositories in one pane", { skip: BROWSER_SKIP }, async () => {
	const plugins = [await copyPlugins(["nested-repos"])];
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP, colorScheme: "dark" }, ctx);
	const { browser, server } = page;
	try {
		const folder = await mkdtemp(join(server.home, "lighthouse-"));
		const web = join(folder, "web");
		const api = join(folder, "services/api");
		await repository(web, "menu", { "src/index.ts": "export const one = 1;\n" });
		await repository(api, "menu-api", { "src/index.ts": "export const one = 1;\n" });
		await commit(web, "add the menu", 1_700_000_100, { "src/menu.ts": "export const menu = [];\n" });
		await commit(api, "serve the menu", 1_700_000_200, { "src/serve.ts": "export const serve = 1;\n" });
		await write(join(web, "src/index.ts"), "export const one = 2;\n");
		await write(join(api, "src/index.ts"), "export const one = 3;\n");

		const store = await thingsStore(server.host, ctx);
		const by = { kind: "person", person: page.as.person } as const;
		const project = await store.makeWorkspace(
			{ workspace: store.pi, kind: Project.name, name: "Lighthouse", input: { folder, model: null }, by },
			ctx,
		);
		const session = await store.makeWorkspace(
			{ workspace: project, kind: SessionWorkspace.name, name: "Chat", input: { model: null }, by },
			ctx,
		);
		await page.open(`/w/${store.pi}/${project}/${session}/-/~side/pi.vcs.changes?app=pi.coding.app`);
		const diffs = `(document.querySelector("[data-vcs-diffs]")?.textContent ?? "")`;
		await browser.wait(`${diffs}.includes("one = 2") && ${diffs}.includes("one = 3")`);
		const text = (selector: string) =>
			browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
		assert.match(String(await text("[data-vcs-branch]")), /api: menu-api · web: menu/);
		const list = String(await text("[data-vcs-file-list]"));
		assert.match(list, /services\/api\/src/);
		assert.match(list, /web\/src/);

		await browser.click(`[data-vcs-scope="branch"]`);
		await browser.wait(`document.querySelectorAll("[data-vcs-revision]").length === 2`);
		await browser.wait(`${diffs}.includes("menu = []") && ${diffs}.includes("serve = 1")`);
		await browser.screenshot(join(SHOTS, "nested-repos.png"));
		// One commit alone: its repository's file, and nothing of the other's. Beside the chat, the list is folded.
		await browser.click("[data-vcs-navigator]");
		await browser.click(`[data-vcs-revision$="@services/api"]`);
		await browser.wait(`${diffs}.includes("serve = 1") && !${diffs}.includes("menu = []")`);

		// A comment is found again on its file, by its path from the folder.
		await browser.click(`[data-vcs-tree-file="services/api/src/serve.ts"]`);
		const file = `[data-vcs-file="services/api/src/serve.ts"]`;
		await browser.click(`${file} [data-vcs-line="new:1"]`);
		await browser.wait(`document.querySelector(${JSON.stringify(`${file} [data-vcs-comment-text]`)}) !== null`);
		await browser.click(`${file} [data-vcs-comment-text]`);
		await browser.call("Input.insertText", { text: "Why one?" });
		await browser.click(`${file} [data-vcs-comment-save]`);
		await browser.wait(
			`document.querySelector(${JSON.stringify(`${file} [data-vcs-comment]`)})?.textContent.includes("Why one?")`,
		);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});
