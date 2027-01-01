// The facts Pi publishes of a session, as the server reads them at once.

import type { Ctx, PiRoamPrincipal, SessionId } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";

export type ThingsFacts = {
	readonly attention: string;
	readonly touchedAt: number;
	readonly run: SessionSummary["run"];
	readonly reason: string;
	readonly answeredAt: number;
};

/** The facts of those of `sessions` that are live. */
export async function factsOf(
	sessions: readonly SessionId[],
	ctx: Ctx<PiRoamPrincipal>,
): Promise<ReadonlyMap<SessionId, ThingsFacts>> {
	if (sessions.length === 0) return new Map();
	const rows = await (await ctx.get(Things, {})).factsOf({ rows: [...sessions] }, ctx);
	return new Map(
		rows.map((row) => {
			// The sessions plugin's summary; none before the session's first facts.
			const summary = row.summary as SessionSummary | null;
			return [
				row.row as SessionId,
				{
					attention: row.attention,
					touchedAt: row.touchedAt,
					run: summary?.run ?? "idle",
					reason: summary?.reason ?? "",
					answeredAt: summary?.answeredAt ?? 0,
				},
			];
		}),
	);
}
