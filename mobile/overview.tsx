// The drawer's content: everything of the session, a section for each sort of it, each only when it has something. A row
// opens Pi's own view of what it names.

import { IconButton } from "@earendil-works/elanor-react";
import { NO_TIME, type SessionId } from "@earendil-works/pi-roam/v1";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ChatBubbleIcon,
	CloseIcon,
	SmartToyIcon,
	useKindIcon,
	useManagedThings,
	useMessages,
	useMessageText,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import type { SessionTab, SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { FilesPane } from "@earendil-works/pi-roam/v1/web/files";
import {
	SessionMark,
	TimeAgo,
	useConversationLocation,
	useSessionAgent,
} from "@earendil-works/pi-roam/v1/web/sessions";
import { SubagentPane } from "@earendil-works/pi-roam/v1/web/subagents";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { type SessionPart, SessionParts, useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import type { ComponentType, ReactNode } from "react";
import { useChanges } from "./changes.ts";
import styles from "./drawer.module.css";
import { messages } from "./messages.ts";
import { isOverview } from "./overview-step.tsx";

/** Opens something from the drawer: `act`, as a step after it. */
type Open = (act: () => void) => void;
type SidePart = Extract<SessionPart, { readonly slot: "side" }>;

type OverviewProps = {
	/** None where Pi doesn't say it: what needs it is left out. */
	readonly session: SessionId | undefined;
	readonly tabs: SessionTabs;
	readonly open: boolean;
	readonly pick: Open;
	readonly onMake: (() => void) | undefined;
	/** The ways to a terminal session's chat and terminal. */
	readonly onChat: (() => void) | undefined;
	readonly onTerminal: (() => void) | undefined;
};

export function Overview(props: OverviewProps) {
	const { session } = props;
	return session === undefined ? (
		<Sections {...props} subagents={[]} />
	) : (
		<SessionSections {...props} session={session} />
	);
}

function SessionSections(props: OverviewProps & { readonly session: SessionId }) {
	const agent = useSessionAgent(props.session, SUBAGENTS);
	return <Sections {...props} subagents={agent.kind === "ready" ? agent.held.data.subagents.rows : []} />;
}

const SUBAGENTS = ["subagents"] as const;

function Sections({
	session,
	tabs,
	open,
	pick,
	onMake,
	onChat,
	onTerminal,
	subagents,
}: OverviewProps & { readonly subagents: readonly SubagentRow[] }) {
	const { t } = useMessages(messages);
	const text = useMessageText();
	const parts = (useRegistry(SessionParts) ?? []).filter((part): part is SidePart => part.slot === "side");
	const panes = parts.filter((part) => part.opens === "menu").sort((a, b) => placeOf(a) - placeOf(b));
	const subagent = parts.find((part) => part.part === SubagentPane.part);
	// What a section below lists isn't told twice. A view doesn't say which part it is, but by its icon and its name.
	const views = tabs.views.filter((view) => {
		if (view.kind === "transcript" || isOverview(view)) return false;
		if (view.kind === "thing") return session === undefined;
		if (view.icon === subagent?.icon && subagents.some((row) => row.name === view.title)) return false;
		return !panes.some((pane) => pane.icon === view.icon && text(pane.title) === view.title);
	});
	return (
		<div className={styles.sections} data-session-drawer-overview="">
			{onChat === undefined ? null : (
				<ul className={styles.list} data-session-drawer-section="chat">
					<Row Icon={ChatBubbleIcon} id="chat" name={t("chat")} onOpen={onChat} />
				</ul>
			)}
			<OpenViews pick={pick} tabs={tabs} views={views} />
			{session === undefined ? (
				<Things onMake={onMake} pick={pick} tabs={tabs} things={tabs.things} />
			) : (
				<SessionThings onMake={onMake} pick={pick} session={session} tabs={tabs} />
			)}
			<Workspace onTerminal={onTerminal} open={open} panes={panes} pick={pick} session={session} tabs={tabs} />
			<Subagents pick={pick} rows={subagents} />
		</div>
	);
}

/** The panes of the session's work come first, then the others as Pi has them. */
const FIRST: readonly string[] = [ChangesPaneToken.part, FilesPane.part, TerminalsPane.part];
const placeOf = ({ part }: SidePart): number => (FIRST.includes(part) ? FIRST.indexOf(part) : FIRST.length);

function Section({
	name,
	title,
	children,
}: {
	readonly name: string;
	readonly title: string;
	readonly children: ReactNode;
}) {
	return (
		<section data-session-drawer-section={name}>
			<h3 className={styles.heading}>{title}</h3>
			<ul className={styles.list}>{children}</ul>
		</section>
	);
}

function Row({
	id,
	Icon,
	name,
	meta,
	unseen = false,
	end,
	onOpen,
}: {
	/** What a test finds it by. */
	readonly id: string;
	readonly Icon: ComponentType | undefined;
	readonly name: string;
	readonly meta?: ReactNode;
	readonly unseen?: boolean;
	readonly end?: ReactNode;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<li className={styles.row}>
			<button className={styles.item} data-session-drawer-row={id} onClick={onOpen} type="button">
				<span className={styles.icon}>{Icon === undefined ? null : <Icon />}</span>
				<span className={styles.name}>{name}</span>
				{unseen ? <span aria-label={t("new")} className={styles.new} role="img" /> : null}
				{meta === undefined ? null : <span className={styles.meta}>{meta}</span>}
			</button>
			{end}
		</li>
	);
}

function OpenViews({
	views,
	tabs,
	pick,
}: {
	readonly views: readonly SessionTab[];
	readonly tabs: SessionTabs;
	readonly pick: Open;
}) {
	const { t } = useMessages(messages);
	if (views.length === 0) return null;
	return (
		<Section name="views" title={t("openViews")}>
			{views.map((view) => (
				<Row
					end={
						<IconButton
							aria-label={t("closeView", view.title)}
							data-session-drawer-close-view={view.pane}
							hierarchy="tertiary"
							onClick={() => tabs.close([view.pane])}
						>
							<CloseIcon />
						</IconButton>
					}
					Icon={view.icon}
					id={view.pane}
					key={view.pane}
					name={view.title}
					onOpen={() => pick(() => tabs.show(view.pane))}
					unseen={view.unseen}
				/>
			))}
		</Section>
	);
}

type ThingsProps = { readonly tabs: SessionTabs; readonly pick: Open; readonly onMake: (() => void) | undefined };

/** The session's documents, boards and the like, open or not, but those that make it work, as its agent. */
function SessionThings({ session, ...props }: ThingsProps & { readonly session: SessionId }) {
	const things = useManagedThings(session, HERE);
	if (things.kind === "unavailable") return <Things {...props} things={NO_THINGS} />;
	if (things.kind !== "ready") return <Things {...props} things={things} />;
	return <Things {...props} things={{ kind: "ready", rows: things.rows.filter((row) => !row.fixed) }} />;
}

const HERE = { from: "here" } as const;
const NO_THINGS = { kind: "ready", rows: [] } as const;

function Things({ things, tabs, pick, onMake }: ThingsProps & { readonly things: SessionTabs["things"] }) {
	const { t } = useMessages(messages);
	const iconOf = useKindIcon();
	const rows = things.kind === "ready" ? things.rows : [];
	if (things.kind !== "failed" && rows.length === 0 && onMake === undefined) return null;
	return (
		<Section name="things" title={t("things")}>
			{rows.map(({ thing, kind, name }) => (
				<Row
					Icon={iconOf(kind)}
					id={thing}
					key={thing}
					name={name}
					onOpen={() => pick(() => tabs.open({ kind: "thing", thing }))}
					unseen={tabs.views.some((view) => view.kind === "thing" && view.unseen && view.title === name)}
				/>
			))}
			{things.kind === "failed" ? <li className={styles.failed}>{`${t("thingsFailed")} ${things.error}`}</li> : null}
			{onMake === undefined ? null : <Row Icon={AddIcon} id="new" name={t("add")} onOpen={onMake} />}
		</Section>
	);
}

/** The panes a desktop's "+" offers, Pi's and other plugins': each with what it holds, where that can be told. */
function Workspace({
	session,
	panes,
	tabs,
	open,
	pick,
	onTerminal,
}: {
	readonly session: SessionId | undefined;
	readonly onTerminal: (() => void) | undefined;
	readonly panes: readonly SidePart[];
	readonly tabs: SessionTabs;
	readonly open: boolean;
	readonly pick: Open;
}) {
	const { t } = useMessages(messages);
	const text = useMessageText();
	if (panes.length === 0) return null;
	return (
		<Section name="workspace" title={t("workspace")}>
			{panes.map((pane) => {
				const row: PaneRowProps = {
					Icon: pane.icon,
					id: pane.part,
					name: text(pane.title),
					onOpen:
						onTerminal !== undefined && pane.part === TerminalsPane.part
							? onTerminal
							: () => pick(() => tabs.open({ kind: "part", part: pane.part })),
				};
				if (session === undefined) return <Row key={pane.part} {...row} />;
				switch (pane.part) {
					case ChangesPaneToken.part:
						return <ChangesRow key={pane.part} open={open} row={row} session={session} />;
					case FilesPane.part:
						return <FilesRow key={pane.part} row={row} session={session} />;
					default:
						return <Row key={pane.part} {...row} />;
				}
			})}
		</Section>
	);
}

type PaneRowProps = {
	readonly id: string;
	readonly Icon: ComponentType;
	readonly name: string;
	readonly onOpen: () => void;
};
type PaneRow = { readonly session: SessionId; readonly row: PaneRowProps };

/** Gone where nothing changed, or outside a repository. */
function ChangesRow({ session, row, open }: PaneRow & { readonly open: boolean }) {
	const { t } = useMessages(messages);
	const changes = useChanges(session, open);
	if (changes === undefined) return <Row {...row} />;
	if (changes.kind === "none") return null;
	if (changes.kind === "commits") return <Row {...row} meta={t("commits", changes.commits)} />;
	return (
		<Row
			{...row}
			meta={
				<>
					{t("changedFiles", changes.files)} <span className={styles.added}>{`+${changes.additions}`}</span>{" "}
					<span className={styles.removed}>{`−${changes.deletions}`}</span>
				</>
			}
		/>
	);
}

/** With the folder the session works in. */
function FilesRow({ session, row }: PaneRow) {
	const where = useConversationLocation(session, undefined);
	const folder = where.kind === "ready" ? where.chosen?.folder : undefined;
	return <Row {...row} meta={folder?.split(/[/\\]/).findLast((part) => part !== "")} />;
}

function Subagents({ rows, pick }: { readonly rows: readonly SubagentRow[]; readonly pick: Open }) {
	const { t } = useMessages(messages);
	const openConversation = useOpenConversation();
	if (rows.length === 0 || openConversation === undefined) return null;
	return (
		<Section name="subagents" title={t("subagents")}>
			{rows.map((row) => (
				<Row
					Icon={SmartToyIcon}
					id={row.conversation}
					key={row.conversation}
					meta={<SubagentState row={row} />}
					name={row.name}
					onOpen={() => pick(() => openConversation(row.conversation))}
				/>
			))}
		</Section>
	);
}

function SubagentState({ row: { run, lastActivityAt } }: { readonly row: SubagentRow }) {
	if (run.kind === "failed") return <SessionMark reason={run.reason} status="failed" />;
	if (isWorking({ run, lastActivityAt })) return <SessionMark status="working" />;
	return <TimeAgo at={lastActivityAt} />;
}

/** One idle before its first activity is starting, as Pi's own list has it. */
const isWorking = ({ run, lastActivityAt }: Pick<SubagentRow, "run" | "lastActivityAt">): boolean =>
	run.kind === "busy" || (run.kind === "idle" && lastActivityAt === NO_TIME);
