// The sidebar's data: every session with the project it is in, and what the person does to one.

import {
	type Context,
	type EpochMs,
	type KindName,
	MyMarks,
	NO_TIME,
	type SelectionRow,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type PagedHold,
	useAction,
	useHeld,
	useLinks,
	useRolePlaces,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import type { RailModel, RailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useMemo, useRef, useState } from "react";
import { Parents as ParentsObject } from "../orchestrator/contract.ts";
import { isTerminal, TerminalMark } from "../terminal-sessions/contract.ts";
import { TERMINAL } from "../terminal-sessions/contract.web.ts";
import { OldTerminalMark, PinnedAt, ProjectIconMark, Projects, Sessions, SettledAt, SnoozedUntil } from "./contract.ts";
import type { Parents } from "./family.ts";

/** A place sessions are made in. */
export type Project = {
	readonly id: WorkspaceId;
	readonly kind: KindName;
	readonly name: string;
	/** From Pi down to it. */
	readonly path: readonly WorkspaceId[];
	/** The icon the person chose, as `project-look.ts` reads it; `""`: none. */
	readonly icon: string;
};

export type SessionRow = SelectionRow<WorkspaceId>;

/** A session as the list draws it; `project` is undefined for one right at the sidebar's root. */
export type Session = {
	readonly id: WorkspaceId;
	readonly name: string;
	readonly touchedAt: EpochMs;
	readonly attention: SessionRow["attention"];
	readonly marks: SessionRow["marks"];
	readonly row: SessionRow;
	readonly project: Project | undefined;
	readonly rail: RailRow & { readonly kind: "workspace" };
};

/** The projects below `root`, by name, each with its icon. */
export function useProjects(root: WorkspaceId): { readonly projects: readonly Project[]; readonly settled: boolean } {
	const places = useRolePlaces(root, CONTAINERS);
	const marked = useSelection(Projects, { workspace: root, screen: "etienne.t3sidebar.projects" });
	const paging = useAction();
	const more = marked.kind === "ready" && marked.moreAfter ? marked.more : undefined;
	const { run } = paging;
	useEffect(() => {
		if (more !== undefined) void run(more);
	}, [more, run]);
	const rows = places.kind === "ready" ? places.rows : undefined;
	const icons = marked.kind === "ready" ? marked.rows : undefined;
	const projects = useMemo(() => {
		const byId = new Map((icons ?? []).map((row) => [row.row, row.marks[ProjectIconMark.name]]));
		return (rows ?? [])
			.filter((row) => row.workspace !== root)
			.map((row): Project => {
				const icon = byId.get(row.workspace);
				return {
					id: row.workspace,
					kind: row.kind,
					name: row.name,
					path: row.path.map((part) => part.workspace),
					icon: typeof icon === "string" ? icon : "",
				};
			})
			.sort((a, b) => a.name.localeCompare(b.name));
	}, [rows, icons, root]);
	return { projects, settled: rows !== undefined && icons !== undefined && more === undefined };
}

const CONTAINERS = { containers: true } as const;

/** How many sessions load by themselves; older ones wait behind Show more. */
const LOADED = 200;

/** Every session below `root`, held for the app's life under one screen, so a move in the app opens no new list. */
export function useSessions(
	root: WorkspaceId,
	projects: readonly Project[],
): { readonly hold: PagedHold<SessionRow>; readonly sessions: readonly Session[] } {
	const hold = useSelection(Sessions, { workspace: root, screen: "etienne.t3sidebar.sessions" });
	const paging = useAction();
	const rows = hold.kind === "ready" ? hold.rows : undefined;
	const more = hold.kind === "ready" && hold.moreAfter && hold.rows.length < LOADED ? hold.more : undefined;
	const { run } = paging;
	useEffect(() => {
		if (more !== undefined && rows !== undefined) void run(more);
	}, [more, rows, run]);
	const [cache] = useState(() => new WeakMap<SessionRow, Session>());
	const sessions = useMemo(() => {
		const byId = new Map(projects.map((project) => [project.id, project]));
		return (rows ?? []).map((row) => {
			const project = byId.get(row.parent);
			const kept = cache.get(row);
			if (kept !== undefined && kept.project === project) return kept;
			const session = sessionOf(row, project);
			cache.set(row, session);
			return session;
		});
	}, [rows, projects, cache]);
	return { hold, sessions };
}

function sessionOf(row: SessionRow, project: Project | undefined): Session {
	const { touchedAt, attention, summary, marks } = row;
	return {
		id: row.row,
		name: row.name,
		touchedAt,
		attention,
		marks,
		row,
		project,
		rail: {
			kind: "workspace",
			workspace: row.row,
			workspaceKind: row.kind,
			name: row.name,
			path: [...(project?.path ?? [row.parent]), row.row],
			presence: { kind: "present", touchedAt, attention, summary, marks },
			access: undefined,
		},
	};
}

/** Each child session's parent, as the Orchestrator plugin tells it; none while it is off. */
export function useParents(root: WorkspaceId): Parents {
	const hold = useHeld(ParentsObject, { workspace: root }, PARENTS);
	return hold.kind === "ready" ? hold.held.data.parents : NO_PARENTS;
}

const PARENTS = ["parents"] as const;
const NO_PARENTS: Parents = {};

/** Where a session's card leads: a terminal session's to its terminal. */
export function useSessionHref(model: RailModel): (session: Session) => string {
	const { href } = useLinks();
	return (session) =>
		isTerminal(session) ? href({ kind: "workspace", workspace: session.id }, TERMINAL) : model.linkOf(session.rail);
}

/** What the person does to a session: their own marks on it. */
export type SessionActs = {
	pin(session: Session, on: boolean): void;
	settle(session: Session, on: boolean): void;
	/** Snoozes it until a time; `NO_TIME` wakes it. */
	snooze(session: Session, until: number): void;
	/** Tells the Terminal sessions plugin a session is one of its. */
	markTerminal(session: Session): void;
	/** Gives a project its icon (`project-look.ts`). */
	setIcon(project: Project, icon: string): void;
};

/** The person's acts, and the last refusal's words. */
export function useSessionActs(): {
	readonly acts: SessionActs;
	/** Whether the acts reach the Pi yet. */
	readonly ready: boolean;
	readonly error: string | undefined;
} {
	const hold = useHeld(MyMarks, {}, NO_READ);
	const marks = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(marks);
	const { overlap } = action;
	const acts = useMemo((): SessionActs => {
		const set = (session: Session, values: readonly (readonly [{ readonly name: string }, number | boolean])[]) => {
			if (marks === undefined) return;
			void overlap(async (ctx: Context) => {
				for (const [mark, value] of values)
					if ((session.marks[mark.name] ?? NO_TIME) !== value)
						await marks.plain.set({ workspace: session.id, row: session.id, mark: mark.name, value }, ctx);
			});
		};
		return {
			// A pinned session is one to keep in sight: pinning wakes and un-settles it.
			pin: (session, on) =>
				set(
					session,
					on
						? [
								[PinnedAt, Date.now()],
								[SettledAt, NO_TIME],
								[SnoozedUntil, NO_TIME],
							]
						: [[PinnedAt, NO_TIME]],
				),
			// Never before the row's own time: the two clocks may differ.
			settle: (session, on) => set(session, [[SettledAt, on ? Math.max(Date.now(), session.touchedAt) : NO_TIME]]),
			snooze: (session, until) => set(session, [[SnoozedUntil, until]]),
			markTerminal: (session) =>
				set(session, [
					[TerminalMark, true],
					[OldTerminalMark, false],
				]),
			setIcon: (project, icon) => {
				if (marks === undefined) return;
				void overlap((ctx: Context) =>
					marks.plain.set(
						{ workspace: project.id, row: project.id, mark: ProjectIconMark.name, value: icon },
						ctx,
					),
				);
			},
		};
	}, [marks, overlap]);
	return { acts, ready: marks !== undefined, error: action.error };
}

const NO_READ = [] as const;

/** The time, read again every half minute: a snooze ends and a working time grows without anything else changing. */
export function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

/** Hands the terminal sessions made while this plugin made them over to the Terminal sessions plugin, once it is on. */
export function useKeptTerminals(sessions: readonly Session[], on: boolean, ready: boolean, acts: SessionActs): void {
	const kept = useRef(new Set<WorkspaceId>());
	useEffect(() => {
		if (!on || !ready) return;
		for (const session of sessions) {
			if (session.marks[OldTerminalMark.name] !== true || kept.current.has(session.id)) continue;
			kept.current.add(session.id);
			acts.markTerminal(session);
		}
	}, [sessions, on, ready, acts]);
}
