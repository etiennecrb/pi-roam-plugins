// A project that works in sandboxes, in a real Pi with the Sprites plugin and a Fly of its tests' own.

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import type { Ctx, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SpritesPi } from "../../sprites/test/pi.ts";
import { keysOf, type Snapshot } from "../places.ts";
import { type Made, restore, restoreSandboxes } from "../restore.ts";
import { projectsBelow, takeSnapshot } from "../snapshot.ts";

const CLONE = "echo https://github.com/someone/garden > address\n";

let pi: SpritesPi;
before(
	async () => {
		pi = await SpritesPi.start();
	},
	{ timeout: 120_000 },
);
after(() => pi?.close());

const remembering = (keys = new Set<string>()): Made & { readonly keys: Set<string> } => ({
	keys,
	has: (key) => keys.has(key),
	add: async (key) => void keys.add(key),
});
const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => pi.asServer(fn);

it("gives a project its sandbox and its setup script, and reads the same back", async () => {
	const workspaces: Snapshot["workspaces"] = {
		Home: {
			sandbox: {},
			projects: {
				Garden: { sandbox: { setup: CLONE } },
				Shed: { folder: `${pi.server.home}/shed`, sandbox: { setup: "true\n" } },
				Yard: {},
			},
		},
	};
	const made = remembering();
	await asServer(async (ctx) => {
		assert.deepEqual(await restore(pi.server.home, { workspaces }, made, ctx), []);
		assert.deepEqual(await restoreSandboxes(workspaces, made, ctx), []);
		const home = (await projectsBelow(pi.pi, ctx)).get("Home")!;
		const garden = (await projectsBelow(home, ctx)).get("Garden")!;
		assert.deepEqual((await nearestDefaults(garden, ctx)).location, { kind: "scratch", machine: pi.machine });
		const now = await takeSnapshot("/nowhere", {}, ctx, made.has);
		assert.deepEqual(now.workspaces, workspaces);
		assert.deepEqual(
			keysOf({ workspaces }).filter((key) => !made.has(key)),
			[],
		);

		// Taken away here, it stays away, and the file follows.
		await pi.prepare(garden, "");
		assert.deepEqual(await restoreSandboxes(workspaces, made, ctx), []);
		const later = await takeSnapshot("/nowhere", { workspaces }, ctx, made.has);
		assert.deepEqual(later.workspaces?.Home?.projects?.Garden, { sandbox: {} });
	});
	assert.deepEqual(pi.server.errors, []);
});
