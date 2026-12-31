// The plugins' commands have no keys of their own, so a test gives the ones it presses, as a Pi's owner does: in the
// `keybindings.json` of its config folder.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

/** Gives the test server at `server` these keys, by command: a key, or one with the args it hands the command. */
export async function giveKeys(
	server: { readonly dataDir: string },
	keys: Readonly<Record<string, readonly (string | { readonly key: string; readonly args: unknown })[]>>,
): Promise<void> {
	const file = Object.fromEntries(Object.entries(keys).map(([command, add]) => [command, { add }]));
	await writeFile(join(server.dataDir, "keybindings.json"), JSON.stringify(file));
	// The server takes a change once it stayed the same for half a second, and says nothing.
	await delay(1500);
}
