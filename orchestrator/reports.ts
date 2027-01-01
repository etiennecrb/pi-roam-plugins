// Telling a parent how each of its children ended, once: a loop on the server, which reads the children's facts whenever a
// session of this Pi changes. The store says what a parent was told, and a report's id is the answer's own, so one sent
// before a restart isn't sent again.

import {
	type Ctx,
	contribute,
	type EpochMs,
	type FacetHost,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	reportError,
	SelectionList,
	type SessionId,
	sleep,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { Ending } from "./contract.ts";
import { happened, isReported } from "./ending.ts";
import { factsOf, type ThingsFacts } from "./facts.ts";
import { orchestratorPlugin } from "./plugin.ts";
import { sendBrief } from "./start.ts";
import { type Row, Store } from "./store.ts";
import { endingOf, excerpt, reportText } from "./texts.ts";

type Root = Ctx<PiRoamPrincipal>;

/** The sessions of this Pi, the last active first: one that starts or ends a run is on the first page, so changes it. */
const Active = orchestratorPlugin.selection("active-sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** How often to look without a change: what failed is tried again, and a change off the first page is seen. */
const LOOK_MS = 30_000;

/** How long a start may take before its child counts as left behind by a crash. */
const START_MS = 120_000;

export function serveReports(host: FacetHost<PiRoamPrincipal>): void {
	serveSelections(host, [Active]);
	contribute(host, orchestratorPlugin.id("reports"), (self) => {
		const store = self.get(Store, {});
		const runtime = self.registry(ServerRuntime);
		let wake = Promise.withResolvers<void>();
		const look = () => wake.resolve();
		/** The children being seen to, and when to try one again that failed. */
		const underWay = new Set<string>();
		const retryAt = new Map<string, number>();

		const seeTo = async (call: string, row: Row, facts: ThingsFacts | undefined, root: Root) => {
			if (underWay.has(call) || (retryAt.get(call) ?? 0) > Date.now()) return;
			underWay.add(call);
			try {
				await see(call, row, facts, root);
				retryAt.delete(call);
			} catch (error) {
				if (root.abortSignal?.aborted === true) return;
				retryAt.set(call, Date.now() + LOOK_MS);
				reportError(`orchestrator: child ${row.session} of ${row.parent} wasn't reported`, error, root);
			} finally {
				underWay.delete(call);
			}
		};
		self.on(store.rows, look);
		self.onLive(async (ctx) => {
			await runtime.value.host.root(async (root) => {
				const active = await root.get(SelectionList, {
					screen: orchestratorPlugin.id("reports"),
					selection: Active.name,
					workspace: PI_WORKSPACE,
				});
				const followed = await active.list.watch(ctx);
				followed.start(async () => look());
				try {
					while (ctx.abortSignal?.aborted !== true) {
						wake = Promise.withResolvers<void>();
						const rows = Object.entries(store.rows.value);
						const facts = await factsOf(
							rows.flatMap(([, { session, parent }]) => (session === "" ? [] : [session as SessionId, parent])),
							root,
						);
						// An archived parent hears of it once it is back.
						for (const [call, row] of rows)
							if (facts.has(row.parent) || row.session === "")
								void seeTo(call, row, facts.get(row.session as SessionId), root);
						await Promise.race([wake.promise, sleep(LOOK_MS, ctx)]);
					}
				} finally {
					await followed.stop();
				}
			}, ctx);
		});
	});
}

/** Sees to one child: its brief if it hasn't it, else what happened to it since its parent was told. */
async function see(call: string, row: Row, facts: ThingsFacts | undefined, root: Root): Promise<void> {
	const store = await root.get(Store, {});
	const late = Date.now() - row.startedAt > START_MS;
	if (row.session === "") {
		if (late) await store.drop({ call }, root);
		return;
	}
	const child = { session: row.session as SessionId, name: row.name };
	if (row.brief !== "" && facts !== undefined) {
		if (late) await sendBrief(call, row, root);
		return;
	}
	const report = async (ending: Ending, id: string, text: string) =>
		(await root.get(SessionControl, { session: row.parent })).send(
			{
				text: reportText(child, ending, text),
				author: { kind: "agent", ...child },
				requestId: `child:${id}`,
				// As a subagent's report: into the run under way at its next step, else a run of its own.
				whenBusy: "steer",
			},
			root,
		);
	const now = happened(row, facts);
	switch (now.kind) {
		case "nothing":
			return;
		case "answered": {
			const read = await (await root.get(SessionControl, { session: child.session })).answer({ entries: 20 }, root);
			// It works again: its next answer comes here by itself.
			if (read.state === "working") return;
			const answer = read.answers.at(-1);
			const text = answer?.text ?? "";
			const ending = endingOf(text);
			const told = isReported(row.owed, answer?.author ?? null);
			if (told) await report(ending, `answer:${now.at}`, text);
			// A question leaves the result owed, whoever answers it.
			const owed = told ? ending === "question" : row.owed;
			const last = { ending, text: excerpt(text), at: now.at as EpochMs };
			await store.told({ call, last, owed, answeredAt: now.at }, root);
			return;
		}
		case "failed":
		case "stopped": {
			await report(now.kind, `${now.kind}:${now.at}`, now.reason);
			const last = { ending: now.kind, text: now.reason, at: now.at as EpochMs };
			await store.told({ call, last, owed: true, endedAt: now.at }, root);
			return;
		}
		case "closed": {
			if (row.owed) await report("closed", "closed", "");
			const last = { ending: "closed", text: row.last?.text ?? "", at: Date.now() as EpochMs } as const;
			await store.told({ call, last, closed: true }, root);
		}
	}
}
