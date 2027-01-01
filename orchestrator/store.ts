// The children and what their parents were told. Server code of this plugin only: it checks no caller.

import {
	arr,
	bool,
	EpochMs,
	type FacetHost,
	int,
	map,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { Last } from "./contract.ts";
import { orchestratorPlugin } from "./plugin.ts";

/**
 * A child, by the tool call that started it. `session`: `""` until it is made. `brief`: what is still to be sent to it.
 * `owed`: its parent waits for a result. `answeredAt`, `endedAt`, `closed`: the last answer, failure or stop, and removal
 * its parent was told of.
 */
const Row = obj({
	parent: SessionId,
	session: str(),
	name: str(),
	startedAt: EpochMs,
	brief: str(),
	owed: bool(),
	answeredAt: int(),
	endedAt: int(),
	closed: bool(),
	last: opt(Last),
});
export type Row = Static<typeof Row>;

const Rows = orchestratorPlugin.document("children-rows", {
	schema: obj({ rows: map(Row) }),
	version: 1,
	initial: () => ({ rows: {} }),
	persist: true,
	checkpointWhen: () => true,
});

const Call = { call: str() };

export const Store = orchestratorPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		rows: map(Row),
		/**
		 * Keeps a place for a child, unless its parent has `atOnce` at work: those of `working`, and those that haven't
		 * ended a run yet. Answers whether there is one.
		 */
		reserve: method(
			obj({ ...Call, parent: SessionId, name: str(), brief: str(), atOnce: int(), working: arr(SessionId) }),
			bool(),
		),
		made: method(obj({ ...Call, session: SessionId }), nul()),
		briefed: method(obj(Call), nul()),
		/** What a child's parent was told, or not (`last` alone). */
		told: method(
			obj({
				...Call,
				last: Last,
				owed: opt(bool()),
				answeredAt: opt(int()),
				endedAt: opt(int()),
				closed: opt(bool()),
			}),
			nul(),
		),
		drop: method(obj(Call), nul()),
		/** Forgets a session deleted for good, as a child and as a parent. */
		forget: method(obj({ session: SessionId }), nul()),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const document = self.document(Rows);
		return {
			rows: self.derive([document], ([{ rows }]) => rows),
			reserve: ({ call, parent, name, brief, atOnce, working }, ctx) =>
				self.tx(async (tx) => {
					const { rows } = await tx.draft(document);
					const busy = Object.values(rows).filter(
						(row) =>
							row.parent === parent &&
							(row.last === undefined || (working as readonly string[]).includes(row.session)),
					);
					if (busy.length >= atOnce) return false;
					rows[call] = {
						parent,
						session: "",
						name,
						startedAt: Date.now() as EpochMs,
						brief,
						owed: true,
						answeredAt: 0,
						endedAt: 0,
						closed: false,
					};
					return true;
				}, ctx),
			made: ({ call, session }, ctx) =>
				self.tx(async (tx) => {
					const row = (await tx.draft(document)).rows[call];
					if (row !== undefined) row.session = session;
					return null;
				}, ctx),
			briefed: ({ call }, ctx) =>
				self.tx(async (tx) => {
					const row = (await tx.draft(document)).rows[call];
					if (row !== undefined) row.brief = "";
					return null;
				}, ctx),
			told: ({ call, last, owed, answeredAt, endedAt, closed }, ctx) =>
				self.tx(async (tx) => {
					const row = (await tx.draft(document)).rows[call];
					if (row === undefined) return null;
					row.last = last;
					if (owed !== undefined) row.owed = owed;
					if (answeredAt !== undefined) row.answeredAt = answeredAt;
					if (endedAt !== undefined) row.endedAt = endedAt;
					if (closed !== undefined) row.closed = closed;
					return null;
				}, ctx),
			drop: ({ call }, ctx) =>
				self.tx(async (tx) => {
					delete (await tx.draft(document)).rows[call];
					return null;
				}, ctx),
			forget: ({ session }, ctx) =>
				self.tx(async (tx) => {
					const { rows } = await tx.draft(document);
					for (const [call, row] of Object.entries(rows))
						if (row.session === session || row.parent === session) delete rows[call];
					return null;
				}, ctx),
		};
	});
}
