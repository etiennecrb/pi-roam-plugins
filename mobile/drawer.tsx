// What a phone has in place of the strip of a session's tabs (`SessionStripView`): a button over the chat, a header over
// what is opened from it, and the drawer. They lie side by side, a swipe going from one to the next: the sidebar, the chat,
// the drawer. A terminal session (`home.ts`) has its terminal between the sidebar and the chat.
//
// The drawer opens as a sheet, so the view it is opened from stays under it while it slides. Opening something from it
// makes the overview a step of its own (`overview-step.tsx`) and the thing opened the next one; Back then lands on that
// step, where the drawer is open at once. So each step is made by a press, and none as the phone goes back: a browser may
// skip those.

import { Drawer, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	AddThing,
	ArrowBackIcon,
	CloseIcon,
	navigate,
	redirect,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type SessionTab, type SessionTabs, useDrawerSwipe } from "@earendil-works/pi-roam/v1/web/coding";
import { commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { useCallback, useEffect, useState } from "react";
import { beyond, chatOf, paneAt, stepAt } from "./address.ts";
import styles from "./drawer.module.css";
import { useHome, useIsTerminals } from "./home.ts";
import { messages } from "./messages.ts";
import { OpenButton } from "./open-button.tsx";
import { Overview } from "./overview.tsx";
import { DrawerIcon, isOverview, OverviewStep } from "./overview-step.tsx";
import { useSwipes } from "./swipes.ts";

const SHEET = "overview";
const SHOW_SIDEBAR = "pi.coding.show-sidebar";
const STEP = { kind: "part", part: OverviewStep.part } as const;
const TERMINALS = { kind: "part", part: TerminalsPane.part } as const;

export function SessionDrawer({ tabs }: { readonly tabs: SessionTabs }) {
	const { t } = useMessages(messages);
	const session = useSessionOf(tabs.area);
	const sheet = useSheet();
	const shown = tabs.views.find((view) => view.shown);
	const step = tabs.views.find(isOverview);
	const onStep = step?.shown === true;
	const home = useHome(session, shown);
	const onTerminal = useIsTerminals()(shown);
	const overTerminal = home === "terminal" && onTerminal;
	const onChat = shown?.kind === "transcript";
	const onBase = onChat || overTerminal;
	const onView = !onBase && !onStep && shown !== undefined;
	const open = onStep || sheet.isOpen(SHEET);

	const { open: openSheet } = sheet;
	const show = useCallback(() => openSheet(SHEET), [openSheet]);
	const swipe = useDrawerSwipe({
		side: "end",
		within: tabs.area,
		enabled: onChat && home === "chat",
		open,
		onOpen: show,
	});
	const opening = open || swipe.swiping;

	// Filled from its first opening until it is closed on the chat: Back from a view finds it as it was left.
	const [filled, setFilled] = useState(false);
	if (opening && !filled) setFilled(true);

	// The step is only a place in the history: elsewhere, it is no open view.
	const { close } = tabs;
	const left = step !== undefined && !step.shown ? step.pane : undefined;
	useEffect(() => {
		if (left !== undefined) close([left]);
	}, [left, close]);

	const showChat = () => {
		if (tabs.views[0] !== undefined) tabs.show(tabs.views[0].pane);
	};
	/** The chat's address, and the terminal's in a terminal session: the very one a step below shows. */
	const addresses = () => {
		const chat = chatOf(location.pathname, session);
		if (chat === undefined) return undefined;
		const terminal = home === "terminal" ? stepAt(below(), paneAt(chat, TerminalsPane.part)) : undefined;
		return { chat, terminal, overview: paneAt(chat, OverviewStep.part) };
	};
	/** In place of the step shown; Pi goes back to the one below where that is it. */
	const replace = (path: string) => redirect(path + location.search);
	const goTo = (path: string) => navigate(path + location.search);

	/** Closes the drawer, or what was opened from it, to the chat or the terminal under them. */
	const leave = () => {
		if (sheet.isOpen(SHEET)) return sheet.close();
		const at = addresses();
		if (at === undefined) {
			if (home === "terminal") tabs.open(TERMINALS);
			else showChat();
			return;
		}
		const base = baseBelow(at);
		if (!onStep && isBelow(at.overview)) replace(at.overview);
		replace(base);
	};
	const toOverview = () => {
		const at = addresses();
		if (at === undefined) tabs.open(STEP);
		else replace(at.overview);
	};
	/** To a terminal session's chat, from its terminal or from the drawer. */
	const toChat = () => {
		const at = addresses();
		if (at === undefined) {
			showChat();
			if (sheet.isOpen(SHEET)) sheet.close();
		} else if (onStep) replace(at.chat);
		else if (onChat) sheet.close();
		else goTo(at.chat);
	};
	/** To a terminal session's terminal, from its chat or from the drawer. */
	const toTerminal = () => {
		const at = addresses();
		const chatBelow = at !== undefined && isBelow(at.chat);
		if (sheet.isOpen(SHEET)) sheet.close();
		if (overTerminal) return;
		if (at?.terminal === undefined) return tabs.open(TERMINALS);
		if (onStep && chatBelow) replace(at.chat);
		replace(at.terminal);
	};
	/** Opens something by `act`, a step after the overview's. */
	const pick = (act: () => void) => {
		const at = addresses();
		if (onChat) tabs.open(STEP);
		else if (at !== undefined) {
			// From a view, Pi puts the next one in its place: that place is made first.
			if (!onStep) goTo(at.overview);
			goTo(beyond(at.overview));
		}
		act();
		// Where the address has no views, nothing above closed it.
		if (sheet.isOpen(SHEET)) sheet.close();
	};
	const [adding, setAdding] = useState(false);

	const chatBesideTerminal = home === "terminal" && onChat;
	const backToBase = cameFromOverview() ? toOverview : leave;
	useSwipes({
		area: tabs.area,
		// Over an ordinary session's chat, the sidebar has Pi's swipe, and the drawer its own.
		enabled: !open && (onView || home === "terminal"),
		terminal: overTerminal,
		follows: overTerminal ? "start" : "end",
		onEnd: overTerminal ? showSidebar : chatBesideTerminal ? toTerminal : backToBase,
		onStart: overTerminal ? toChat : chatBesideTerminal ? show : undefined,
	});

	return (
		<>
			{onBase ? (
				<OpenButton inRow={overTerminal} onOpen={show} unseen={tabs.views.some((view) => view.unseen)} />
			) : null}
			{onView ? <ViewHeader onLeave={leave} onOverview={toOverview} view={shown} /> : null}
			<Drawer.Root
				onOpenChange={(next) => (next ? undefined : leave())}
				onOpenChangeComplete={(next) => {
					if (!next && onBase) setFilled(false);
				}}
				open={opening}
				swipeDirection="right"
			>
				<Drawer.Portal keepMounted>
					<Drawer.Backdrop
						className={styles.backdrop}
						data-instant={onBase ? undefined : ""}
						ref={swipe.backdrop}
					/>
					<Drawer.Viewport className={styles.viewport}>
						<Drawer.Popup
							className={styles.drawer}
							data-instant={onBase ? undefined : ""}
							data-session-drawer={opening ? "" : undefined}
							initialFocus={swipe.swiping ? false : undefined}
							ref={swipe.popup}
						>
							<header className={styles.header}>
								<Drawer.Title className={styles.title}>
									<span>{session === undefined ? t("session") : <SessionName session={session} />}</span>
								</Drawer.Title>
								<IconButton
									aria-label={t("close")}
									data-session-drawer-close=""
									hierarchy="tertiary"
									onClick={leave}
								>
									<CloseIcon />
								</IconButton>
							</header>
							{filled ? (
								<Overview
									open={open}
									onChat={home === "terminal" ? toChat : undefined}
									onTerminal={home === "terminal" ? toTerminal : undefined}
									onMake={tabs.make && (session === undefined ? tabs.make : () => setAdding(true))}
									pick={pick}
									session={session}
									tabs={tabs}
								/>
							) : null}
							{adding && session !== undefined ? (
								<AddThing
									onAdded={(added) => {
										setAdding(false);
										if (added.kind === "thing") pick(() => tabs.open({ kind: "thing", thing: added.thing }));
									}}
									onClose={() => setAdding(false)}
									workspace={session}
								/>
							) : null}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		</>
	);
}

/** The drawer's title: a phone may show the session's name nowhere else. */
function SessionName({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const held = useWorkspace(session, INFO);
	return held.kind === "ready" ? held.held.data.info.name : t("session");
}

const INFO = ["info"] as const;

/** As many as are under a view opened from the drawer: the overview, the chat, the terminal. */
const STEPS = 3;

/** The steps below the one shown, the nearest first. */
function below(): readonly (string | null)[] {
	const at = navigation.currentEntry?.index ?? 0;
	return navigation
		.entries()
		.slice(Math.max(0, at - STEPS), at)
		.map(({ url }) => url)
		.reverse();
}

function isBelow(path: string): boolean {
	const [url] = below();
	return url != null && new URL(url).pathname === path;
}

/** The chat or the terminal the step shown was opened from; where none is below, what the session starts from. */
function baseBelow({ chat, terminal }: { readonly chat: string; readonly terminal: string | undefined }): string {
	const paths = below().map((url) => (url === null ? "" : new URL(url).pathname));
	return paths.find((path) => path === chat || path === terminal) ?? terminal ?? chat;
}

/** Whether the step below the one shown is the overview's: the way there is then back. */
function cameFromOverview(): boolean {
	const chat = chatOf(new URL(below()[0] ?? location.href).pathname, undefined);
	return chat !== undefined && isBelow(paneAt(chat, OverviewStep.part));
}

/** Opens the sidebar by Pi's own command, as its swipe can't start on a terminal; nothing where Pi has none. */
function showSidebar() {
	const handled = commandsAt(null).find(({ command }) => command === SHOW_SIDEBAR);
	if (handled !== undefined) runCommand(SHOW_SIDEBAR, () => handled.handler.run(undefined), undefined);
}

/** Over a view: the way to the overview, the view's name, and the way out of both. */
function ViewHeader({
	view,
	onOverview,
	onLeave,
}: {
	readonly view: SessionTab;
	readonly onOverview: () => void;
	readonly onLeave: () => void;
}) {
	const { t } = useMessages(messages);
	const Icon = view.icon;
	return (
		<header className={styles.header} data-session-drawer-view={view.pane}>
			<IconButton
				aria-label={t(cameFromOverview() ? "back" : "openSession")}
				data-session-drawer-back=""
				hierarchy="tertiary"
				onClick={onOverview}
			>
				{cameFromOverview() ? <ArrowBackIcon /> : <DrawerIcon />}
			</IconButton>
			<h2 className={styles.title}>
				{Icon === undefined ? null : <Icon />}
				<span>{view.title}</span>
			</h2>
			<IconButton aria-label={t("close")} data-session-drawer-close="" hierarchy="tertiary" onClick={onLeave}>
				<CloseIcon />
			</IconButton>
		</header>
	);
}

/**
 * The session the tabs are of, which their model doesn't say: read from Pi's own mark on its frame, which isn't in its
 * API. Without it, the drawer lists what the tabs know: the open views, the documents, and the panes to open.
 */
function useSessionOf(area: SessionTabs["area"]): SessionId | undefined {
	const [session, setSession] = useState<SessionId>();
	useEffect(() => {
		const frame = area.current?.closest("[data-coding-session]");
		setSession((frame?.getAttribute("data-coding-session") as SessionId | null | undefined) ?? undefined);
	}, [area]);
	return session;
}
