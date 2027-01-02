// One backup: the Pi read, and its file proposed to the repository when it changed there.

import type { Run } from "./git.ts";
import { fileOnMain, type Outcome, propose, type Target, type Waiting } from "./github.ts";
import { fileText, type Snapshot, secretIn } from "./places.ts";

/** What a backup starts from: this Pi's file as deployed (`undefined`: none), and the texts it proposed itself. */
export type Known = { readonly deployed: string | undefined; readonly proposed: readonly string[] };

/** Why a backup didn't run. Its message is for people, and holds no value of the file. */
export class NotBackedUp extends Error {}

/**
 * Backs up `snapshot`. `proposing` hears the text before the repository does. Refused when the repository's file is
 * neither this Pi's nor of the plugin's making: someone changed it there, and a backup would undo that.
 */
export async function backUp(
	run: Run,
	target: Target,
	snapshot: Snapshot,
	{ deployed, proposed }: Known,
	proposing: (text: string) => Promise<void>,
	waiting: Waiting,
): Promise<Outcome> {
	const leak = secretIn(snapshot);
	if (leak !== undefined) throw new NotBackedUp(`${leak} looks like it holds a secret: nothing left this machine`);
	const text = fileText(snapshot);
	const main = await fileOnMain(run, target);
	if (main.text !== undefined) {
		const there = canonical(main.text);
		if (there === text) return { kind: "unchanged", text: "nothing changed" };
		if (there !== deployed && !proposed.includes(there))
			throw new NotBackedUp(
				`${target.path} was changed in ${target.repository} and this Pi doesn't have that yet: deploy it first`,
			);
	}
	await proposing(text);
	return await propose(run, target, main, text, waiting);
}

/** A file's text as the plugin writes it, so that how it is laid out is no change. */
function canonical(text: string): string {
	try {
		return fileText(JSON.parse(text));
	} catch {
		return text;
	}
}
