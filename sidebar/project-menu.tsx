// The project menu, T3 Code's: with `pick` the project a new session starts in, and with `area` the workspace the whole sidebar shows. Type to search, arrows to move, Enter to choose. A popover at its
// button, and on a phone a sheet at the bottom of the screen.

import { Drawer } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	Popover,
	type Popup,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import type { RailModel } from "@earendil-works/pi-roam/v1/web/coding";
import {
	Fragment,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { CheckIcon, EverythingIcon, FolderPlusIcon, SettingsIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { PressMenu } from "./press-menu.tsx";
import { type ProjectAsk, ProjectItems } from "./project-actions.tsx";
import { ProjectIcon, useProjectIcon } from "./project-icon.tsx";
import type { Project } from "./rows.ts";
import styles from "./sidebar.module.css";

type Choice = {
	readonly key: string;
	readonly label: string;
	readonly icon: ReactNode;
	readonly selected: boolean;
	readonly project?: Project;
	readonly choose: () => void;
};

type ProjectMenuProps = {
	readonly popup: Popup;
	readonly projects: readonly Project[];
	readonly trigger: ReactElement;
	readonly children: ReactNode;
	/** Opens the add sheet on a new project; left out where the person can make none. */
	readonly onAdd: (() => void) | undefined;
	readonly model: RailModel;
	/** A project's menu asked for a sheet: this one closes, its owner draws it. */
	readonly onAsk: (ask: ProjectAsk) => void;
	/** A project was archived from its menu. */
	readonly onGone: (project: Project) => void;
} & (
	| {
			readonly kind: "area";
			readonly scope: readonly WorkspaceId[];
			readonly setScope: (scope: readonly WorkspaceId[]) => void;
	  }
	| {
			readonly kind: "pick";
			/** The workspace shown: what a session in no project of it is made in. */
			readonly area: Project | undefined;
			/** What is made where the pick says ("New session in"). */
			readonly title: string;
			/** What stands above the search in a phone's sheet. */
			readonly head?: ReactNode;
			readonly onPick: (project: Project | undefined) => void;
	  }
);

export function ProjectMenu(props: ProjectMenuProps) {
	const { popup, trigger, children } = props;
	const { t } = useMessages(messages);
	const phone = useNarrowViewport();
	const sheet = useRef<HTMLDivElement>(null);
	/** Whether the menu closes on a pick: what it starts then takes the focus, not the button the menu came from. */
	const picked = useRef(false);
	/** Whether it closes for a sheet (a new name, a new project), which takes the focus itself. */
	const handedOn = useRef(false);
	/** What had the focus as it opened, by a key maybe far from the button: it gets it back. */
	const from = useRef<Element>(null);
	useLayoutEffect(() => {
		if (!popup.open) return;
		picked.current = false;
		handedOn.current = false;
		from.current = document.activeElement;
	}, [popup.open]);
	const finalFocus = () => {
		if (picked.current) return document.querySelector<HTMLElement>(START) ?? false;
		if (handedOn.current) return false;
		const back = from.current;
		return back instanceof HTMLElement && back.isConnected && back !== document.body ? back : true;
	};
	const { onAdd, onAsk } = props;
	const sheets = {
		onAdd:
			onAdd &&
			(() => {
				handedOn.current = true;
				onAdd();
			}),
		onAsk: (ask: ProjectAsk) => {
			handedOn.current = true;
			onAsk(ask);
		},
	};
	const list =
		props.kind === "pick"
			? {
					...props,
					...sheets,
					onPick: (project: Project | undefined) => {
						picked.current = true;
						props.onPick(project);
					},
				}
			: props;
	if (phone)
		return (
			<Drawer.Root onOpenChange={popup.onOpenChange} open={popup.open}>
				<Drawer.Trigger render={trigger}>{children}</Drawer.Trigger>
				<SheetKeyboard>
					<Drawer.Portal>
						<Drawer.Backdrop />
						<Drawer.Viewport className={styles.projectSheetArea}>
							<Drawer.Popup
								aria-label={props.kind === "pick" ? props.title : t("switchWorkspace")}
								className={`${styles.projectMenu} ${styles.projectSheet}`}
								data-t3-projects={props.kind}
								finalFocus={props.kind === "pick" ? finalFocus : undefined}
								// Not the search: the keyboard would cover the list before anyone asked to type.
								initialFocus={sheet}
								ref={sheet}
							>
								<span aria-hidden className={styles.sheetHandle} />
								{/* Without it a mouse's press on a row starts a drag of the sheet, and its click is lost. */}
								<Drawer.Content className={styles.sheetContent}>
									{props.kind === "pick" ? props.head : null}
									<ProjectList {...list} />
								</Drawer.Content>
							</Drawer.Popup>
						</Drawer.Viewport>
					</Drawer.Portal>
				</SheetKeyboard>
			</Drawer.Root>
		);
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger render={trigger}>{children}</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" sideOffset={4}>
					<Popover.Popup
						className={styles.projectMenu}
						data-t3-projects={props.kind}
						finalFocus={props.kind === "pick" ? finalFocus : undefined}
					>
						<ProjectList {...list} />
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** Keeps the sheet above the keyboard; not on Android, where the page itself makes room, as in Pi's command menu. */
const SheetKeyboard = /Android/.test(navigator.userAgent) ? Fragment : Drawer.VirtualKeyboardProvider;

/** The composer of what shows, where it is there already; one still to come takes the focus itself. */
const START = '[data-coding-app] main [data-composer] [contenteditable="true"]';

function ProjectList(props: ProjectMenuProps) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const list = useId();
	const [query, setQuery] = useState("");
	const [at, setAt] = useState(0);
	const close = () => props.popup.onOpenChange(false);
	const choices: Choice[] = [];
	const words = query.trim().toLowerCase();
	const ofAreas = props.kind === "area";
	const settings = t(ofAreas ? "workspaceSettings" : "projectSettings");
	if (words === "") {
		if (props.onAdd !== undefined)
			choices.push({
				key: "add",
				label: t("addProject"),
				icon: <FolderPlusIcon />,
				selected: false,
				choose: () => {
					close();
					props.onAdd?.();
				},
			});
		choices.push(
			props.kind !== "pick"
				? {
						key: "all",
						label: t("everything"),
						icon: <EverythingIcon />,
						selected: props.scope.length === 0,
						choose: () => {
							props.setScope([]);
							close();
						},
					}
				: {
						key: "none",
						label: props.area?.name ?? t("noProject"),
						icon: <ProjectIcon project={props.area} />,
						selected: false,
						choose: () => {
							close();
							props.onPick(undefined);
						},
					},
		);
	}
	for (const project of props.projects) {
		if (!project.name.toLowerCase().includes(words)) continue;
		const selected = props.kind !== "pick" && props.scope.includes(project.id);
		choices.push({
			key: project.id,
			label: project.name,
			icon: <ProjectIcon project={project} />,
			selected,
			project,
			choose: () => {
				if (props.kind === "pick") {
					close();
					props.onPick(project);
				} else {
					props.setScope([project.id]);
					close();
				}
			},
		});
	}
	const active = Math.min(at, choices.length - 1);
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.nativeEvent.isComposing || choices.length === 0) return;
		if (event.key === "ArrowDown") setAt((active + 1) % choices.length);
		else if (event.key === "ArrowUp") setAt((active - 1 + choices.length) % choices.length);
		else if (event.key === "Enter") choices[active]?.choose();
		else return;
		event.preventDefault();
	};
	return (
		<>
			<input
				aria-activedescendant={active < 0 ? undefined : `${list}-${active}`}
				aria-controls={list}
				aria-expanded="true"
				aria-label={t(ofAreas ? "searchWorkspaces" : "searchProjects")}
				className={styles.projectSearch}
				onChange={(event) => {
					setQuery(event.currentTarget.value);
					setAt(0);
				}}
				onKeyDown={onKeyDown}
				placeholder={props.kind === "pick" ? `${props.title}…` : t(ofAreas ? "searchWorkspaces" : "searchProjects")}
				role="combobox"
				type="text"
				value={query}
			/>
			<div
				aria-label={t(ofAreas ? "workspaces" : "projects")}
				className={styles.projectList}
				id={list}
				role="listbox"
			>
				{choices.map((choice, index) => {
					const { project } = choice;
					const option = (
						// biome-ignore lint/a11y/useKeyWithClickEvents: the search field above keeps the focus and has the keys.
						<div
							aria-selected={choice.selected}
							className={styles.projectChoice}
							data-active={index === active ? "" : undefined}
							data-t3-project={choice.key}
							id={`${list}-${index}`}
							onClick={() => choice.choose()}
							onMouseMove={() => setAt(index)}
							role="option"
							tabIndex={-1}
						>
							<span className={styles.projectChoiceIcon}>
								{choice.icon}
								{choice.selected ? (
									<span className={styles.selectedBadge}>
										<CheckIcon />
									</span>
								) : null}
							</span>
							<span className={styles.truncate}>{choice.label}</span>
							{project === undefined ? null : (
								<a
									aria-label={`${settings}: ${choice.label}`}
									className={styles.projectGear}
									href={links.href({ kind: "workspace", workspace: project.id }, SETTINGS)}
									onClick={(event) => {
										event.stopPropagation();
										close();
									}}
									title={settings}
								>
									<SettingsIcon />
								</a>
							)}
						</div>
					);
					if (project === undefined) return <Fragment key={choice.key}>{option}</Fragment>;
					return (
						<ProjectContext close={close} key={choice.key} menu={props} project={project}>
							{option}
						</ProjectContext>
					);
				})}
				{choices.length === 0 ? (
					<p className={styles.quiet}>{t(ofAreas ? "noMatchingWorkspaces" : "noMatchingProjects")}</p>
				) : null}
			</div>
		</>
	);
}

const SETTINGS = { kind: "settings" } as const;

/** A project of the list with its menu on a right click (a long press on a phone). */
function ProjectContext({
	project,
	menu,
	close,
	children,
}: {
	readonly project: Project;
	readonly menu: ProjectMenuProps;
	readonly close: () => void;
	readonly children: ReactElement;
}) {
	const popup = usePopup();
	const closeAll = () => {
		popup.onOpenChange(false);
		close();
	};
	return (
		<PressMenu
			data={{ "data-t3-project-menu": "" }}
			Icon={useProjectIcon(project)}
			items={
				<ProjectItems
					model={menu.model}
					onAsk={(ask) => {
						closeAll();
						menu.onAsk(ask);
					}}
					onClose={closeAll}
					onGone={menu.onGone}
					project={project}
				/>
			}
			line={null}
			popup={popup}
			render={children}
			title={project.name}
		/>
	);
}
