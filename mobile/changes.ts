// What changed in the repository a session works in, in a line: the files not committed yet, else the branch's commits.

import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	type ChangedFile,
	type ChangedFiles,
	type StackRead,
	Vcs,
	type VcsRange,
} from "@earendil-works/pi-roam/v1/vcs";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useMemo, useState } from "react";

export type Changes =
	| { readonly kind: "files"; readonly files: number; readonly additions: number; readonly deletions: number }
	| { readonly kind: "commits"; readonly commits: number }
	| { readonly kind: "none" };

type Review = {
	stack(args: { at: Location }, ctx: Context): Promise<StackRead>;
	files(args: { at: Location; range: VcsRange }, ctx: Context): Promise<ChangedFiles>;
};

export async function readChanges(review: Review, at: Location, ctx: Context): Promise<Changes> {
	const read = await review.stack({ at }, ctx);
	if (read.kind === "none") return { kind: "none" };
	const { base, revisions } = read.stack;
	const working = revisions.find((entry) => entry.kind === "working")?.revision;
	if (working !== undefined) {
		const { files, folders } = await review.files({ at, range: { from: working, to: working } }, ctx);
		const sum = (count: (file: ChangedFile) => number) => files.reduce((total, file) => total + count(file), 0);
		return {
			kind: "files",
			files: files.length + folders.reduce((total, folder) => total + folder.files, 0),
			additions: sum((file) => file.additions),
			deletions: sum((file) => file.deletions),
		};
	}
	// Without a base, the list goes back to the repository's first commits.
	return base === null || revisions.length === 0 ? { kind: "none" } : { kind: "commits", commits: revisions.length };
}

/** The changes of `session`, read each time the drawer opens; none yet while they are read, nor if they can't be. */
export function useChanges(session: SessionId, open: boolean): Changes | undefined {
	const where = useConversationLocation(session, undefined);
	const chosen = where.kind === "ready" ? where.chosen : undefined;
	const hold = useHeld(Vcs, { session }, NOTHING);
	const review = hold.kind === "ready" ? hold.held.plain : undefined;
	const { overlap } = useAction();
	const [changes, setChanges] = useState<Changes>();
	const nowhere = useMemo((): Changes | undefined => (chosen === null ? { kind: "none" } : undefined), [chosen]);
	useEffect(() => {
		if (!open || review === undefined || chosen === undefined || chosen === null) return;
		let gone = false;
		void overlap((ctx) => readChanges(review, chosen, ctx)).then((read) => {
			if (!gone) setChanges(read.kind === "done" ? read.value : undefined);
		});
		return () => {
			gone = true;
		};
	}, [open, review, chosen, overlap]);
	return nowhere ?? changes;
}

const NOTHING = [] as const;
