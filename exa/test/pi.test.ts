// A real Pi with an Exa of the test's own: what it is sent, where the key is kept, and what goes with what.

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { type McpServerId, McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { CredentialSignIns } from "@earendil-works/pi-roam/v1/server/auth";
import { owner, type PagePerson, type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { EXA_FLOW, type ExaKeyId, ExaKeyKind } from "../contract.ts";
import { ExaKeys } from "../store.ts";
import { KEY, SECOND, standInForExa } from "./exa.ts";

const PLUGIN = await copyPlugins(["exa"]);

/** One Pi for every test: it is slow to start. Each test makes, and leaves, things of its own. */
let server: TestServer;
before(
	async () => {
		server = await testServer({ plugins: [PLUGIN] }, context);
		// The vault is made a moment after the start.
		await asServer(server, async (ctx) => {
			const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
			await until(vault.thing, (id) => (id ?? "") !== "", within("the vault", ctx));
		});
	},
	{ timeout: 120_000 },
);
after(() => server?.close(context));

const asServer = <T>(server: TestServer, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	server.host.root(fn, context);

/** Types `key` in the sign-in, as the page does: the finished attempt, or why there is none. */
function typeKey(server: TestServer, who: PagePerson, key: string) {
	return asServer(server, async (ctx) => {
		const signIns = await ctx.get(CredentialSignIns, { person: who.person });
		const attempt = await signIns.start({ flow: EXA_FLOW, method: "api_key" }, ctx);
		await until(signIns.attempt, (now) => JSON.stringify(now).includes('"secret"'), within("the question", ctx));
		const prompt = /"prompt":"([^"]+)"/.exec(JSON.stringify(signIns.attempt.value))?.[1];
		assert.ok(prompt, JSON.stringify(signIns.attempt.value));
		await signIns.answer({ prompt: prompt as never, value: key }, ctx);
		await until(signIns.attempt, (now) => now?.status !== "working", within("the answer", ctx));
		const ended = signIns.attempt.value;
		assert.ok(!JSON.stringify(ended).includes(key), "the page is never shown the key");
		return { attempt, status: ended?.status };
	});
}

async function makeKey(server: TestServer, who: PagePerson): Promise<{ key: ExaKeyId; mcp: McpServerId }> {
	const { attempt } = await typeKey(server, who, KEY);
	const key = await (await server.client(who, context)).root(async (ctx) => {
		const pi = await asServer(server, async (own) => (await own.get(Things, {})).pi({}, own));
		const place = await ctx.get(Workspace, { workspace: pi });
		await until(place.state, () => place.makeThing !== undefined, within("Make", ctx));
		return (await place.makeThing!({ kind: ExaKeyKind.name, name: "Exa", input: { attempt } }, ctx))
			.thing as ExaKeyId;
	}, context);
	const mcp = await asServer(server, async (ctx) => {
		const store = await ctx.get(ExaKeys, {});
		await until(store.keys, (keys) => (keys[key]?.server ?? "") !== "", within("its MCP server", ctx));
		return store.keys.value?.[key]?.server as McpServerId;
	});
	return { key, mcp };
}

/** Runs `fn` with the MCP server held, as Settings holds it: it connects while someone does. */
async function connected(server: TestServer, who: PagePerson, mcp: McpServerId, fn: () => Promise<void>) {
	await (await server.client(who, context)).root(async (ctx) => {
		const pi = await asServer(server, async (own) => (await own.get(Things, {})).pi({}, own));
		const held = await ctx.get(McpServerKind.contract, { thing: mcp, workspace: pi } as never);
		const { status } = held as unknown as { status: Parameters<typeof until<{ kind: string }>>[0] };
		await until(status, (now) => now?.kind === "connected", within("connected", ctx));
		await fn();
	}, context);
}

const gone = (server: TestServer, thing: ExaKeyId | McpServerId) =>
	asServer(server, async (ctx) => (await (await ctx.get(Things, {})).nameOf({ thing }, ctx)) === null);

const remove = (server: TestServer, thing: ExaKeyId | McpServerId) =>
	asServer(server, async (ctx) => (await ctx.get(Things, {})).remove({ thing }, ctx));

async function eventually(what: string, test: () => Promise<boolean>) {
	for (const end = Date.now() + 15_000; !(await test()); await new Promise((next) => setTimeout(next, 50)))
		assert.ok(Date.now() < end, what);
}

it("sends the key to Exa's MCP server alone, and keeps it nowhere readable", async (t) => {
	const sent = standInForExa(t);
	const ada = await owner(server, context);
	const { key, mcp } = await makeKey(server, ada);
	await connected(server, ada, mcp, async () => {});
	const mcpCalls = sent.filter(({ url }) => url === "https://mcp.exa.ai/mcp");
	assert.ok(mcpCalls.length > 0);
	assert.ok(mcpCalls.every((call) => call.key === KEY));

	const files = await readdir(server.dataDir, { recursive: true, withFileTypes: true });
	for (const file of files.filter((entry) => entry.isFile())) {
		const path = join(file.parentPath, file.name);
		assert.ok(!(await readFile(path)).includes(KEY), path);
	}
	assert.equal(await gone(server, key), false);
	assert.deepEqual(server.errors, []);
});

it("refuses a key Exa doesn't know, and one no header can hold", async (t) => {
	const sent = standInForExa(t);
	const ada = await owner(server, context);
	assert.equal((await typeKey(server, ada, "not-a-key")).status, "ended");
	const before = sent.length;
	assert.equal((await typeKey(server, ada, "two words")).status, "ended");
	assert.equal(sent.length, before);
});

it("uses the new key once it is replaced", async (t) => {
	const sent = standInForExa(t);
	const ada = await owner(server, context);
	const { key, mcp } = await makeKey(server, ada);
	await connected(server, ada, mcp, async () => {
		const { attempt } = await typeKey(server, ada, SECOND);
		await (await server.client(ada, context)).root(async (ctx) => {
			const pi = await asServer(server, async (own) => (await own.get(Things, {})).pi({}, own));
			const held = (await ctx.get(ExaKeyKind.contract, { thing: key, workspace: pi } as never)) as unknown as {
				replaceKey(args: { attempt: typeof attempt }, ctx: Ctx<PiRoamPrincipal>): Promise<null>;
			};
			await held.replaceKey({ attempt }, ctx);
		}, context);
		await eventually("the new key is used", async () =>
			sent.some((call) => call.url === "https://mcp.exa.ai/mcp" && call.key === SECOND),
		);
	});
	assert.deepEqual(server.errors, []);
});

for (const first of ["key", "mcp"] as const)
	it(`deletes both when the ${first === "key" ? "key" : "MCP server"} is deleted`, async (t) => {
		standInForExa(t);
		const made = await makeKey(server, await owner(server, context));
		await remove(server, made[first]);
		await eventually("the key goes", () => gone(server, made.key));
		await eventually("its server goes", () => gone(server, made.mcp));
		await eventually("nothing is remembered", () =>
			asServer(server, async (ctx) => {
				const { keys } = await ctx.get(ExaKeys, {});
				await until(keys, (now) => now !== undefined, ctx);
				return keys.value?.[made.key] === undefined;
			}),
		);
		assert.deepEqual(server.errors, []);
	});
