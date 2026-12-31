// A test server's close leaves its terminals' shells running, as a restart of Pi finds them again: enough test runs, and
// the machine has no terminal left for anyone. Pi ends a session's terminals once the session is archived.

import { setTimeout as delay } from "node:timers/promises";
import type { Context } from "@earendil-works/chord/context";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { thingsStore } from "@earendil-works/pi-roam/v1/testing";

/** Archives `workspaces`, sessions or the projects they are in, right below Global, and lets their shells end. */
export async function endTerminals(
	store: Awaited<ReturnType<typeof thingsStore>>,
	workspaces: readonly WorkspaceId[],
	ctx: Context,
): Promise<void> {
	for (const workspace of workspaces)
		await store.setArchived({ workspace, parent: store.pi, archived: true }, ctx);
	// The server says nothing once they ended.
	await delay(1500);
}
