// A session's children on the page: a chip under its composer that counts them, and the pane it opens, which lists them
// with how each one is and its latest answer. In a child, a chip leads back to its parent.

import { Chip, Text } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	ForumIcon,
	SubdirectoryArrowRightIcon,
	useHeld,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	type ComposerButtonProps,
	type SidePartProps,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import styles from "./children.module.css";
import { type Child, type Ending, Family } from "./contract.ts";
import { messages } from "./messages.ts";
import { ChildrenPane } from "./pane.ts";

const FAMILY = ["parent", "children"] as const;
const INFO = ["info"] as const;
const CHILDREN = ["children"] as const;

type State = "working" | Ending;
type Row = Child & { readonly state: State };

/** `children`, each with its name and state now, where the reader is let in on it: else as its parent was told. */
function useRows(session: SessionId, children: readonly Child[]): readonly Row[] {
	const own = useWorkspace(session, INFO);
	const place = own.kind === "ready" ? (own.held.data.info.parent ?? undefined) : undefined;
	const beside = useWorkspace(place, CHILDREN);
	const sessions = beside.kind === "ready" ? beside.held.data.children.rows : undefined;
	return useMemo(() => {
		const live = new Map(sessions?.map((row) => [row.workspace as string, row]));
		return children.map((child) => {
			const row = live.get(child.session);
			const works = row?.presence.kind === "present" && row.presence.attention === "working";
			const state = works || child.last === undefined ? "working" : child.last.ending;
			return { ...child, name: row?.name || child.name, state };
		});
	}, [sessions, children]);
}

/** Under the composer: the parent's chip in a child, the children's in a parent, none elsewhere. */
export function FamilyChip({ where }: ComposerButtonProps) {
	const { session } = where;
	return session === undefined ? null : <Chips session={session} />;
}

function Chips({ session }: { readonly session: SessionId }) {
	const hold = useHeld(Family, { session }, FAMILY);
	if (hold.kind !== "ready") return null;
	const { parent, children } = hold.held.data;
	return (
		<>
			{parent === null ? null : <ParentChip parent={parent} />}
			{children.length === 0 ? null : <ChildrenChip list={children} session={session} />}
		</>
	);
}

/** None where the reader isn't let in on the parent, or it is archived. */
function ParentChip({ parent }: { readonly parent: WorkspaceId }) {
	const { t } = useMessages(messages);
	const { href } = useLinks();
	const hold = useWorkspace(parent, INFO);
	if (hold.kind !== "ready") return null;
	return (
		<Chip.Root
			className={styles.chip}
			data-orchestrator-parent={parent}
			render={
				// biome-ignore lint/a11y/useAnchorContent: the chip gives it its content.
				<a href={href({ kind: "workspace", workspace: parent })} title={t("openParent")} />
			}
		>
			<Chip.Icon>
				<SubdirectoryArrowRightIcon />
			</Chip.Icon>
			<span className={styles.truncate}>{t("childOf", hold.held.data.info.name)}</span>
		</Chip.Root>
	);
}

function ChildrenChip({ session, list }: { readonly session: SessionId; readonly list: readonly Child[] }) {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const rows = useRows(session, list);
	const working = rows.filter(({ state }) => state === "working").length;
	// Where a session shows without its area there is no pane to open: the count alone.
	const button = side === undefined ? undefined : <button onClick={() => side.open(ChildrenPane)} type="button" />;
	return (
		<Chip.Root className={styles.chip} data-orchestrator-chip={working} {...(button && { render: button })}>
			<Chip.Icon>
				<ForumIcon />
			</Chip.Icon>
			<span className={styles.truncate}>{t("childrenOf", rows.length, working)}</span>
		</Chip.Root>
	);
}

/** The pane. */
export function ChildrenList({ session }: SidePartProps<undefined>) {
	const { t } = useMessages(messages);
	const hold = useHeld(Family, { session }, CHILDREN);
	switch (hold.kind) {
		case "loading":
			return <Text className={styles.quiet}>{t("loading")}</Text>;
		case "failed":
			return <ErrorLine text={hold.error} />;
		case "unavailable":
			return <ErrorLine text={hold.why} />;
		case "ready":
			return <Rows list={hold.held.data.children} session={session} />;
	}
}

function Rows({ session, list }: { readonly session: SessionId; readonly list: readonly Child[] }) {
	const { t } = useMessages(messages);
	const { href } = useLinks();
	const rows = useRows(session, list);
	if (rows.length === 0) return <Text className={styles.quiet}>{t("noChildren")}</Text>;
	return (
		<ul className={styles.list} data-orchestrator-list="">
			{rows.map(({ session: child, name, state, last }) => (
				<li key={child}>
					<a
						className={styles.row}
						data-orchestrator-child={child}
						data-state={state}
						href={href({ kind: "workspace", workspace: child })}
					>
						<span className={styles.top}>
							<span className={styles.name}>{name}</span>
							<span className={styles.state}>{t(state)}</span>
							{last === undefined ? null : <TimeAgo at={last.at} />}
						</span>
						{last === undefined || last.text === "" ? null : <span className={styles.last}>{last.text}</span>}
					</a>
				</li>
			))}
		</ul>
	);
}
