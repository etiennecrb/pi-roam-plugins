// What happened to a child since its parent last heard of it, from the facts Pi publishes of every session: pure, so each
// rule is one test.

import type { ThingsFacts } from "./facts.ts";
import type { Row } from "./store.ts";

export type Happened =
	| { readonly kind: "nothing" }
	/** A new final answer: whose input it follows says whether the parent hears of it. */
	| { readonly kind: "answered"; readonly at: number }
	| { readonly kind: "failed" | "stopped"; readonly at: number; readonly reason: string }
	| { readonly kind: "closed" };

const NOTHING: Happened = { kind: "nothing" };

/** `facts` is `undefined` for a session archived or deleted. */
export function happened(
	row: Pick<Row, "answeredAt" | "endedAt" | "closed">,
	facts: ThingsFacts | undefined,
): Happened {
	if (facts === undefined) return row.closed ? NOTHING : { kind: "closed" };
	if (facts.attention === "working") return NOTHING;
	const { run, reason, answeredAt } = facts;
	if (run === "failed" || run === "stopped")
		// A session keeps saying so until its next message, which moves its time.
		return facts.touchedAt > row.endedAt ? { kind: run, at: facts.touchedAt, reason } : NOTHING;
	return answeredAt > row.answeredAt ? { kind: "answered", at: answeredAt } : NOTHING;
}

/**
 * Whether the parent hears of a final answer: of each one while the child owes it a result, and then of those to anyone's
 * message but a person's, whose talk with the child is theirs.
 */
export const isReported = (owed: boolean, author: { readonly kind: string } | null): boolean =>
	owed || author?.kind !== "person";
