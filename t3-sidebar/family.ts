// Where a child session of the Orchestrator plugin goes in the list: under its parent, unless the person put it elsewhere
// or it has news of its own. Pure functions, as the shelves' rules.

import { SettledAt } from "./contract.ts";
import { isDue, type Shelf, type ShelvedRow, shelfOf, shelvesOf, timeOf } from "./shelves.ts";

type FamilyRow = ShelvedRow & { readonly id: string };

/** Each child's parent, by their ids. */
export type Parents = Readonly<Record<string, string>>;

/**
 * Whether `child` shows under `parent`. On one shelf, always. One that was pinned, snoozed or settled by itself stands on
 * its own; else it goes where its parent goes, and comes back from a snoozed or settled one while it works, or once
 * something happened in it since.
 */
export function follows(child: ShelvedRow, parent: ShelvedRow, now: number): boolean {
	const own = shelfOf(child, now);
	const its = shelfOf(parent, now);
	if (own === its) return true;
	if (own !== "active" && own !== "working") return false;
	if (its === "settled") return own === "active" && child.touchedAt <= timeOf(parent, SettledAt);
	return its !== "snoozed" || own === "active";
}

export type Families<R> = {
	/** What stands on its own, on its shelf. */
	readonly shelves: Readonly<Record<Shelf, readonly R[]>>;
	/** The children shown under a row, by its id, in the order they were made. */
	readonly under: ReadonlyMap<string, readonly R[]>;
	/** The parent of a child that stands on its own, by the child's id: its card names it. */
	readonly parentOf: ReadonlyMap<string, R>;
};

export function familiesOf<R extends FamilyRow>(rows: readonly R[], parents: Parents, now: number): Families<R> {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const under = new Map<string, R[]>();
	const parentOf = new Map<string, R>();
	const alone = rows.filter((row) => {
		// Not in the list (archived, or in another workspace): the child stands on its own.
		const parent = byId.get(parents[row.id] ?? "");
		if (parent === undefined) return true;
		if (parents[parent.id] === undefined && follows(row, parent, now)) {
			under.set(parent.id, [...(under.get(parent.id) ?? []), row]);
			return false;
		}
		parentOf.set(row.id, parent);
		return true;
	});
	// A session's id grows with the time it was made: under its parent, a child keeps its place while others work.
	for (const children of under.values()) children.sort((a, b) => (a.id < b.id ? -1 : 1));
	return { shelves: shelvesOf(alone, now), under, parentOf };
}

/** `rows`, each with the children under it after it. */
export const withChildren = <R extends FamilyRow>(rows: readonly R[], under: Families<R>["under"]): readonly R[] =>
	rows.flatMap((row) => [row, ...(under.get(row.id) ?? [])]);

/**
 * What stayed settled for `days`. The children under such a parent go before it: without it they would come back to the
 * list.
 */
export function dueOf<R extends FamilyRow>(
	rows: readonly R[],
	parents: Parents,
	days: number,
	now: number,
): readonly R[] {
	const { shelves, under } = familiesOf(rows, parents, now);
	return shelves.settled
		.filter((row) => isDue(row, days, now))
		.flatMap((row) => {
			const children = under.get(row.id);
			return children === undefined ? [row] : children;
		});
}
