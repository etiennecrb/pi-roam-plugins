// What outlives a restart: the entries made once, the texts proposed last, and how the last backup went.

import {
	arr,
	bool,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { configBackupPlugin } from "./plugin.ts";

const Kept = obj({
	/** The keys of the entries made here or backed up from here: never made again. */
	made: arr(str()),
	/** The last two texts proposed: the repository's file is one of them, unless someone changed it there. */
	proposed: arr(str()),
	triedAt: int(),
	/** Whether a backup ever went through. */
	succeeded: bool(),
	/** Whether the last one didn't. */
	failed: bool(),
	/** How the last one went, for people. */
	said: str(),
});

type Kept = Static<typeof Kept>;

const KeptDocument = configBackupPlugin.document("kept", {
	version: 1,
	schema: Kept,
	initial: (): Kept => ({ made: [], proposed: [], triedAt: 0, succeeded: false, failed: false, said: "none yet" }),
	persist: true,
	checkpointWhen: () => true,
});

/** The plugin's store. Server code of this plugin only: it checks no caller. */
export const BackupStore = configBackupPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		kept: Kept,
		/** Remembers entry `key` as made. */
		made: method(obj({ key: str() })),
		/** Remembers `text` as proposed, and the entries in it as made. */
		proposing: method(obj({ text: str(), keys: arr(str()) })),
		/** Remembers how a backup went. */
		tried: method(obj({ at: int(), failed: bool(), said: str() })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(BackupStore, (_params, self) => {
		const kept = self.document(KeptDocument);
		return {
			kept: self.derive([kept], ([value]) => value),
			made: ({ key }, ctx) =>
				self.tx(async (tx) => {
					const draft = await tx.draft(kept);
					if (!draft.made.includes(key)) draft.made.push(key);
					return null;
				}, ctx),
			proposing: ({ text, keys }, ctx) =>
				self.tx(async (tx) => {
					const draft = await tx.draft(kept);
					// The one before may still be the repository's.
					draft.proposed = [...draft.proposed.slice(-1), text];
					draft.made = [...new Set([...draft.made, ...keys])];
					return null;
				}, ctx),
			tried: ({ at, failed, said }, ctx) =>
				self.tx(async (tx) => {
					const draft = await tx.draft(kept);
					draft.triedAt = at;
					draft.failed = failed;
					draft.succeeded = draft.succeeded || !failed;
					draft.said = said;
					return null;
				}, ctx),
		};
	});
}
