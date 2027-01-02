// The plugin on the server, for the server's life: each time the workspaces file is read, what this Pi lacks of it is
// made; then, once a day, the Pi is written back to the file's repository. One after the other, never both at once.

import {
	type Context,
	contribute,
	defineFacet,
	type PiRoamPrincipal,
	type Self,
	sleep,
} from "@earendil-works/pi-roam/v1";
import {
	type ConfigEntryReport,
	ConfigFiles,
	type ConfigState,
	configFile,
	ServerRuntime,
} from "@earendil-works/pi-roam/v1/server";
import { backUp, NotBackedUp } from "./backup.ts";
import { BackupFile, REPORTER, WorkspacesFile } from "./files.ts";
import { run } from "./git.ts";
import { fileText, keysOf, type Problem, readSnapshot, type Snapshot } from "./places.ts";
import { cloneMissing, type Made, restore, restoreSandboxes } from "./restore.ts";
import { isDue, minutesOf } from "./schedule.ts";
import { takeSnapshot } from "./snapshot.ts";
import { BackupStore, serveStore } from "./store.ts";

const MINUTE = 60_000;
const DEFAULT_AT = "04:00";

/** The workspaces file as this Pi has it, and what of it isn't here. */
type Filled = { readonly text: string | undefined; readonly snapshot: Snapshot; readonly complete: boolean };

export default defineFacet((host, facet) => {
	facet.contribute(ConfigFiles, [BackupFile, WorkspacesFile]);
	serveStore(host);
	contribute(host, REPORTER, keep);
});

function keep(self: Self<PiRoamPrincipal>): void {
	const runtime = self.registry(ServerRuntime);
	const store = self.get(BackupStore, {});
	const workspaces = configFile(self, WorkspacesFile);
	const target = configFile(self, BackupFile);
	const fileNow = self.follow(workspaces.attach);
	const targetNow = self.follow(target.attach);

	let filled: Filled | undefined;
	let line: Promise<unknown> = Promise.resolve();
	/** Runs `job` once those before it ended. */
	const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
		const next = line.then(job, job);
		line = next.catch(() => {});
		return next;
	};
	const madeWith = (ctx: Context): Made => ({
		has: (key) => store.kept.value.made.includes(key),
		add: async (key) => {
			await store.made({ key }, ctx);
		},
	});
	const fill = async (state: ConfigState<unknown, unknown>, ctx: Context) => {
		filled = undefined;
		const layer = state.layers.pi;
		const report = (problems: readonly Problem[]) => {
			const entries = problems.map(
				({ at, why }): ConfigEntryReport => ({ at, layer: "pi", status: "not-applied", text: why }),
			);
			workspaces.report({ generation: state.generation, reporter: REPORTER, entries });
		};
		// Unreadable: nothing is made from it, and nothing backed up over it.
		if (layer.kind === "unreadable") return report([]);
		const value = layer.kind === "read" ? layer.value : {};
		const { snapshot, problems: unread } = readSnapshot(value);
		const failed = await runtime.value!.host.root(
			(root) => restore(runtime.value!.home, snapshot, madeWith(ctx), root),
			ctx,
		);
		const problems = [...unread, ...failed];
		filled = {
			text: layer.kind === "read" ? fileText(value) : undefined,
			snapshot,
			complete: problems.length === 0,
		};
		report(problems);
	};

	const clone = async () => {
		for (const { at, why } of await cloneMissing(runtime.value!.home, filled?.snapshot.workspaces))
			console.warn(`cfg: ${at}: ${why}`);
	};

	/** What the file says of sandboxes, once there is a machine for them: a person makes one when they like. */
	const giveSandboxes = async (ctx: Context) => {
		const workspaces = filled?.snapshot.workspaces;
		const failed = await runtime.value!.host.root((root) => restoreSandboxes(workspaces, madeWith(ctx), root), ctx);
		for (const { at, why } of failed) console.warn(`cfg: ${at}: ${why}`);
	};

	/** Says how backups stand in `pi-roam config`, without a value of the file. */
	const tell = () => {
		const { generation, layers } = targetNow.value;
		const { said, failed } = store.kept.value;
		const entry: ConfigEntryReport = {
			at: "/repository",
			layer: "pi",
			status: failed ? "not-applied" : "applied",
			text: `last backup: ${said}`,
		};
		target.report({ generation, reporter: REPORTER, entries: layers.pi.kind === "read" ? [entry] : [] });
	};

	const backUpNow = async (to: { repository: string; path: string }, ctx: Context) => {
		const home = runtime.value!.home;
		let said: string;
		let failed = true;
		try {
			if (filled?.complete !== true)
				throw new NotBackedUp("not everything in the workspaces file could be made here: see `pi-roam config`");
			await clone();
			await giveSandboxes(ctx);
			const { snapshot: before, text: deployed } = filled;
			const waiting = new Set<string>();
			const snapshot = await runtime.value!.host.root(
				(root) => takeSnapshot(home, before, root, madeWith(ctx).has, waiting),
				ctx,
			);
			const outcome = await backUp(
				run,
				to,
				snapshot,
				{ deployed, proposed: store.kept.value.proposed },
				async (text) => {
					await store.proposing({ text, keys: keysOf(snapshot).filter((key) => !waiting.has(key)) }, ctx);
				},
				{ pause: (ms) => sleep(ms, ctx), now: Date.now },
			);
			said = outcome.text;
			failed = outcome.kind === "open";
		} catch (error) {
			ctx.abortSignal?.throwIfAborted();
			said = error instanceof Error ? error.message : String(error);
		}
		await store.tried({ at: Date.now(), failed, said: `${new Date().toISOString()}: ${said}` }, ctx);
		if (failed) console.warn(`cfg: ${said}`);
		tell();
	};

	/** The object's own context, once it is live: what changes before that is read then. */
	let own: Context | undefined;
	self.on(targetNow, () => {
		if (own !== undefined) tell();
	});
	self.on(fileNow, ({ value }) => {
		const ctx = own;
		if (ctx !== undefined)
			void inTurn(() => fill(value, ctx)).catch((error: unknown) => {
				if (ctx.abortSignal?.aborted !== true) console.error("cfg: the workspaces file:", error);
			});
	});
	self.onLive(async (ctx) => {
		own = ctx;
		tell();
		await inTurn(() => fill(fileNow.value, ctx));
		await inTurn(clone);
		for (;;) {
			await inTurn(() => giveSandboxes(ctx)).catch((error: unknown) => {
				ctx.abortSignal?.throwIfAborted();
				console.warn(`cfg: the sandboxes: ${error instanceof Error ? error.message : error}`);
			});
			const layer = targetNow.value.layers.pi;
			if (layer.kind === "read") {
				const { repository, path, at = DEFAULT_AT } = layer.value;
				const signedIn = await run("gh", ["auth", "token", "--hostname", "github.com"]).then(
					() => true,
					() => false,
				);
				// Before gh is signed in, nothing is tried: a Pi started only to check the file has no sign-in.
				if (signedIn && isDue(Date.now(), minutesOf(at)!, store.kept.value))
					await inTurn(() => backUpNow({ repository, path }, ctx));
			}
			await sleep(5 * MINUTE, ctx);
		}
	});
}
