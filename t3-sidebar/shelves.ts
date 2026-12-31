// Which shelf a session is on, and in what order: T3 Code's rules as pure functions, so each is one test.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PinnedAt, SettledAt, SnoozedUntil } from "./contract.ts";

export type Shelf = "pinned" | "active" | "working" | "snoozed" | "settled";

/** What the rules read of a session's row. */
export type ShelvedRow = {
	readonly touchedAt: number;
	readonly attention: string;
	readonly marks: Readonly<Record<string, unknown>>;
};

/** A time mark of `row`; 0 where none is stored. */
export function timeOf(row: Pick<ShelvedRow, "marks">, mark: { readonly name: string }): number {
	const value = row.marks[mark.name];
	return typeof value === "number" ? value : 0;
}

/** The shelf of `row` at `now`: snoozed, then settled, pinned, working, else active. */
export function shelfOf(row: ShelvedRow, now: number): Shelf {
	if (timeOf(row, SnoozedUntil) > now) return "snoozed";
	const settledAt = timeOf(row, SettledAt);
	// A message or an answer after it was settled brings a session back.
	if (settledAt > 0 && settledAt >= row.touchedAt && row.attention !== "working") return "settled";
	if (timeOf(row, PinnedAt) > 0) return "pinned";
	return row.attention === "working" ? "working" : "active";
}

const DAY = 24 * 60 * 60_000;

/** Whether `row` stayed settled for `days` at `now`. Something happening in it un-settles it, so it was idle too. */
export function isDue(row: ShelvedRow, days: number, now: number): boolean {
	return days > 0 && shelfOf(row, now) === "settled" && now - timeOf(row, SettledAt) >= days * DAY;
}

/** `rows` on their shelves, each in its own order. */
export function shelvesOf<R extends ShelvedRow>(
	rows: readonly R[],
	now: number,
): Readonly<Record<Shelf, readonly R[]>> {
	const shelves: Record<Shelf, R[]> = { pinned: [], active: [], working: [], snoozed: [], settled: [] };
	for (const row of rows) shelves[shelfOf(row, now)].push(row);
	const newest = (a: R, b: R) => b.touchedAt - a.touchedAt;
	shelves.pinned.sort((a, b) => timeOf(b, PinnedAt) - timeOf(a, PinnedAt));
	shelves.active.sort(newest);
	shelves.working.sort(newest);
	shelves.snoozed.sort((a, b) => timeOf(a, SnoozedUntil) - timeOf(b, SnoozedUntil));
	shelves.settled.sort((a, b) => timeOf(b, SettledAt) - timeOf(a, SettledAt));
	return shelves;
}

/** Whether a place at `path` is in the project filter; an empty filter lets everything through. */
export function inScope(path: readonly WorkspaceId[], scope: readonly WorkspaceId[]): boolean {
	return scope.length === 0 || scope.some((id) => path.includes(id));
}

/** The time a snooze lasts until, for "until I wake it": far past any clock, yet a safe integer. */
export const FOREVER = 8_640_000_000_000_000;

export type SnoozeChoice = "hour" | "evening" | "tomorrow" | "week" | "forever";

/** When each snooze choice offered at `now` wakes: in an hour, 18:00 (before 17:00), tomorrow and next Monday at 9:00. */
export function snoozeChoices(now: Date): readonly { readonly choice: SnoozeChoice; readonly until: number }[] {
	const at = (days: number, hour: number) =>
		new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
	const toMonday = (8 - now.getDay()) % 7 || 7;
	return [
		{ choice: "hour", until: now.getTime() + 3_600_000 },
		...(now.getHours() < 17 ? [{ choice: "evening" as const, until: at(0, 18) }] : []),
		{ choice: "tomorrow", until: at(1, 9) },
		// On a Sunday, tomorrow is Monday already.
		...(toMonday > 1 ? [{ choice: "week" as const, until: at(toMonday, 9) }] : []),
		{ choice: "forever", until: FOREVER },
	];
}

/** The id `step` rows from `current` in `ids`, wrapping; the first or last one where `current` is not listed. */
export function neighbour<T>(ids: readonly T[], current: T | undefined, step: 1 | -1): T | undefined {
	if (ids.length === 0) return undefined;
	const at = current === undefined ? -1 : ids.indexOf(current);
	if (at === -1) return step === 1 ? ids[0] : ids.at(-1);
	return ids[(at + step + ids.length) % ids.length];
}
