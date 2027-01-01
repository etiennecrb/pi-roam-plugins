// The coding app's rail as T3 Code's sidebar: a fixed head (the workspace shown, search, New session;
// on a phone New session floats over the list), then one flat list of its projects' sessions: pinned, active, and at the bottom the Working, Snoozed and Settled shelves. What
// Pi's own rail also shows stays reachable: archived ones in Settings and, with the foot's switch, things as
// shelves of their own, and other plugins' sections.

import { Drawer } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project as ProjectKind } from "@earendil-works/pi-roam/v1/coding";
import {
	AddThing,
	ErrorLine,
	homePath,
	navigate,
	type Popup,
	TerminalIcon,
	useAction,
	useCommand,
	useKeyMatch,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type RailModel, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { useOpenCommandMenu } from "@earendil-works/pi-roam/v1/web/commands";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type KeyboardEvent, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NewTerminalSession, RAIL_BUTTON, useStartTerminal } from "../terminal-sessions/contract.web.ts";
import { ArchiveSession } from "./archive-session.tsx";
import { areaAt, areasOf } from "./areas.ts";
import { AutoArchive } from "./auto-archive.tsx";
import { Card } from "./card.tsx";
import { PhoneSearch } from "./command-menu.tsx";
import {
	JumpToSession,
	NewSession,
	NextSession,
	PinSession,
	PreviousSession,
	SettleSession,
	SwitchWorkspace,
} from "./commands.ts";
import { PinnedAt } from "./contract.ts";
import { familiesOf, withChildren } from "./family.ts";
import { EverythingIcon, PlusIcon, SearchIcon, XIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { type ProjectAsk, ProjectSheet } from "./project-actions.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import { ProjectMenu } from "./project-menu.tsx";
import {
	type Project,
	type Session,
	useKeptTerminals,
	useNow,
	useParents,
	useProjects,
	useSessionActs,
	useSessionHref,
	useSessions,
} from "./rows.ts";
import { ShelfFold } from "./shelf-fold.tsx";
import { neighbour, type Shelf, shelfOf, timeOf } from "./shelves.ts";
import styles from "./sidebar.module.css";
import { AreaShown, Shelves } from "./web-plugin.ts";

const FOLDED = ["working", "snoozed", "settled"] as const;

export function T3Sidebar({ model }: { readonly model: RailModel }) {
	const { t } = useMessages(messages);
	const { root } = model;
	const { projects: places } = useProjects(root);
	const { hold, sessions: all } = useSessions(root, places);
	const { acts, ready, error } = useSessionActs();
	const more = useAction();
	const now = useNow();
	const parents = useParents(root);
	const [storedArea, setArea] = usePageSlot(AreaShown);
	const [open, setOpen] = usePageSlot(Shelves);
	const [query, setQuery] = useState("");
	const phone = useNarrowViewport();
	/** A phone searches in Pi's command menu, unless its plugin is off. */
	const searchesPi = useOpenCommandMenu() !== undefined && phone;
	/** The phone drawer's own close: a view in the rail isn't given one to call, so its button is pressed for it. */
	const close = useRef<HTMLButtonElement>(null);
	/** What a phone's one + starts, as its sheet says. */
	const [starting, setStarting] = useState<Start["name"]>("new");
	const [adding, setAdding] = useState(false);
	const [ask, setAsk] = useState<ProjectAsk>();
	const search = useRef<HTMLInputElement>(null);
	const list = useRef<HTMLElement>(null);
	/** The sessions being archived, each until it is or the person thinks better of it. */
	const [archiving, setArchiving] = useState<readonly Session[]>([]);
	const [archiveError, setArchiveError] = useState<string>();
	const archive = useCallback((session: Session) => {
		setArchiveError(undefined);
		setArchiving((before) => [...before.filter(({ id }) => id !== session.id), session]);
	}, []);
	const picker = usePopup();
	const switcher = usePopup();
	const terminalPicker = usePopup();
	/** The Terminal sessions plugin, while it is on. */
	const terminal = useStartTerminal();
	useKeptTerminals(all, terminal !== undefined, ready, acts);
	const hrefOf = useSessionHref(model);
	const held = useJumpHeld();

	// A workspace deleted, archived or left without projects shows everything again, and so does a last one: with
	// nothing to switch to, the switcher is hidden.
	const areas = useMemo(() => {
		const found = areasOf(places, root);
		return found.length < 2 ? [] : found;
	}, [places, root]);
	const area = areas.find((each) => storedArea.includes(each.id));
	const areaId = area?.id;
	/** Where what belongs to no project is made. */
	const home = areaId ?? root;
	const projects = useMemo(
		() => (areaId === undefined ? places : places.filter(({ id, path }) => id !== areaId && path.includes(areaId))),
		[places, areaId],
	);
	const sessions = useMemo(
		() => (areaId === undefined ? all : all.filter((session) => session.rail.path.includes(areaId))),
		[all, areaId],
	);
	const facts = model.source.useFacts(home);
	const canAdd = facts.kind === "ready" && facts.value.makes.includes(ProjectKind.name);

	const words = searchesPi ? "" : query.trim().toLowerCase();
	const searching = words !== "";
	const { shelves, under, parentOf } = useMemo(() => familiesOf(sessions, parents, now), [sessions, parents, now]);
	const found = useMemo(
		() =>
			words === ""
				? []
				: sessions
						.filter((session) => `${session.name} ${session.project?.name ?? ""}`.toLowerCase().includes(words))
						.sort((a, b) => b.touchedAt - a.touchedAt),
		[sessions, words],
	);
	const route = useRoute();
	const at = route.kind === "target" || route.kind === "at" ? route.target.workspace : undefined;
	/** A folded shelf still shows the session open, so the list always says where the person is. */
	const onShelf = (shelf: (typeof FOLDED)[number]) =>
		open[shelf]
			? shelves[shelf]
			: shelves[shelf].filter((session) => withChildren([session], under).some(({ id }) => id === at));
	const shown = searching
		? found
		: withChildren([...shelves.pinned, ...shelves.active, ...FOLDED.flatMap(onShelf)], under);

	const current = all.find((session) => session.id === at);
	// Opening a session of another workspace (a link, the Inbox, Cmd+K) shows that one. Only opening does: a person who
	// switches while a session is open stays where they switched to.
	const followed = useRef<WorkspaceId>(undefined);
	useEffect(() => {
		if (current === undefined || followed.current === current.id) return;
		followed.current = current.id;
		const its = areaAt(current.rail.path, areas, root);
		if (areaId !== undefined && its !== undefined && its.id !== areaId) setArea([its.id]);
	}, [current, areas, areaId, root, setArea]);
	const go = (session: Session | undefined) => {
		if (session !== undefined) navigate(hrefOf(session));
	};
	const startAt = (place: WorkspaceId) => navigate(homePath(["~new", place], CodingApp));
	// An archived or deleted project takes its screens along: whatever showed in it gives way to the start screen.
	const leave = (project: Project) => {
		const place = route.kind === "unknown" ? [] : route.piece;
		if (at === project.id || current?.rail.path.includes(project.id) === true || place.includes(project.id))
			startAt(project.id === areaId ? root : home);
	};
	/** Starts a session or a terminal: in the current project, else where `ask` says. */
	const startWith = (inCurrent: boolean, start: (place: WorkspaceId) => void, ask: typeof picker) => {
		const here = projects.find((project) => project.id === (current?.project?.id ?? at));
		if (inCurrent) start(here?.id ?? home);
		else if (projects.length === 0) start(home);
		else openSoon(ask);
	};
	useCommand(
		NewTerminalSession,
		terminal === undefined
			? undefined
			: () => {
					setStarting("terminal");
					startWith(false, terminal.start, phone ? picker : terminalPicker);
				},
	);
	useCommand(NewSession, () => {
		setStarting("new");
		startWith(false, startAt, picker);
	});
	useCommand(SwitchWorkspace, areas.length === 0 ? undefined : () => openSoon(switcher));
	const step = (by: 1 | -1) => go(neighbour(shown, current, by));
	useCommand(NextSession, shown.length === 0 ? undefined : () => step(1));
	useCommand(PreviousSession, shown.length === 0 ? undefined : () => step(-1));
	useCommand(JumpToSession, (number) => go(shown[number - 1]));
	useCommand(
		SettleSession,
		current === undefined || current.attention === "working"
			? undefined
			: () => acts.settle(current, shelfOf(current, Date.now()) !== "settled"),
	);
	useCommand(PinSession, current === undefined ? undefined : () => acts.pin(current, timeOf(current, PinnedAt) === 0));

	const onListKey = (event: KeyboardEvent) => {
		// With a modifier it is a command's key.
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : undefined;
		if (step === undefined || !(event.target instanceof HTMLElement) || !event.target.matches("[data-coding-row]"))
			return;
		event.preventDefault();
		const links = [...(list.current?.querySelectorAll<HTMLElement>("[data-coding-row]") ?? [])];
		links[links.indexOf(event.target) + step]?.focus();
	};
	const onSearchKey = (event: KeyboardEvent) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Escape" && query !== "") setQuery("");
		else if (event.key === "Enter" && found[0] !== undefined) go(found[0]);
		else if (event.key === "ArrowDown") list.current?.querySelector<HTMLElement>("[data-coding-row]")?.focus();
		else return;
		event.preventDefault();
	};

	const numbers = new Map(
		held === undefined ? [] : shown.slice(0, 9).map((session, index) => [session.id, `${held}${index + 1}`]),
	);
	const card = (session: Session, shelf: Shelf, nested: boolean) => (
		<Card
			acts={acts}
			onArchive={archive}
			hint={numbers.get(session.id)}
			key={session.id}
			model={model}
			nested={nested}
			now={now}
			parent={nested ? undefined : parentOf.get(session.id)}
			session={session}
			shelf={shelf}
		/>
	);
	const cards = (rows: readonly Session[], shelf: Shelf) =>
		rows.flatMap((session) => [
			card(session, shelf, false),
			...(under.get(session.id) ?? []).map((child) => card(child, shelfOf(child, now), true)),
		]);
	const startMenu = (shown: Start) => {
		// A phone has one button for both, and its sheet says which.
		const { name, words, title, Icon } = phone ? (STARTS.find((each) => each.name === starting) ?? shown) : shown;
		const start = name === "new" ? startAt : terminal?.start;
		const popup = phone || name === "new" ? picker : terminalPicker;
		if (start === undefined) return null;
		return (
			<ProjectMenu
				area={area}
				head={
					phone && terminal !== undefined ? <StartSwitch onPick={setStarting} starting={starting} /> : undefined
				}
				key={shown.name}
				kind="pick"
				model={model}
				onAdd={canAdd ? () => setAdding(true) : undefined}
				onAsk={setAsk}
				onGone={leave}
				onPick={(project) => start(project?.id ?? home)}
				popup={popup}
				projects={projects}
				title={t(title)}
				trigger={
					<HeadButton
						floating={phone}
						label={t(phone ? "newSession" : words)}
						name={shown.name}
						onClickCapture={(event) => {
							setStarting(shown.name);
							// The menu opens only where there is something to choose.
							if (!event.shiftKey && (projects.length > 0 || (phone && terminal !== undefined))) return;
							event.preventDefault();
							event.stopPropagation();
							startWith(event.shiftKey, start, popup);
						}}
						title={phone ? undefined : `${t(words)}\n${t("newSessionHint")}`}
					/>
				}
			>
				{phone ? <PlusIcon /> : <Icon />}
			</ProjectMenu>
		);
	};
	const noneUp = shelves.pinned.length + shelves.active.length + shelves.working.length === 0;
	return (
		<nav aria-label={t("sidebar")} className={styles.sidebar} data-t3-sidebar="" onKeyDown={onListKey} ref={list}>
			<div className={styles.head}>
				{areas.length === 0 ? null : (
					<ProjectMenu
						kind="area"
						model={model}
						onAdd={undefined}
						onAsk={setAsk}
						onGone={leave}
						popup={switcher}
						projects={areas}
						scope={areaId === undefined ? [] : [areaId]}
						setScope={setArea}
						trigger={
							<HeadButton label={`${t("switchWorkspace")}: ${area?.name ?? t("everything")}`} name="area" />
						}
					>
						{area === undefined ? <EverythingIcon /> : <ProjectIcon project={area} />}
					</ProjectMenu>
				)}
				{searchesPi ? (
					<PhoneSearch close={() => close.current?.click()} />
				) : (
					<label className={styles.search}>
						<SearchIcon />
						<input
							aria-label={t("search")}
							data-t3-search=""
							onChange={(event) => setQuery(event.currentTarget.value)}
							onKeyDown={onSearchKey}
							placeholder={t("search")}
							ref={search}
							type="text"
							value={query}
						/>
						{searching ? (
							<button
								aria-label={t("clearSearch")}
								className={styles.clear}
								onClick={() => {
									setQuery("");
									search.current?.focus();
								}}
								type="button"
							>
								<XIcon />
							</button>
						) : null}
					</label>
				)}
				{phone ? (
					// The drawer is as wide as the screen: nothing beside it is left to tap.
					<Drawer.Close ref={close} render={<HeadButton label={t("closeSidebar")} name="close" />}>
						<XIcon />
					</Drawer.Close>
				) : (
					STARTS.map(startMenu)
				)}
			</div>
			<ErrorLine text={error} />
			<ErrorLine text={terminal?.error} />
			<ErrorLine text={archiveError} />
			{hold.kind === "failed" ? <ErrorLine text={hold.error} /> : null}
			{hold.kind === "unavailable" ? <p className={styles.quiet}>{hold.why ?? t("notAvailable")}</p> : null}
			{searching ? (
				<ul className={styles.list} data-t3-found="">
					{found.map((session) => card(session, shelfOf(session, now), false))}
					{found.length === 0 && hold.kind === "ready" ? <li className={styles.quiet}>{t("noneFound")}</li> : null}
				</ul>
			) : (
				<>
					<ul className={styles.list}>
						{cards(shelves.pinned, "pinned")}
						{cards(shelves.active, "active")}
					</ul>
					{noneUp && hold.kind === "ready" ? (
						<div className={styles.empty}>
							<span>{t(sessions.length === 0 ? "noSessions" : "noneActive")}</span>
						</div>
					) : null}
					<div className={styles.shelves}>
						{FOLDED.map((shelf) =>
							shelves[shelf].length === 0 ? null : (
								<ShelfFold
									count={withChildren(shelves[shelf], under).length}
									key={shelf}
									name={shelf}
									onToggle={() => setOpen((before) => ({ ...before, [shelf]: !before[shelf] }))}
									open={open[shelf]}
								>
									<ul className={styles.list}>{cards(onShelf(shelf), shelf)}</ul>
								</ShelfFold>
							),
						)}
						{hold.kind === "ready" && hold.moreAfter && !more.pending && all.length >= 200 ? (
							<button className={styles.outline} onClick={() => more.run(hold.more)} type="button">
								{t("more")}
							</button>
						) : null}
						<ErrorLine text={more.error} />
						{model.thingsShown === "none" ? null : (
							<ThingsShelf
								model={model}
								onToggle={() => setOpen((before) => ({ ...before, things: !before.things }))}
								open={open.things}
								path={area?.path ?? model.rootPath}
							/>
						)}
						<PiSections model={model} />
					</div>
				</>
			)}
			{phone ? startMenu(NEW_SESSION) : null}
			<AutoArchive now={now} open={at} parents={parents} sessions={all} />
			{archiving.map((session) => {
				const end = () => setArchiving((before) => before.filter(({ id }) => id !== session.id));
				return (
					<ArchiveSession
						key={session.id}
						onClose={end}
						onDone={() => {
							end();
							// An archived session can't stay open: its project's start screen takes its place.
							if (at === session.id) startAt(session.row.parent);
						}}
						onFailed={(why) => {
							end();
							setArchiveError(why);
						}}
						session={session}
					/>
				);
			})}
			{ask === undefined ? null : (
				<ProjectSheet
					ask={ask}
					model={model}
					onClose={() => setAsk(undefined)}
					onGone={leave}
					project={places.find((project) => project.id === ask.project.id) ?? ask.project}
					setIcon={acts.setIcon}
				/>
			)}
			{adding ? (
				<AddThing
					onAdded={() => setAdding(false)}
					onClose={() => setAdding(false)}
					opens
					start={ADD_PROJECT}
					workspace={home}
				/>
			) : null}
		</nav>
	);
}

/**
 * Opens a menu for a command. One picked in Pi's command menu runs while that menu's history entry is being left, and
 * the step back closes every popup open by then: this one opens right after.
 */
function openSoon(popup: Popup) {
	setTimeout(() => popup.onOpenChange(true));
}

/** What the head starts. */
const STARTS = [
	{ name: "terminal", words: "newTerminal", title: "newTerminalIn", Icon: TerminalIcon },
	{ name: "new", words: "newSession", title: "newSessionIn", Icon: PlusIcon },
] as const;
type Start = (typeof STARTS)[number];
const NEW_SESSION = STARTS[1];

/** What a phone's + starts: the switch at the top of its sheet. */
function StartSwitch({
	starting,
	onPick,
}: {
	readonly starting: Start["name"];
	readonly onPick: (name: Start["name"]) => void;
}) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.startSwitch}>
			{(["new", "terminal"] as const).map((name) => (
				<button
					aria-pressed={name === starting}
					data-t3-start={name}
					key={name}
					onClick={() => onPick(name)}
					type="button"
				>
					{name === "new" ? <PlusIcon /> : <TerminalIcon />}
					{t(name === "new" ? "session" : "terminal")}
				</button>
			))}
		</div>
	);
}

const ADD_PROJECT = { kind: ProjectKind.name };

/** Another plugin's sections as they come; what Pi's own show is in this list. */
function PiSections({ model }: { readonly model: RailModel }) {
	return model.sections
		.filter(({ part }) => !part.startsWith("pi.coding.") && part !== RAIL_BUTTON)
		.map(({ part, component: Section }) => (
			<section className={styles.piSection} data-t3-section={part} key={part}>
				<Section model={model} root={model.root} />
			</section>
		));
}

/** The documents, boards and widgets of the workspace's, else the root's; all its things with that switch. */
function ThingsShelf({
	model,
	path,
	open,
	onToggle,
}: {
	readonly model: RailModel;
	readonly path: readonly WorkspaceId[];
	readonly open: boolean;
	readonly onToggle: () => void;
}) {
	const place = path.at(-1) ?? model.root;
	const listed = model.source.useThings(place);
	const things = model.things(place, path, listed, model.source.useGrouping());
	if (things.kind === "loading") return null;
	if (things.kind === "failed") return <ErrorLine text={things.error} />;
	const rows = [
		...things.content,
		...(model.thingsShown === "all" ? [...things.here, ...things.above].flatMap((group) => group.rows) : []),
	];
	if (rows.length === 0) return null;
	return (
		<ShelfFold count={rows.length} name="things" onToggle={onToggle} open={open}>
			{open ? (
				<ul className={styles.list}>
					{rows.map((row) => (
						<li key={row.thing}>
							<RailRowView model={model} row={row} />
						</li>
					))}
				</ul>
			) : null}
		</ShelfFold>
	);
}

/** The head's icon button, or a phone's round one over the list: a trigger gives it its own props. */
function HeadButton({
	floating = false,
	label,
	name,
	title,
	...props
}: {
	readonly floating?: boolean;
	readonly label: string;
	readonly name: string;
	readonly title?: string | undefined;
	readonly onClickCapture?: (event: MouseEvent) => void;
}) {
	return (
		<button
			{...props}
			aria-label={label}
			className={floating ? styles.floatingButton : styles.headButton}
			data-t3-head={name}
			title={title ?? label}
			type="button"
		/>
	);
}

/** The modifiers by their `event.key`, as a Mac and other systems write them. */
const MODIFIERS = [
	{ key: "Control", mac: "⌃", other: "Ctrl+" },
	{ key: "Alt", mac: "⌥", other: "Alt+" },
	{ key: "Meta", mac: "⌘", other: "Super+" },
];

/**
 * The modifier held alone for a moment, as this device writes it, where it is the one that jumps to a session with its
 * number: the cards then show theirs. Jump keys of another form show nothing.
 */
function useJumpHeld(): string | undefined {
	const jumps = useKeyMatch(JumpToSession);
	const [held, setHeld] = useState<string>();
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const end = () => {
			clearTimeout(timer);
			setHeld(undefined);
		};
		const down = (event: globalThis.KeyboardEvent) => {
			if (event.repeat) return;
			end();
			const modifier = MODIFIERS.find(({ key }) => key === event.key);
			if (modifier === undefined) return;
			const { ctrlKey, altKey, metaKey, shiftKey } = event;
			if ([ctrlKey, altKey, metaKey, shiftKey].filter(Boolean).length > 1) return;
			const one = { key: "1", code: "Digit1", ctrlKey, altKey, metaKey };
			if (!jumps(new globalThis.KeyboardEvent("keydown", one))) return;
			const written = /Mac|iPhone|iPad/.test(navigator.platform) ? modifier.mac : modifier.other;
			timer = setTimeout(() => setHeld(written), 200);
		};
		window.addEventListener("keydown", down, true);
		window.addEventListener("keyup", end, true);
		window.addEventListener("blur", end);
		return () => {
			end();
			window.removeEventListener("keydown", down, true);
			window.removeEventListener("keyup", end, true);
			window.removeEventListener("blur", end);
		};
	}, [jumps]);
	return held;
}
