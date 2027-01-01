// The whole app in Chromium on a phone: the drawer over a session, and the ways into it and back. Its history is the
// page's own, so nothing less shows it. `npm run test:browser`; screenshots go to PI_ROAM_SHOTS (else /tmp/pi-roam-shots).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { TerminalMark } from "../../terminal-sessions/contract.ts";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { endTerminals } from "../../test-support/end-terminals.ts";

const ALONE = await copyPlugins(["session-drawer"]);
const WITH_OTHERS = await copyPlugins(["session-drawer", "phone-bar", "t3-sidebar", "terminal-sessions"]);

const OPEN = `document.querySelector("[data-session-drawer]") !== null`;
const CHAT = `document.querySelector('[data-coding-area="transcript"]') !== null && !(${OPEN})`;
const row = (id: string) => `[data-session-drawer-row="${id}"]`;
const has = (selector: string) => `document.querySelector('${selector}') !== null`;
const sections = `[...document.querySelectorAll("[data-session-drawer-section]")].map((each) => each.dataset.sessionDrawerSection).join()`;

/** A page on a session in a repository with a change, a document and a board. */
async function onSession(plugins: string, viewport: Viewport, script: readonly string[] = ["Done."]) {
	const page = await openPage(
		{
			plugins: [plugins, TEST_MODEL_PROVIDER],
			as: owner,
			viewport,
			colorScheme: "dark",
			ownServer: "its own terminals and folder",
		},
		ctx,
	);
	const { browser, server } = page;
	const store = await thingsStore(server.host, ctx);
	const by = { kind: "person", person: page.as.person } as const;
	const folder = join(server.home, "lighthouse");
	mkdirSync(folder);
	const git = (...args: string[]) => execFileSync("git", ["-C", folder, ...args]);
	writeFileSync(join(folder, "lamp.ts"), "export const lamp = 1;\n");
	git("init", "-q");
	git("add", ".");
	git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "Light the lamp");
	writeFileSync(join(folder, "lamp.ts"), "export const lamp = 2;\nexport const lens = 3;\n");
	const provider = await testModelProvider(server, { workspace: store.pi, by: page.as, script }, ctx);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const project = await store.makeWorkspace(
		{ workspace: store.pi, kind: Project.name, name: "Lighthouse", input: { folder, model }, by },
		ctx,
	);
	const session = await store.makeWorkspace(
		{ workspace: project, kind: SessionWorkspace.name, name: "Fix the lamp", input: { model }, by },
		ctx,
	);
	const plan = await store.make(
		{ workspace: session, kind: DocumentKind.name, name: "Plan for the lamp", input: {}, by },
		ctx,
	);
	const board = await store.make(
		{ workspace: session, kind: BoardKind.name, name: "Sketch of the lens", input: {}, by },
		ctx,
	);
	await page.open(`/w/${store.pi}/${project}/${session}?app=pi.coding.app`);
	await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
	return {
		...page,
		store,
		project,
		session,
		by,
		plan,
		board,
		done: async () => {
			await endTerminals(store, [project], ctx);
			await page.close(ctx);
		},
	};
}

it("lists what the session has, opens it, and comes back a step at a time", { skip: BROWSER_SKIP }, async () => {
	const { browser, plan, done } = await onSession(ALONE, PHONE);
	try {
		assert.equal(await browser.evaluate(has("[data-coding-strip]")), false, "no strip of tabs");
		const before = (await browser.history()).index;
		await browser.screenshot(join(SHOTS, "session-drawer-chat.png"));
		await browser.click("[data-session-drawer-open]");
		await browser.wait(OPEN);
		await browser.settled("[data-session-drawer]");
		await browser.wait(has(row(plan)));
		await browser.wait(`document.querySelector("[data-session-drawer] h2")?.textContent === "Fix the lamp"`);
		await browser.wait(`document.querySelector('${row("pi.vcs.changes")}')?.textContent.includes("+2")`);
		assert.equal(await browser.evaluate(sections), "things,workspace");
		const box = await browser.box("[data-session-drawer]");
		assert.deepEqual([box.x, box.width, box.height], [0, PHONE.width, PHONE.height], "it fills the screen");
		await browser.screenshot(join(SHOTS, "session-drawer-overview.png"));

		await browser.click(row(plan));
		await browser.wait(has(`[data-session-drawer-view="thing:${plan}"]`));
		await browser.wait(`!(${OPEN})`);
		await browser.screenshot(join(SHOTS, "session-drawer-document.png"));
		assert.equal((await browser.history()).index, before + 2, "a step for the overview, one for the document");

		await browser.back();
		await browser.wait(OPEN);
		await browser.wait(has(row(plan)));
		// From there, another: also one step further.
		await browser.click(row("pi.files.pane"));
		await browser.wait(has(`[data-session-drawer-view="side:pi.files.pane"]`));
		assert.equal((await browser.history()).index, before + 2);
		await browser.back();
		await browser.wait(OPEN);
		await browser.back();
		await browser.wait(CHAT);
		assert.equal((await browser.history()).index, before);

		// The header's own ways: to the overview, and straight to the chat.
		await browser.click("[data-session-drawer-open]");
		await browser.wait(OPEN);
		await browser.settled("[data-session-drawer]");
		await browser.click(row("pi.vcs.changes"));
		await browser.wait(has(`[data-session-drawer-view="side:pi.vcs.changes"]`));
		await browser.click("[data-session-drawer-view] [data-session-drawer-back]");
		await browser.wait(OPEN);
		assert.equal((await browser.history()).index, before + 1);
		await browser.click(row(plan));
		await browser.wait(has(`[data-session-drawer-view="thing:${plan}"]`));
		await browser.click("[data-session-drawer-view] [data-session-drawer-close]");
		await browser.wait(CHAT);
		assert.equal((await browser.history()).index, before);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("opens by a swipe toward the start, apart from the sidebar's", { skip: BROWSER_SKIP }, async () => {
	const { browser, done } = await onSession(WITH_OTHERS, PHONE);
	const SIDEBAR = has("[data-coding-drawer]");
	try {
		const before = (await browser.history()).index;
		assert.equal(await browser.evaluate(has("[data-title-bar]")), false, "the button leaves phone-bar its room");
		await browser.screenshot(join(SHOTS, "session-drawer-with-others.png"));
		await browser.swipe(300, 300, 40, 300);
		await browser.wait(OPEN);
		await browser.wait(`document.querySelector('${row("pi.vcs.changes")}')?.textContent.includes("+2")`);
		await browser.settled("[data-session-drawer]");
		assert.equal(await browser.evaluate(SIDEBAR), false);
		// The same way back, which leaves no step behind.
		await browser.swipe(60, 600, 360, 600);
		await browser.wait(CHAT);
		await browser.wait(`document.querySelector("[data-session-drawer-overview]") === null`);
		assert.equal((await browser.history()).index, before);

		await browser.swipe(120, 300, 360, 300);
		await browser.wait(SIDEBAR);
		await browser.settled("[data-coding-drawer]");
		assert.equal(await browser.evaluate(OPEN), false);
		await browser.back();
		// Gone, not only going.
		await browser.wait(`document.elementFromPoint(300, 300)?.closest("[data-coding-area]") != null`);

		// From the overview's own step too, where the drawer was opened by Back.
		await browser.swipe(300, 300, 40, 300);
		await browser.wait(OPEN);
		await browser.settled("[data-session-drawer]");
		await browser.click(row("pi.files.pane"));
		await browser.wait(has(`[data-session-drawer-view="side:pi.files.pane"]`));
		await browser.wait(`document.querySelector("[data-session-drawer-view]").getBoundingClientRect().top === 0`);
		await browser.screenshot(join(SHOTS, "session-drawer-files.png"));
		// Over a view, the sidebar's swipe is the way back.
		await browser.swipe(120, 600, 360, 600);
		await browser.wait(OPEN);
		assert.equal(await browser.evaluate(SIDEBAR), false);
		assert.equal((await browser.history()).index, before + 1);
		await browser.settled("[data-session-drawer]");
		await browser.swipe(60, 600, 360, 600);
		await browser.wait(CHAT);
		assert.equal((await browser.history()).index, before);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("lists the subagents and the files left open", { skip: BROWSER_SKIP }, async () => {
	const spawn = callAnswer("codemode", {
		code: `return await tools.pi__subagents__tools__spawn({ name: "lens-check", task: "Check the lens" });`,
	});
	const { browser, done } = await onSession(ALONE, PHONE, [spawn, "Done."]);
	try {
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "Check the lens" });
		await browser.click("[data-composer-send]");
		await browser.wait(has("[data-subagents-summary]"));
		await browser.click("[data-session-drawer-open]");
		await browser.settled("[data-session-drawer]");
		await browser.click(row("pi.terminals.pane"));
		await browser.click("[data-terminals-new]");
		// Pi moves to the new terminal's own address once it runs.
		await browser.wait(`/pi\\.terminals\\.pane\\/./.test(location.pathname) && ${has("[data-terminal-input]")}`);
		await browser.click("[data-session-drawer-view] [data-session-drawer-back]");
		await browser.wait(OPEN);
		await browser.wait(`${sections} === "things,workspace,subagents"`);

		// A file, from the Files pane: its own view, which stays in the list until it is closed there.
		await browser.click(row("pi.files.pane"));
		await browser.wait(has("[data-files-pane], [data-session-drawer-view]"));
		await browser.evaluate(
			`new Promise((done) => { const find = () => { const file = [...document.querySelectorAll('[data-coding-strip-body^="side:"] button, [data-coding-strip-body^="side:"] [role=treeitem]')].find((each) => each.textContent.includes("lamp.ts")); if (file) { file.click(); done(true); } else setTimeout(find, 50); }; find(); })`,
		);
		await browser.wait(has(`[data-session-drawer-view^="side:pi.files.file"]`));
		await browser.screenshot(join(SHOTS, "session-drawer-file.png"));
		await browser.click("[data-session-drawer-view] [data-session-drawer-back]");
		await browser.wait(OPEN);
		await browser.wait(`${sections} === "views,things,workspace,subagents"`);
		await browser.screenshot(join(SHOTS, "session-drawer-full.png"));
		await browser.click("[data-session-drawer-close-view]");
		await browser.wait(`${sections} === "things,workspace,subagents"`);

		await browser.click(`[data-session-drawer-section="subagents"] [data-session-drawer-row]`);
		await browser.wait(has(`[data-session-drawer-view^="side:pi.subagents.pane"]`));
		await browser.wait(has('[data-coding-strip-body^="side:pi.subagents.pane"] [data-composer]'));
		await browser.screenshot(join(SHOTS, "session-drawer-subagent.png"));
		assert.equal(await browser.evaluate(has("[data-session-drawer-open]")), false, "the header is its way back");
		await browser.back();
		await browser.wait(OPEN);
		await browser.back();
		await browser.wait(CHAT);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("goes from a view the chat opened to the overview or the chat", { skip: BROWSER_SKIP }, async () => {
	const { browser, done } = await onSession(ALONE, PHONE);
	try {
		const { index: before, urls } = await browser.history();
		const chat = new URL(urls[before] ?? "");
		// As a link to it, or a reload, opens it: nothing of the drawer came before.
		chat.pathname += "/-/~side/pi.files.pane";
		await browser.open(chat.href);
		await browser.wait(has("[data-session-drawer-view]"));
		await browser.click("[data-session-drawer-view] [data-session-drawer-back]");
		await browser.wait(OPEN);
		await browser.click("[data-session-drawer] [data-session-drawer-close]");
		await browser.wait(CHAT);
		await browser.open(chat.href);
		await browser.wait(has("[data-session-drawer-view]"));
		await browser.swipe(120, 600, 360, 600);
		await browser.wait(CHAT);
		assert.equal(await browser.evaluate(has("[data-coding-drawer]")), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("starts a terminal session from its terminal", { skip: BROWSER_SKIP }, async () => {
	const { browser, store, project, session, plan, by, done } = await onSession(WITH_OTHERS, PHONE);
	const TERMINAL = `document.querySelector('[data-coding-area="side:pi.terminals.pane"]') !== null && !(${OPEN})`;
	const HEADER = has("[data-session-drawer-view]");
	try {
		const mark = { mark: TerminalMark.name, value: true, person: by.person };
		await store.setMark({ workspace: session, row: session, ...mark }, ctx);
		await browser.open(
			new URL(
				`/w/${store.pi}/${project}/${session}/-/~side/pi.terminals.pane?app=pi.coding.app`,
				await browser.evaluate<string>("location.href"),
			).href,
		);
		await browser.click("[data-terminals-new]");
		await browser.wait(`/pi\\.terminals\\.pane\\/./.test(location.pathname) && ${has("[data-terminal-input]")}`);
		const before = (await browser.history()).index;
		const at = await browser.evaluate<string>("location.pathname");
		assert.equal(await browser.evaluate(HEADER), false, "no header over the terminal");
		await browser.settled("[data-session-drawer-open]");
		await browser.screenshot(join(SHOTS, "session-drawer-terminal.png"));

		const chatIs = async (index: number) => {
			await browser.wait(CHAT);
			assert.equal((await browser.history()).index, index);
		};
		const terminalIs = async () => {
			await browser.wait(TERMINAL);
			assert.equal((await browser.history()).index, before);
			assert.equal(await browser.evaluate("location.pathname"), at, "the very terminal");
		};
		// A swipe to the right of the terminal opens the sidebar.
		await browser.swipe(120, 400, 360, 400);
		await browser.wait(has("[data-coding-drawer]"));
		await browser.settled("[data-coding-drawer]");
		await browser.back();
		await browser.wait(`document.elementFromPoint(300, 400)?.closest("[data-coding-area]") != null`);

		// To the left the chat, then the drawer; and all the way back.
		await browser.swipe(300, 400, 60, 400);
		await chatIs(before + 1);
		await browser.settled("[data-session-drawer-open]");
		await browser.screenshot(join(SHOTS, "session-drawer-terminal-chat.png"));
		await browser.swipe(300, 400, 60, 400);
		await browser.wait(OPEN);
		await browser.settled("[data-session-drawer]");
		await browser.wait(has(row(plan)));
		await browser.screenshot(join(SHOTS, "session-drawer-terminal-overview.png"));
		await browser.click(row(plan));
		await browser.wait(has(`[data-session-drawer-view="thing:${plan}"]`));
		assert.equal((await browser.history()).index, before + 3);
		await browser.swipe(120, 600, 360, 600);
		await browser.wait(OPEN);
		await browser.settled("[data-session-drawer]");
		await browser.swipe(60, 600, 360, 600);
		await chatIs(before + 1);
		await browser.wait(`document.elementFromPoint(120, 400)?.closest("[data-coding-area]") != null`);
		await browser.swipe(120, 400, 360, 400);
		await terminalIs();

		// Opened by the terminal's own button, the drawer and what it opens close to the terminal.
		const openDrawer = async () => {
			await browser.click("[data-session-drawer-open]");
			await browser.settled("[data-session-drawer]");
		};
		await openDrawer();
		await browser.click(row(plan));
		await browser.wait(has(`[data-session-drawer-view="thing:${plan}"]`));
		await browser.click("[data-session-drawer-view] [data-session-drawer-close]");
		await terminalIs();
		await openDrawer();
		await browser.click(row("chat"));
		await chatIs(before + 1);
		await openDrawer();
		await browser.click(row("pi.terminals.pane"));
		await terminalIs();
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("says that the agent opened something", { skip: BROWSER_SKIP }, async () => {
	const show = callAnswer("codemode", {
		code: `const things = await tools.pi__things__workspace__things({});
			const { thing } = things.find(({ name }) => name === "Plan for the lamp");
			return await tools.pi__things__workspace__open({ thing });`,
	});
	const { browser, plan, done } = await onSession(ALONE, PHONE, [show, "Done."]);
	const NEW = has("[data-session-drawer-unseen]");
	try {
		assert.equal(await browser.evaluate(NEW), false);
		await browser.click("[data-composer] [contenteditable]");
		await browser.call("Input.insertText", { text: "Show me the plan" });
		await browser.click("[data-composer-send]");
		await browser.wait(NEW);
		await browser.click("[data-session-drawer-open]");
		await browser.settled("[data-session-drawer]");
		await browser.wait(has(`${row(plan)} [role=img]`));
		await browser.click(row(plan));
		await browser.wait(has(`[data-session-drawer-view="thing:${plan}"]`));
		await browser.back();
		await browser.wait(OPEN);
		await browser.wait(`!${has(`${row(plan)} [role=img]`)}`);
		await browser.back();
		await browser.wait(`${CHAT} && !(${NEW})`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});

it("is there for a reader who may not write", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [ALONE],
			as: async (server, context) => {
				const store = await thingsStore(server.host, context);
				return person(server, { name: "Mia", in: [store.pi], role: "viewer" }, context);
			},
			viewport: PHONE,
			colorScheme: "dark",
		},
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const { person: maker } = await owner(server, ctx);
		const by = { kind: "person", person: maker } as const;
		const session = await store.makeWorkspace(
			{ workspace: store.pi, kind: SessionWorkspace.name, name: "Read only", input: { model: null }, by },
			ctx,
		);
		const note = await store.make(
			{ workspace: session, kind: DocumentKind.name, name: "A note", input: {}, by },
			ctx,
		);
		await page.open(`/w/${store.pi}/${session}?app=pi.coding.app`);
		await browser.wait(has("[data-session-drawer-open]"));
		assert.equal(await browser.evaluate(has("[data-composer]")), false);
		await browser.screenshot(join(SHOTS, "session-drawer-reader.png"));
		await browser.click("[data-session-drawer-open]");
		await browser.settled("[data-session-drawer]");
		await browser.wait(has(row(note)));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});

it("leaves a desktop as it is", { skip: BROWSER_SKIP }, async () => {
	const { browser, done } = await onSession(ALONE, DESKTOP);
	try {
		await browser.wait(has("[data-pane-tab]"));
		assert.equal(await browser.evaluate(has("[data-session-drawer-open]")), false);
		// A window widened while the overview was shown.
		const at = new URL(await browser.evaluate<string>("location.href"));
		at.pathname += "/-/~side/etienne.sessiondrawer.overview";
		await browser.open(at.href);
		await browser.wait(`!location.pathname.includes("~side") && ${has("[data-pane-tab]")}`);
		assert.equal(await browser.evaluate(`document.querySelectorAll("[data-pane-tab]").length`), 1);
		assert.deepEqual(browser.errors, []);
	} finally {
		await done();
	}
});
