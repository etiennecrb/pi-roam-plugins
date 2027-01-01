// The Exa key on the server: the key in Pi's vault, and its MCP server, which the mcp plugin runs as any other. Each key is
// a sign-in source of that plugin's: it names Exa's address, the only one the key is ever sent to, and gives the key to
// one request at a time. The key and its server go together, whichever is deleted.

import {
	type Ctx,
	contribute,
	defineFacet,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type Reference,
	type ThingId,
} from "@earendil-works/pi-roam/v1";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { makeThing, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { CredentialFlows, saveSignInCredential } from "@earendil-works/pi-roam/v1/server/auth";
import { type McpSignInSource, McpSignInSources } from "@earendil-works/pi-roam/v1/server/mcp";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { EXA_FLOW, type ExaKeyId, ExaKeyKind } from "./contract.ts";
import { exaFlow } from "./flow.ts";
import { messages } from "./messages.ts";
import { exaPlugin } from "./plugin.ts";
import { ExaKeys, serveStore } from "./store.ts";

const MCP_URL = "https://mcp.exa.ai/mcp";

/** The server's name, and so its tools': `mcp__exa__…`. */
const SERVER_NAME = "exa";

/** The name of a key's sign-in source, and of its server's make: made again, it is the same server. */
const sourceOf = (key: ThingId) => `${exaPlugin.name}.${key}`;

export default defineFacet((host, facet) => {
	serveStore(host);
	facet.contribute(CredentialFlows, [exaFlow]);

	contribute(host, exaPlugin.id("sources"), (self) => {
		const store = self.get(ExaKeys, {});
		const secrets = self.get(Secrets, {});
		const things = self.get(Things, {});
		const sources = self.writable<readonly McpSignInSource[]>([]);
		// A new list starts the servers over, so a source itself never tells of a change.
		const changes = self.writable(0);
		const sourceFor = (key: ExaKeyId, token: string): McpSignInSource => ({
			source: sourceOf(key),
			maker: exaPlugin.name,
			label: messages.message("source"),
			signedOut: messages.message("noKey"),
			url: () => MCP_URL,
			token: (context) => withSecret(secrets, { thing: key, token }, (bytes) => textOf(bytes), context),
			changes,
			gone: async (_server, ctx) => {
				const row = store.keys.value?.[key];
				if (row === undefined || row.leaving) return;
				await store.change({ key, leaving: true }, ctx);
				await things.remove({ thing: key }, ctx);
			},
		});
		let listed = "";
		const list = (keys: typeof store.keys.value) => {
			const rows = Object.entries(keys ?? {});
			const now = JSON.stringify(rows.map(([key, { token }]) => [key, token]));
			if (now === listed) return;
			listed = now;
			sources.set(rows.map(([key, { token }]) => sourceFor(key as ExaKeyId, token)));
		};
		self.on(store.keys, ({ value }) => list(value));
		self.onLive(() => list(store.keys.value));
		self.contribute(McpSignInSources, sources);
	});

	thingServer(host, ExaKeyKind, {
		implement: ({ thing, caller, self }) => {
			const store = self.get(ExaKeys, {});
			const secrets = self.get(Secrets, {});
			return {
				server: () => self.derive([store.keys], ([keys]) => keys[thing]?.server ?? ""),
				replaceKey: async ({ attempt }, ctx) => {
					const before = store.keys.value?.[thing]?.token;
					const token = await keep(thing, caller, attempt, ctx);
					await store.change({ key: thing, token }, ctx);
					if (before !== undefined) await secrets.remove({ thing, token: before }, ctx);
					return null;
				},
			};
		},
		making: async ({ thing, input, by }, ctx) => {
			const token = await keep(thing, by, input.attempt, ctx);
			await (await ctx.get(ExaKeys, {})).add({ key: thing, token }, ctx);
		},
		made: async ({ thing, workspace }, ctx) => {
			const source = sourceOf(thing);
			const store = await ctx.get(ExaKeys, {});
			await store.known({ source }, ctx);
			const { thing: server } = await makeThing(
				await ctx.get(Things, {}),
				McpServerKind,
				{
					workspace,
					name: SERVER_NAME,
					input: { transport: { kind: "http", url: MCP_URL }, source },
					by: { kind: "plugin", plugin: exaPlugin.name },
					key: source,
				},
				ctx,
			);
			await store.change({ key: thing, server }, ctx);
		},
		deleted: async (thing, ctx) => {
			const store = await ctx.get(ExaKeys, {});
			const things = await ctx.get(Things, {});
			await removeServer(thing, store, things, ctx);
			await store.drop({ key: thing }, ctx);
		},
	});
});

/** Deletes the key's server, if it is still there; the key itself goes from the vault with its thing. */
async function removeServer(
	key: ExaKeyId,
	store: Reference<typeof ExaKeys>,
	things: Reference<typeof Things>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const server = store.keys.value?.[key]?.server as ThingId | "" | undefined;
	if (server === undefined || server === "") return;
	await store.change({ key, leaving: true }, ctx);
	if ((await things.nameOf({ thing: server }, ctx)) !== null) await things.remove({ thing: server }, ctx);
}

/** Puts the key a person's finished sign-in holds in the vault, for `thing`: its token there. */
async function keep(
	thing: ExaKeyId,
	by: { readonly kind: string; readonly person?: PersonId },
	attempt: AttemptId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	if (by.kind !== "person" || by.person === undefined) throw invalid("args", "exa: only a person gives a key");
	const { token } = await saveSignInCredential(
		{ person: by.person, attempt, flow: EXA_FLOW, thing, binding: "unbound" },
		(value) => ({ value, metadata: null }),
		ctx,
	);
	return token;
}

/** The key, as the vault keeps a sign-in: JSON. */
const textOf = (bytes: Uint8Array): string => JSON.parse(new TextDecoder().decode(bytes)) as string;
