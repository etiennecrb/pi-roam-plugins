// Archiving a session: out of the sidebar for everyone and its work stopped, until someone restores it in the sidebar's
// Settings. It asks first while a command runs in one of the session's terminals, as that doesn't come back. Settling one
// (`shelves.ts`) stops nothing.

import { type Context, sessionOf } from "@earendil-works/pi-roam/v1";
import { ConfirmSheet, useAction, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useRef, useState } from "react";
import { Commands, isTerminal } from "../terminal-sessions/contract.ts";
import { messages } from "./messages.ts";
import type { Session } from "./rows.ts";

const NO_READ = [] as const;

/** How long to wait for word on what runs in the terminals before asking anyway, in ms. */
const PATIENCE = 2000;

/** Whether a command runs in `session`, `unknown` where that can't be told; `undefined` while it is looked up. */
function useAsks(session: Session, unknown: boolean): boolean | undefined {
	const hold = useHeld(Commands, { session: sessionOf(session.id) }, NO_READ);
	const commands = hold.kind === "ready" ? hold.held.plain : undefined;
	const refused = hold.kind === "failed" || hold.kind === "unavailable";
	const { overlap } = useAction();
	/** The first answer stays: a dialog that shows doesn't go by itself. */
	const [asks, setAsks] = useState<boolean>();
	const answer = useCallback((busy: boolean) => setAsks((before) => before ?? busy), []);
	useEffect(() => {
		// Where nobody answers (the Terminal sessions plugin is off, a machine is slow), `unknown` says.
		const timer = setTimeout(() => answer(unknown), PATIENCE);
		return () => clearTimeout(timer);
	}, [unknown, answer]);
	useEffect(() => {
		if (refused) answer(unknown);
		else if (commands !== undefined)
			void overlap((ctx) => commands.running({}, ctx)).then((result) =>
				answer(result.kind === "failed" ? unknown : result.value),
			);
	}, [commands, refused, unknown, overlap, answer]);
	return asks;
}

/** Archives `session` as it mounts, once what allows it (its place) is held. */
export function ArchiveSession({
	session,
	onDone,
	onClose,
	onFailed,
	unasked,
}: {
	readonly session: Session;
	readonly onDone: () => void;
	/** Not archived after all. */
	readonly onClose: () => void;
	readonly onFailed: (why: string) => void;
	/** Nobody asked for it: left alone (`onClose`) where it would ask, and where what runs in it can't be told. */
	readonly unasked?: true;
}) {
	const { t } = useMessages(messages);
	const place = useWorkspace(session.row.parent, NO_READ);
	const { run } = useAction();
	const move = place.kind === "ready" ? place.held.can.move : undefined;
	const refused =
		place.kind === "failed"
			? place.error
			: place.kind === "unavailable" || (place.kind === "ready" && move === undefined)
				? t("notAvailable")
				: undefined;
	const archive = move && ((ctx: Context) => move.archiveWorkspace({ workspace: session.id, archived: true }, ctx));
	const asks = useAsks(session, unasked === true || isTerminal(session));
	const started = useRef(false);
	useEffect(() => {
		if (started.current) return;
		if (refused !== undefined) {
			started.current = true;
			onFailed(refused);
		} else if (asks === true && unasked) {
			started.current = true;
			onClose();
		} else if (asks === false && archive !== undefined) {
			started.current = true;
			void run(archive).then((result) => (result.kind === "failed" ? onFailed(result.error) : onDone()));
		}
	});
	if (asks !== true || unasked || archive === undefined) return null;
	return (
		<ConfirmSheet
			act={t("archive")}
			onClose={onClose}
			onConfirm={async (ctx) => {
				await archive(ctx);
				onDone();
			}}
			text={t("archiveText")}
			title={t("archiveTitle", session.name)}
		/>
	);
}
