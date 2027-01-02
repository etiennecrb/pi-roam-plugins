// The menu Pi gives a rail row (rename, share, move, archive…) in this sidebar's popups, and the dialogs it opens: one
// for the session cards and the projects of the project menu.

import {
	AddIcon,
	AddThing,
	ArchiveIcon,
	ConfirmSheet,
	DeleteIcon,
	EditIcon,
	ErrorLine,
	ManageDialog,
	MoveDialog,
	MoveUpIcon,
	PersonAddIcon,
	SettingsIcon,
	useAction,
	useMessages,
	useMessageText,
} from "@earendil-works/pi-roam/v1/web";
import type { RailModel, RailRow, RowMenu } from "@earendil-works/pi-roam/v1/web/coding";
import type { ComponentType } from "react";
import { messages } from "./messages.ts";
import { PressGroup, PressItem, usePressSheet } from "./press-menu.tsx";
import styles from "./sidebar.module.css";

type ReadyMenu = Extract<RowMenu, { readonly kind: "ready" }>;
type MenuItem = ReadyMenu["items"][number];
export type Dialog = Extract<MenuItem, { readonly kind: "dialog" }>["dialog"];

/** Pi's own menu for a row, its calls held only while something needs them. */
export function useRowMenu(row: RailRow, model: RailModel, held: boolean): RowMenu {
	const { menus } = model;
	const at = menus.levelsOf(row);
	const own = menus.source.useFacts(held ? at.own : undefined);
	const parent = menus.source.useFacts(held ? at.parent : undefined);
	const sessions = menus.source.useLevel(undefined, NO_PATH);
	return held ? menus.menu(row, { own, parent, sessions }) : LOADING;
}

const NO_PATH: readonly never[] = [];
const LOADING: RowMenu = { kind: "loading" };

/** Pi names its own items' icons for the view to draw; a plugin's action brings a component. */
const PI_ICONS: Readonly<Record<string, ComponentType | undefined>> = {
	new: AddIcon,
	archive: ArchiveIcon,
	move: MoveUpIcon,
	remove: DeleteIcon,
	rename: EditIcon,
	settings: SettingsIcon,
	share: PersonAddIcon,
};

/** Pi's Archive. */
export const ARCHIVE = "pi.coding.archive";

/** Pi's items in a row's menu; `onClose` once one is done, `onRan` with the id of one that made a call. */
export function PiItems({
	menu,
	onDialog,
	onClose,
	onRan,
	onArchive,
	first = false,
}: {
	readonly menu: RowMenu;
	readonly onDialog: (dialog: Dialog) => void;
	readonly onClose: () => void;
	readonly onRan?: (id: string) => void;
	/** Archives in the place of Pi's own item. */
	readonly onArchive?: () => void;
	/** Nothing stands above them. */
	readonly first?: boolean;
}) {
	const { t } = useMessages(messages);
	const text = useMessageText();
	const action = useAction();
	const sheet = usePressSheet();
	if (menu.kind === "loading") return <p className={styles.quiet}>{t("loading")}</p>;
	if (menu.kind === "unavailable") return <p className={styles.quiet}>{t("notAvailable")}</p>;
	if (menu.kind === "failed") return <ErrorLine text={menu.error} />;
	const draw = (item: MenuItem) => {
		const Icon = typeof item.icon === "string" ? PI_ICONS[item.icon] : item.icon;
		const title = text(item.title);
		if (item.kind === "link")
			return (
				<PressItem href={item.href} Icon={Icon} id={item.id} key={item.id} onPick={onClose}>
					{title}
				</PressItem>
			);
		// A sheet's title takes the new name in its place.
		const renames = sheet !== undefined && item.kind === "dialog" && item.dialog.kind === "rename";
		return (
			<PressItem
				danger={item.danger}
				disabled={action.pending}
				Icon={Icon}
				id={item.id}
				key={item.id}
				onPick={() => {
					if (item.kind === "dialog") {
						if (renames && item.dialog.kind === "rename") sheet.rename(item.dialog.rename);
						else onDialog(item.dialog);
					} else if (item.id === ARCHIVE && onArchive !== undefined) {
						onClose();
						onArchive();
					} else
						void action.run(item.run).then((result) => {
							if (result.kind !== "done") return;
							onClose();
							onRan?.(item.id);
						});
				}}
				stays={renames || item.kind !== "dialog"}
			>
				{title}
			</PressItem>
		);
	};
	return (
		<>
			<ErrorLine text={action.error} />
			{menu.items.length > 0 ? <PressGroup first={first}>{menu.items.map(draw)}</PressGroup> : null}
			{menu.end.length > 0 ? <PressGroup>{menu.end.map(draw)}</PressGroup> : null}
		</>
	);
}

/** What a menu item asked for; its owner draws a rename. `removeText` says what deleting takes along. */
export function RowDialog({
	dialog,
	removeText,
	onClose,
	onRemoved,
}: {
	readonly dialog: Dialog | undefined;
	readonly removeText: string;
	readonly onClose: () => void;
	readonly onRemoved?: () => void;
}) {
	const { t } = useMessages(messages);
	switch (dialog?.kind) {
		case "remove":
			return (
				<ConfirmSheet
					act={t("remove")}
					onClose={onClose}
					onConfirm={async (ctx) => {
						await dialog.remove(ctx);
						onRemoved?.();
					}}
					text={removeText}
					title={t("removeTitle", dialog.name)}
				/>
			);
		case "share":
			return <ManageDialog onClose={onClose} thing={dialog.thing} workspace={dialog.workspace} />;
		case "move-workspace":
			return (
				<MoveDialog
					kind={dialog.workspaceKind}
					moving="workspace"
					onClose={onClose}
					parent={dialog.parent}
					workspace={dialog.workspace}
				/>
			);
		case "new":
			return <AddThing onAdded={onClose} onClose={onClose} opens workspace={dialog.workspace} />;
		default:
			return null;
	}
}
