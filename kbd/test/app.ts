// What the browser tests share: the app with the keys of the README's configuration, and the keyboard.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { endTerminals } from "../../test-support/end-terminals.ts";
import { giveKeys } from "../../test-support/give-keys.ts";

/** The README's own configuration, so that what it offers is what works. */
const README = await readFile(join(import.meta.dirname, "..", "README.md"), "utf8");
const CONFIGURATION = /```jsonc\n([\s\S]*?)```/.exec(README)?.[1]?.replace(/^\s*\/\/.*$/gm, "") ?? "";
const KEYS: Record<string, (string | { key: string; args: unknown })[]> = {
	...Object.fromEntries(
		Object.entries(JSON.parse(CONFIGURATION) as Record<string, { add: string[] }>).map(([id, { add }]) => [id, add]),
	),
	"etiennecrb.sidebar.settle-session": ["shift+q"],
};

/** The text of a composer, a terminal or the sidebar has the focus; which mode it is. */
export const COMPOSER = `(document.activeElement?.closest("[data-composer]") != null && document.activeElement.isContentEditable)`;
export const TERMINAL = `(document.activeElement?.matches("[data-terminal-input]") === true)`;
export const IN_SIDEBAR = `(document.activeElement?.closest("[data-coding-sidebar]") != null)`;
export const NORMAL = `(document.documentElement.dataset.kbdMode === "normal")`;
export const INSERT = `(document.documentElement.dataset.kbdMode === "insert")`;
/** What the terminal shown says. */
export const SCREEN = `(document.querySelector("[data-terminal-screen]")?.textContent ?? "")`;

const MODIFIERS: Readonly<Record<string, number>> = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const NAMED: Readonly<Record<string, { key: string; code: string; windowsVirtualKeyCode: number; text?: string }>> = {
	ctrl: { key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17 },
	enter: { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
	escape: { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 },
	tab: { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 },
	left: { key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 },
};

/** The page of a test server with `plugins` of this repository, and those keys; `why` it needs a server of its own. */
export async function openApp(plugins: readonly string[], why: string, script: readonly string[] = ["Done."]) {
	const page = await openPage(
		{
			plugins: [await copyPlugins(plugins), TEST_MODEL_PROVIDER],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: why,
		},
		ctx,
	);
	const { browser, server } = page;
	const store = await thingsStore(server.host, ctx);
	const by = { kind: "person", person: page.as.person } as const;
	const made: WorkspaceId[] = [];
	const provider = await testModelProvider(server, { workspace: store.pi, by: page.as, script }, ctx);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	await giveKeys(server, KEYS);

	const dispatch = async (type: "keyDown" | "keyUp", spec: string, held = 0) => {
		const parts = spec.split("+");
		const name = parts.pop() ?? "";
		const modifiers = parts.reduce((all, each) => all | (MODIFIERS[each] ?? 0), held);
		const letter = (modifiers & 8) === 0 ? name : name.toUpperCase();
		const { text, ...key } = NAMED[name] ?? {
			key: letter,
			code: /\d/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`,
			windowsVirtualKeyCode: name.toUpperCase().charCodeAt(0),
			text: letter,
		};
		// With Ctrl, Alt or Meta, a key writes nothing.
		const writes = type === "keyDown" && text !== undefined && (modifiers & ~8) === 0;
		await browser.call("Input.dispatchKeyEvent", { type, ...key, modifiers, ...(writes ? { text } : {}) });
	};

	return {
		browser,
		server,
		pi: store.pi,
		/** Presses keys one after the other, as `keybindings.json` writes them. */
		press: async (...keys: readonly string[]) => {
			for (const key of keys) {
				await dispatch("keyDown", key);
				await dispatch("keyUp", key);
			}
		},
		/** Holds Ctrl down, or lets it go. */
		holdCtrl: () => dispatch("keyDown", "ctrl", 2),
		letCtrlGo: () => dispatch("keyUp", "ctrl"),
		type: (text: string) => browser.call("Input.insertText", { text }),
		/** A project working in `folder`. */
		project: async (name: string, folder: string) => {
			const input = { folder, model: null };
			const id = await store.makeWorkspace({ workspace: store.pi, kind: Project.name, name, input, by }, ctx);
			made.push(id);
			return id;
		},
		session: async (name: string, workspace: WorkspaceId = store.pi) => {
			const id = await store.makeWorkspace(
				{ workspace, kind: SessionWorkspace.name, name, input: { model }, by },
				ctx,
			);
			if (workspace === store.pi) made.push(id);
			return id;
		},
		/** Shows a session, in normal mode. */
		show: async (...path: readonly WorkspaceId[]) => {
			await page.open(`/w/${[store.pi, ...path].join("/")}?app=pi.coding.app`);
			await browser.wait(`document.querySelector("[data-composer] [contenteditable]") !== null`);
			await browser.wait(`${NORMAL} && !${COMPOSER}`);
		},
		open: (path: string) => page.open(path),
		close: async () => {
			await endTerminals(store, made, ctx);
			await page.close(ctx);
		},
	};
}
