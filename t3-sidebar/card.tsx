// One session in the list: T3 Code's two-line card (its name and time or status, then its project), or on the Snoozed
// and Settled shelves its one-line row. The whole of it is a link; hovering swaps the time for Snooze and Settle, a
// right click opens the menu: this sidebar's items, then the ones Pi gives any session (rename, share, move, archive…).

import { NAME_MAX } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	Menu,
	type Popup,
	SubdirectoryArrowRightIcon,
	TerminalIcon,
	useAction,
	useMessages,
	usePopup,
	usePreHold,
} from "@earendil-works/pi-roam/v1/web";
import type { RailModel } from "@earendil-works/pi-roam/v1/web/coding";
import { markOf, TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentType, type KeyboardEvent, memo, type ReactNode, useEffect, useRef, useState } from "react";
import { isTerminal } from "../terminal-sessions/contract.ts";
import { PinnedAt, SnoozedUntil } from "./contract.ts";
import {
	AlarmClockIcon,
	AlarmClockOffIcon,
	CheckIcon,
	DoneIcon,
	FailedIcon,
	InputIcon,
	PinIcon,
	PinOffIcon,
	UndoIcon,
	WorkingIcon,
} from "./icons.tsx";
import { messages } from "./messages.ts";
import { PressGroup, PressItem, PressMenu, usePressSheet } from "./press-menu.tsx";
import { ProjectIcon, useProjectIcon } from "./project-icon.tsx";
import { type Dialog, PiItems, RowDialog, useRowMenu } from "./row-menu.tsx";
import { type Session, type SessionActs, useSessionHref } from "./rows.ts";
import { FOREVER, type Shelf, type SnoozeChoice, snoozeChoices, timeOf } from "./shelves.ts";
import styles from "./sidebar.module.css";

type CardProps = {
	readonly session: Session;
	readonly shelf: Shelf;
	/** Shown under its parent, as a row of its card. */
	readonly nested?: boolean;
	/** The parent of a child that stands on its own. */
	readonly parent?: Session | undefined;
	readonly model: RailModel;
	readonly acts: SessionActs;
	readonly onArchive: (session: Session) => void;
	/** The key that opens it by its number, while its modifier is held. */
	readonly hint: string | undefined;
	/** The minute, for a working session's time and a snoozed one's. */
	readonly now: number;
};

export const Card = memo(function Card({
	session,
	shelf,
	nested = false,
	parent,
	model,
	acts,
	onArchive,
	hint,
	now,
}: CardProps) {
	const { t } = useMessages(messages);
	const preHold = usePreHold();
	const selected = model.state.useSelected(session.rail);
	const hrefOf = useSessionHref(model);
	const terminal = isTerminal(session);
	const context = usePopup();
	const snooze = usePopup();
	const [dialog, setDialog] = useState<Dialog>();
	// A double click asks for a rename before the menu's calls are held; it starts once they are.
	const [wantsRename, setWantsRename] = useState(false);
	const menu = useRowMenu(session.rail, model, context.open || dialog !== undefined || wantsRename);
	useEffect(() => {
		if (!wantsRename || menu.kind === "loading") return;
		setWantsRename(false);
		if (menu.kind !== "ready") return;
		for (const item of menu.items)
			if (item.kind === "dialog" && item.dialog.kind === "rename") setDialog(item.dialog);
	}, [wantsRename, menu]);
	const close = () => setDialog(undefined);
	const slim = nested || shelf === "snoozed" || shelf === "settled";
	const pinned = timeOf(session, PinnedAt) > 0;
	const working = session.attention === "working";
	const status = shelf === "snoozed" ? undefined : statusOf(session);
	const renaming = dialog?.kind === "rename" ? dialog : undefined;
	const end =
		shelf === "snoozed" ? (
			<span className={`${styles.status} ${styles.info}`}>
				<AlarmClockIcon />
				{wakes(timeOf(session, SnoozedUntil), now)}
			</span>
		) : status === undefined ? (
			<TimeAgo at={session.touchedAt} />
		) : (
			<span className={`${styles.status} ${styles[status.tone]}`} data-t3-status={status.word}>
				<status.Icon />
				{t(status.word)}
				{working ? since(session.touchedAt, now) : null}
			</span>
		);
	const title = renaming ? (
		<RenameField name={session.name} onEnd={close} rename={renaming.rename} />
	) : (
		<a
			aria-current={selected ? "page" : undefined}
			className={styles.title}
			data-coding-row={session.id}
			href={hrefOf(session)}
			onDoubleClick={(event) => {
				event.preventDefault();
				setWantsRename(true);
			}}
			onPointerDown={(event) => {
				if (event.button === 0) model.press(session.rail, preHold);
			}}
			title={session.name}
		>
			{session.name}
		</a>
	);
	const kind = terminal ? <TerminalIcon className={styles.terminal} data-t3-terminal="" /> : null;
	const pin = pinned ? (
		<IconAction act="unpin" label={t("unpin")} onClick={() => acts.pin(session, false)} pin>
			<PinIcon className={styles.pinRest} />
			<PinOffIcon className={styles.pinHover} />
		</IconAction>
	) : null;
	const controls = (
		<span className={styles.controls}>
			{shelf === "snoozed" ? (
				<IconAction act="wake" label={t("wake")} onClick={() => acts.snooze(session, 0)}>
					<AlarmClockOffIcon />
				</IconAction>
			) : shelf === "settled" ? (
				<IconAction act="unsettle" label={t("unsettle")} onClick={() => acts.settle(session, false)}>
					<UndoIcon />
				</IconAction>
			) : (
				<>
					<SnoozeMenu onPick={(until) => acts.snooze(session, until)} popup={snooze} />
					{working ? null : (
						<IconAction act="settle" label={t("settle")} onClick={() => acts.settle(session, true)}>
							<CheckIcon />
							{t("settle")}
						</IconAction>
					)}
				</>
			)}
		</span>
	);
	const slot = (
		<span className={styles.slot} data-open={snooze.open ? "" : undefined}>
			<span className={styles.rest}>{end}</span>
			{controls}
			{hint === undefined ? null : <kbd className={styles.hint}>{hint}</kbd>}
		</span>
	);
	const icon = nested ? (
		<SubdirectoryArrowRightIcon className={styles.childIcon} />
	) : (
		<ProjectIcon project={session.project} />
	);
	return (
		<li
			className={nested ? `${styles.item} ${styles.nested}` : styles.item}
			data-t3-nested={nested ? "" : undefined}
			data-t3-session={session.id}
			data-t3-shelf={shelf}
		>
			<PressMenu
				data={{ "data-t3-menu": "" }}
				Icon={useProjectIcon(session.project)}
				items={
					<CardItems acts={acts} session={session} shelf={shelf} snooze={() => snooze.onOpenChange(true)}>
						{terminal ? (
							<PressGroup>
								<PressItem href={model.linkOf(session.rail)} Icon={ChatBubbleIcon} id="chat">
									{t("showChat")}
								</PressItem>
							</PressGroup>
						) : null}
						<PiItems
							menu={menu}
							onArchive={() => onArchive(session)}
							onClose={() => context.onOpenChange(false)}
							onDialog={setDialog}
						/>
					</CardItems>
				}
				line={session.project?.name ?? t("noProject")}
				popup={context}
				render={
					<div
						className={slim ? `${styles.row} ${styles.slim}` : styles.row}
						data-selected={selected ? "" : undefined}
						data-working={shelf === "working" ? "" : undefined}
					/>
				}
				title={session.name}
			>
				{slim ? (
					<>
						{icon}
						{kind}
						{title}
						{pin}
						{slot}
					</>
				) : (
					<>
						<div className={styles.top}>
							{pin}
							{kind}
							{title}
							{slot}
						</div>
						<div className={styles.meta}>
							{icon}
							<span className={styles.truncate}>{session.project?.name ?? t("noProject")}</span>
							{parent === undefined ? null : (
								<>
									<SubdirectoryArrowRightIcon className={styles.childIcon} />
									<span
										className={styles.truncate}
										data-t3-parent={parent.id}
										title={t("childOf", parent.name)}
									>
										{parent.name}
									</span>
								</>
							)}
						</div>
					</>
				)}
			</PressMenu>
			<RowDialog dialog={dialog} onClose={close} removeText={t("removeText")} />
		</li>
	);
});

/** This sidebar's own items of a session's menu. In a sheet, Snooze puts its times in the place of them all. */
function CardItems({
	session,
	shelf,
	acts,
	snooze,
	children,
}: {
	readonly session: Session;
	readonly shelf: Shelf;
	readonly acts: SessionActs;
	/** Opens the card's own snooze menu. */
	readonly snooze: () => void;
	/** The items below them. */
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const sheet = usePressSheet();
	const [snoozing, setSnoozing] = useState(false);
	const pinned = timeOf(session, PinnedAt) > 0;
	if (snoozing)
		return (
			<PressGroup first>
				{snoozeChoices(new Date()).map(({ choice, until }) => (
					<PressItem Icon={AlarmClockIcon} id={choice} key={choice} onPick={() => acts.snooze(session, until)}>
						<SnoozeLabel choice={choice} until={until} />
					</PressItem>
				))}
			</PressGroup>
		);
	return (
		<>
			<PressGroup first>
				<PressItem Icon={pinned ? PinOffIcon : PinIcon} id="pin" onPick={() => acts.pin(session, !pinned)}>
					{t(pinned ? "unpin" : "pin")}
				</PressItem>
				{shelf === "settled" ? (
					<PressItem Icon={UndoIcon} id="unsettle" onPick={() => acts.settle(session, false)}>
						{t("unsettle")}
					</PressItem>
				) : session.attention === "working" ? null : (
					<PressItem Icon={CheckIcon} id="settle" onPick={() => acts.settle(session, true)}>
						{t("settle")}
					</PressItem>
				)}
				{shelf === "snoozed" ? (
					<PressItem Icon={AlarmClockOffIcon} id="wake" onPick={() => acts.snooze(session, 0)}>
						{t("wake")}
					</PressItem>
				) : shelf === "settled" ? null : (
					<PressItem
						Icon={AlarmClockIcon}
						id="snooze"
						onPick={sheet === undefined ? snooze : () => setSnoozing(true)}
						stays={sheet !== undefined}
					>
						{`${t("snooze")}…`}
					</PressItem>
				)}
			</PressGroup>
			{children}
		</>
	);
}

/** The name as a field: Enter or leaving it saves, Escape doesn't. */
function RenameField({
	name,
	rename,
	onEnd,
}: {
	readonly name: string;
	readonly rename: Extract<Dialog, { readonly kind: "rename" }>["rename"];
	readonly onEnd: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction();
	const field = useRef<HTMLInputElement>(null);
	const ended = useRef(false);
	useEffect(() => {
		field.current?.focus();
		field.current?.select();
	}, []);
	const save = async () => {
		const next = field.current?.value.trim() ?? "";
		if (ended.current) return;
		ended.current = true;
		if (next !== "" && next !== name) {
			const result = await action.run((ctx) => rename(next, ctx));
			if (result.kind === "failed") {
				ended.current = false;
				return;
			}
		}
		onEnd();
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") void save();
		else if (event.key === "Escape") {
			ended.current = true;
			onEnd();
		} else return;
		event.preventDefault();
		event.stopPropagation();
	};
	return (
		<input
			aria-invalid={action.error !== undefined}
			aria-label={t("rename")}
			className={styles.rename}
			defaultValue={name}
			maxLength={NAME_MAX}
			onBlur={() => void save()}
			onKeyDown={onKeyDown}
			ref={field}
			title={action.error}
		/>
	);
}

function SnoozeLabel({ choice, until }: { readonly choice: SnoozeChoice; readonly until: number }) {
	const { t, locale } = useMessages(messages);
	return (
		<span className={styles.snooze}>
			{t(choice)}
			{until === FOREVER ? null : (
				<span className={styles.when}>
					{new Intl.DateTimeFormat(locale, {
						weekday: choice === "week" ? "short" : undefined,
						hour: "numeric",
						minute: "2-digit",
					}).format(until)}
				</span>
			)}
		</span>
	);
}

function SnoozeMenu({ popup, onPick }: { readonly popup: Popup; readonly onPick: (until: number) => void }) {
	const { t } = useMessages(messages);
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={<button aria-label={t("snooze")} className={styles.control} title={t("snooze")} type="button" />}
			>
				<AlarmClockIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup data-t3-snooze="">
						{popup.open
							? snoozeChoices(new Date()).map(({ choice, until }) => (
									<Menu.Item key={choice} onClick={() => onPick(until)}>
										<SnoozeLabel choice={choice} until={until} />
									</Menu.Item>
								))
							: null}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

function IconAction({
	act,
	label,
	onClick,
	pin,
	children,
}: {
	readonly act: string;
	readonly label: string;
	readonly onClick: () => void;
	readonly pin?: true;
	readonly children: ReactNode;
}) {
	return (
		<button
			aria-label={label}
			className={pin ? styles.pin : styles.control}
			data-t3-act={act}
			onClick={onClick}
			title={label}
			type="button"
		>
			{children}
		</button>
	);
}

type Status = {
	readonly word: "working" | "input" | "failed" | "done";
	readonly tone: "info" | "input" | "error" | "success";
	readonly Icon: ComponentType;
};

/** What a session's card says in its time's place; nothing for a quiet one. */
function statusOf(session: Session): Status | undefined {
	if (session.attention === "needs-you") return { word: "input", tone: "input", Icon: InputIcon };
	switch (markOf(session.row)) {
		case "working":
			return { word: "working", tone: "info", Icon: WorkingIcon };
		case "failed":
			return { word: "failed", tone: "error", Icon: FailedIcon };
		case "unread":
			return { word: "done", tone: "success", Icon: DoneIcon };
		case "idle":
			return undefined;
	}
}

/** The minutes since `from` as " 4m" or " 1h 4m"; nothing under one. */
function since(from: number, now: number): string {
	const minutes = Math.floor((now - from) / 60_000);
	if (minutes < 1) return "";
	return minutes < 60 ? ` ${minutes}m` : ` ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** How long until `until`, in its largest unit. */
function wakes(until: number, now: number): string {
	if (until >= FOREVER) return "∞";
	const minutes = Math.max(1, Math.ceil((until - now) / 60_000));
	if (minutes < 60) return `${minutes}m`;
	return minutes < 24 * 60 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / (24 * 60))}d`;
}
