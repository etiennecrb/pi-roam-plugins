// The project menu, T3 Code's: the list's filter (a click picks one project, Shift+click several), with `pick` the
// project a new session starts in, and with `area` the workspace the whole sidebar shows. Type to search, arrows to move, Enter to choose.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ContextMenu, Popover, type Popup, useLinks, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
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
import { CheckIcon, EverythingIcon, FolderIcon, FolderPlusIcon, SettingsIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { type ProjectAsk, ProjectItems } from "./project-actions.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import type { Project } from "./rows.ts";
import styles from "./sidebar.module.css";

type Choice = {
	readonly key: string;
	readonly label: string;
	readonly icon: ReactNode;
	readonly selected: boolean;
	readonly project?: Project;
	/** `several`: Shift was held. */
	readonly choose: (several: boolean) => void;
};

type ProjectMenuProps = {
	readonly popup: Popup;
	readonly projects: readonly Project[];
	readonly trigger: ReactElement;
	readonly children: ReactNode;
	/** Opens the add sheet on a new project; left out where the person can make none. */
	readonly onAdd: (() => void) | undefined;
} & (
	| {
			readonly kind: "filter" | "area";
			readonly scope: readonly WorkspaceId[];
			readonly setScope: (scope: readonly WorkspaceId[]) => void;
			readonly model: RailModel;
			/** A project's menu asked for a sheet: the filter closes, its owner draws it. */
			readonly onAsk: (ask: ProjectAsk) => void;
			/** A project was archived from its menu. */
			readonly onGone: (project: Project) => void;
	  }
	| {
			readonly kind: "pick";
			/** The workspace shown: what a session in no project of it is made in. */
			readonly area: Project | undefined;
			/** What is made where the pick says ("New session in"). */
			readonly title: string;
			readonly onPick: (project: Project | undefined) => void;
	  }
);

export function ProjectMenu(props: ProjectMenuProps) {
	const { popup, trigger, children } = props;
	/** Whether the menu closes on a pick: what it starts then takes the focus, not the button the menu came from. */
	const picked = useRef(false);
	/** What had the focus as it opened, by a key maybe far from the button: it gets it back. */
	const from = useRef<Element>(null);
	useLayoutEffect(() => {
		if (!popup.open) return;
		picked.current = false;
		from.current = document.activeElement;
	}, [popup.open]);
	const finalFocus = () => {
		if (picked.current) return document.querySelector<HTMLElement>(START) ?? false;
		const back = from.current;
		return back instanceof HTMLElement && back.isConnected && back !== document.body ? back : true;
	};
	const list =
		props.kind === "pick"
			? {
					...props,
					onPick: (project: Project | undefined) => {
						picked.current = true;
						props.onPick(project);
					},
				}
			: props;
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
						label: t(ofAreas ? "everything" : "allProjects"),
						icon: ofAreas ? <EverythingIcon /> : <FolderIcon />,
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
			choose: (several) => {
				if (props.kind === "pick") {
					close();
					props.onPick(project);
				} else if (several && !ofAreas)
					props.setScope(selected ? props.scope.filter((id) => id !== project.id) : [...props.scope, project.id]);
				else {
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
		else if (event.key === "Enter") choices[active]?.choose(event.shiftKey);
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
							onClick={(event) => choice.choose(event.shiftKey)}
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
							{project === undefined || props.kind === "pick" ? null : (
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
					if (project === undefined || props.kind === "pick")
						return <Fragment key={choice.key}>{option}</Fragment>;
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

/** A project of the filter with its menu on a right click (a long press on a phone). */
function ProjectContext({
	project,
	menu,
	close,
	children,
}: {
	readonly project: Project;
	readonly menu: Exclude<ProjectMenuProps, { readonly kind: "pick" }>;
	readonly close: () => void;
	readonly children: ReactElement;
}) {
	const popup = usePopup();
	const closeAll = () => {
		popup.onOpenChange(false);
		close();
	};
	return (
		<ContextMenu.Root popup={popup}>
			<ContextMenu.Trigger render={children} />
			<ContextMenu.Portal>
				<ContextMenu.Positioner>
					<ContextMenu.Popup data-t3-project-menu="">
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
					</ContextMenu.Popup>
				</ContextMenu.Positioner>
			</ContextMenu.Portal>
		</ContextMenu.Root>
	);
}
