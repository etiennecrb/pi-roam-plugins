// Archiving by itself what stayed settled for some days, as many as the person says in the sidebar's Settings. The page
// does it, while the sidebar shows: a settled session is one person's, so nobody else's Pi knows of it.

import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { ErrorLine, RowNote, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useCallback, useState } from "react";
import { ArchiveAfter, DAYS_MAX } from "./archive-after.ts";
import { ArchiveSession } from "./archive-session.tsx";
import { dueOf, type Parents } from "./family.ts";
import { messages } from "./messages.ts";
import type { Session } from "./rows.ts";
import styles from "./sidebar.module.css";

/** How long one that couldn't go (a command runs in it) is left alone before the next try. */
const RETRY = 60 * 60_000;

/** Archives what is due of `sessions`, one after the other; never the one `open`. */
export function AutoArchive({
	sessions,
	parents,
	open,
	now,
}: {
	readonly sessions: readonly Session[];
	readonly parents: Parents;
	readonly open: string | undefined;
	readonly now: number;
}) {
	const days = useKnownDays();
	const [tried, setTried] = useState<ReadonlyMap<string, number>>(new Map());
	const next =
		days === undefined
			? undefined
			: dueOf(sessions, parents, days, now).find(
					(session) => session.id !== open && now - (tried.get(session.id) ?? 0) >= RETRY,
				);
	const id = next?.id;
	const end = useCallback(() => {
		if (id !== undefined) setTried((before) => new Map(before).set(id, Date.now()));
	}, [id]);
	return next === undefined ? null : (
		<ArchiveSession key={next.id} onClose={end} onDone={end} onFailed={end} session={next} unasked />
	);
}

/** The preference once the Pi told it: `usePreference` answers the default until then, which may be less than theirs. */
function useKnownDays(): number | undefined {
	const hold = useHeld(MyPreferences, { key: ArchiveAfter.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	return current?.version === ArchiveAfter.version && typeof current.value === "number" ? current.value : undefined;
}

const CURRENT = ["current"] as const;

/** The number of days in Settings. It is saved on Enter or on leaving the field: 3 on the way to 30 archives nothing. */
export function ArchiveAfterField() {
	const { t } = useMessages(messages);
	const [days, setDays] = usePreference(ArchiveAfter);
	const [draft, setDraft] = useState<string>();
	const action = useAction();
	const save = () => {
		if (draft === undefined) return;
		const next = Number(draft);
		setDraft(undefined);
		if (draft.trim() === "" || !Number.isInteger(next) || next < 0 || next > DAYS_MAX || next === days) return;
		void action.run((ctx) => setDays(next, ctx));
	};
	return (
		<>
			<label className={styles.days}>
				{t("archiveAfter")}
				<input
					className={styles.field}
					data-t3-archive-after=""
					inputMode="numeric"
					max={DAYS_MAX}
					min={0}
					onBlur={save}
					onChange={(event) => setDraft(event.currentTarget.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") save();
					}}
					type="number"
					value={draft ?? days}
				/>
				{t("days")}
			</label>
			<RowNote>{t("archiveAfterNote")}</RowNote>
			<ErrorLine text={action.error} />
		</>
	);
}
