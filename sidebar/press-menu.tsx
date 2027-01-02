// The menu of a row (a session's card, a project in the project menu): on a right click a menu at the pointer, and on
// a phone's long press Pi's own sheet for a row, at the bottom of the screen. Its items are written once, as
// `PressItem`s in `PressGroup`s.

import {
	ActionRow,
	ContextMenu,
	navigate,
	type Popup,
	RowList,
	RowSheet,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import {
	type ComponentProps,
	type ComponentType,
	createContext,
	type ReactElement,
	type ReactNode,
	type RefObject,
	useContext,
	useRef,
	useState,
} from "react";
import styles from "./sidebar.module.css";

type Rename = NonNullable<ComponentProps<typeof RowSheet>["onRename"]>;

/** The sheet the items are in: its close, and its title made a field that `save` takes the name of. */
type InSheet = { readonly close: () => void; readonly rename: (save: Rename) => void };
const Sheet = createContext<InSheet | undefined>(undefined);

/** The sheet around an item; none in a menu at the pointer. */
export const usePressSheet = () => useContext(Sheet);

type PressMenuProps = {
	readonly popup: Popup;
	/** The element pressed, its content the children. */
	readonly render: ReactElement;
	readonly children?: ReactNode;
	readonly items: ReactNode;
	/** What the sheet is headed with. */
	readonly title: string;
	readonly line: string | null;
	readonly Icon: ComponentType;
	readonly data: Readonly<Record<`data-${string}`, string>>;
};

export function PressMenu({ popup, render, children, items, title, line, Icon, data }: PressMenuProps) {
	const phone = useNarrowViewport();
	const [save, setSave] = useState<Rename>();
	/** Whether the touch under way opened the sheet: its end is no tap, neither on the row nor beside the sheet. */
	const held = useRef(false);
	/** Whether the finger went somewhere since it came down: a swipe or a scroll, never a long press. */
	const moved = useRef(false);
	if (!phone)
		return (
			<ContextMenu.Root popup={popup}>
				<ContextMenu.Trigger render={render}>{children}</ContextMenu.Trigger>
				<ContextMenu.Portal>
					<ContextMenu.Positioner>
						<ContextMenu.Popup {...data}>{items}</ContextMenu.Popup>
					</ContextMenu.Positioner>
				</ContextMenu.Portal>
			</ContextMenu.Root>
		);
	/** The menu stays shut: its trigger only tells of the press. */
	const press: Popup = {
		open: false,
		onOpenChange: (open) => {
			if (!open || moved.current) return;
			held.current = true;
			popup.onOpenChange(true);
		},
	};
	return (
		<>
			<ContextMenu.Root popup={press}>
				<ContextMenu.Trigger
					onPointerDown={() => {
						moved.current = false;
					}}
					onTouchEnd={(event) => {
						if (held.current) event.preventDefault();
					}}
					onTouchStart={(event) => {
						held.current = false;
						// Base UI keeps a touch's start to this trigger, so the drawer around it never saw a swipe that
						// began on a row, and didn't close by one.
						event.stopPropagation = () => {};
						// The drawer then keeps the moves of a swipe to itself, which would have ended the long press.
						watchMoves(event.touches[0], moved);
					}}
					render={render}
				>
					{children}
				</ContextMenu.Trigger>
			</ContextMenu.Root>
			{popup.open ? (
				<RowSheet
					data={data}
					Icon={Icon}
					line={line}
					onClose={() => {
						setSave(undefined);
						popup.onOpenChange(false);
					}}
					onRename={save}
					title={title}
				>
					{({ close, rename }) => (
						<Sheet.Provider
							value={{
								close,
								rename: (next) => {
									setSave(() => next);
									rename();
								},
							}}
						>
							{items}
						</Sheet.Provider>
					)}
				</RowSheet>
			) : null}
		</>
	);
}

/** How far (px) a finger held still may drift, as Base UI has it. */
const DRIFT = 10;

/** Notes in `moved` that the finger which came down at `start` went further than it drifts, until it is lifted. */
function watchMoves(
	start: { readonly clientX: number; readonly clientY: number } | undefined,
	moved: RefObject<boolean>,
) {
	if (start === undefined) return;
	const { clientX, clientY } = start;
	const ended = new AbortController();
	// On the window, before anyone below can stop them.
	const options = { capture: true, passive: true, signal: ended.signal };
	const move = ({ touches: [at] }: TouchEvent) => {
		if (at !== undefined && Math.hypot(at.clientX - clientX, at.clientY - clientY) > DRIFT) moved.current = true;
	};
	window.addEventListener("touchmove", move, options);
	for (const end of ["touchend", "touchcancel"]) window.addEventListener(end, () => ended.abort(), options);
}

/** Items that belong together; all but the `first` group have a line above them in a menu. */
export function PressGroup({ first = false, children }: { readonly first?: boolean; readonly children: ReactNode }) {
	if (usePressSheet() !== undefined) return <RowList>{children}</RowList>;
	return (
		<>
			{first ? null : <ContextMenu.Separator />}
			{children}
		</>
	);
}

/** An item: an act (`onPick`), or a link (`href`, with `onPick` beside it). Picked, the menu closes unless it `stays`. */
export function PressItem({
	id,
	Icon,
	children,
	href,
	onPick,
	stays = false,
	danger = false,
	disabled = false,
}: {
	readonly id: string;
	readonly Icon?: ComponentType | undefined;
	readonly children: ReactNode;
	readonly href?: string;
	readonly onPick?: () => void;
	readonly stays?: boolean;
	readonly danger?: boolean;
	readonly disabled?: boolean;
}) {
	const sheet = usePressSheet();
	if (sheet !== undefined)
		return (
			<ActionRow
				danger={danger}
				data={{ "data-t3-action": id }}
				disabled={disabled}
				Icon={Icon}
				label={children}
				onChoose={() => {
					if (!stays) sheet.close();
					onPick?.();
					// Not as the row's own link: what the sheet stands on (the project menu) has to close too.
					if (href !== undefined) navigate(href);
				}}
				plain={!danger}
			/>
		);
	const icon = Icon === undefined ? undefined : <Icon />;
	if (href !== undefined)
		return (
			<ContextMenu.LinkItem closeOnClick data-t3-action={id} href={href} icon={icon} onClick={onPick}>
				{children}
			</ContextMenu.LinkItem>
		);
	return (
		<ContextMenu.Item
			className={danger ? styles.danger : undefined}
			closeOnClick={!stays}
			data-t3-action={id}
			disabled={disabled}
			icon={icon}
			onClick={onPick}
		>
			{children}
		</ContextMenu.Item>
	);
}
