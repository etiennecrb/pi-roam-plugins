// Which secret and which MCP server each Exa key has. Server code of this plugin only: it checks no caller, and holds no
// key, only its token in Pi's vault.

import {
	bool,
	type FacetHost,
	map,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	type Static,
	str,
	until,
} from "@earendil-works/pi-roam/v1";
import { McpSignInSources } from "@earendil-works/pi-roam/v1/server/mcp";
import { ExaKeyId } from "./contract.ts";
import { exaPlugin } from "./plugin.ts";

/** `server`: `""` until it is made; `leaving`: being deleted, with its server. */
const Row = obj({ token: str(), server: str(), leaving: bool() });
export type Row = Static<typeof Row>;

const Rows = exaPlugin.document("keys", {
	schema: obj({ keys: map(Row) }),
	version: 1,
	initial: () => ({ keys: {} }),
	persist: true,
	checkpointWhen: () => true,
});

export const ExaKeys = exaPlugin.local("keys-store", {
	version: 1,
	params: {},
	members: {
		keys: map(Row),
		add: method(obj({ key: ExaKeyId, token: str() }), nul()),
		/** Changes a key's row; nothing once it is gone. */
		change: method(obj({ key: ExaKeyId, token: opt(str()), server: opt(str()), leaving: opt(bool()) }), nul()),
		drop: method(obj({ key: ExaKeyId }), nul()),
		/** Waits until the mcp plugin knows sign-in source `source`: it makes a server only for one it knows. */
		known: method(obj({ source: str() }), nul()),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ExaKeys, (_params, self) => {
		const rows = self.document(Rows);
		const sources = self.registry(McpSignInSources);
		return {
			keys: self.derive([rows], ([{ keys }]) => keys),
			add: ({ key, token }, ctx) =>
				self.tx(async (tx) => {
					(await tx.draft(rows)).keys[key] = { token, server: "", leaving: false };
					return null;
				}, ctx),
			change: ({ key, token, server, leaving }, ctx) =>
				self.tx(async (tx) => {
					const row = (await tx.draft(rows)).keys[key];
					if (row === undefined) return null;
					if (token !== undefined) row.token = token;
					if (server !== undefined) row.server = server;
					if (leaving !== undefined) row.leaving = leaving;
					return null;
				}, ctx),
			drop: ({ key }, ctx) =>
				self.tx(async (tx) => {
					delete (await tx.draft(rows)).keys[key];
					return null;
				}, ctx),
			known: async ({ source }, ctx) => {
				await until(sources, (now) => now.has(source), ctx);
				return null;
			},
		};
	});
}
