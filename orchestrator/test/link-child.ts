// Makes a session the child of another in the plugin's store, for a page's test: no agent runs.

import type { Context, EpochMs, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { TestServer } from "@earendil-works/pi-roam/v1/testing";
import type { Last } from "../contract.ts";
import { Store } from "../store.ts";

const TOLD: Last = { ending: "finished", text: "Done.", at: 1 as EpochMs };

export async function linkChild(
	host: TestServer["host"],
	parent: WorkspaceId,
	child: WorkspaceId,
	name: string,
	context: Context,
	last: Last | undefined = TOLD,
): Promise<void> {
	await host.root(async (ctx) => {
		const store = await ctx.get(Store, {});
		const call = `test:${child}`;
		await store.reserve({ call, parent: parent as SessionId, name, brief: "", atOnce: 20, working: [] }, ctx);
		// Told of everything to come: nothing is sent to the parent.
		if (last !== undefined)
			await store.told(
				{ call, last, owed: false, answeredAt: Number.MAX_SAFE_INTEGER, endedAt: Number.MAX_SAFE_INTEGER },
				ctx,
			);
		await store.made({ call, session: child as SessionId }, ctx);
	}, context);
}
