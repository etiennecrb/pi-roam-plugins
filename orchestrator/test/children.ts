// A real Pi whose agents answer from scripts: a project whose sessions use one model, and a parent in it on another.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { type Child, ChildrenKind, Family } from "../contract.ts";

const PLUGIN = await copyPlugins(["orchestrator"]);

/** A script of the agent's that starts children of these names. */
export const starting = (...names: string[]) =>
	callAnswer("codemode", {
		code: `const out = []; for (const name of ${JSON.stringify(names)}) { try { out.push(await tools.etiennecrb__orchestrator__children__start({ name, brief: "Do " + name })); } catch (error) { out.push({ refused: String(error.message) }); } } return out;`,
	});

/** What an agent's conversation holds, as JSON, the oldest first. */
type Entry = { readonly kind: string; readonly text: string };

export class Pi {
	server: TestServer;
	readonly owner: PagePerson;
	readonly project: WorkspaceId;
	readonly #folder: string;

	private constructor(server: TestServer, owner: PagePerson, project: WorkspaceId, folder: string) {
		this.server = server;
		this.owner = owner;
		this.project = project;
		this.#folder = folder;
	}

	/** Its project's sessions answer `childScript`, one after the other. */
	static async start(childScript: string[]): Promise<Pi> {
		const folder = await mkdtemp(join(tmpdir(), "orchestrator-"));
		const server = await testServer({ plugins: [PLUGIN, TEST_MODEL_PROVIDER] }, context);
		const owner = await machineOwner(server, context);
		const by = { kind: "person", person: owner.person } as const;
		const make = (input: { folder: never; model: ModelChoice | null }, name: string, at?: WorkspaceId) =>
			server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const workspace = at ?? (await things.pi({}, ctx));
				return (await makeWorkspace(things, Project, { workspace, name, input, by }, ctx)).workspace;
			}, context);
		const shop = await make({ folder: ids.folder(folder) as never, model: null }, "Work");
		const model = await modelOf(server, owner, shop, childScript);
		const project = await make({ folder: ids.folder(folder) as never, model }, "Webshop", shop);
		return new Pi(server, owner, project, folder);
	}

	async close(): Promise<void> {
		await this.server.close(context);
		await rm(this.#folder, { recursive: true, force: true });
	}

	/** Stops its Pi and starts it again on the same data. */
	async restart(): Promise<void> {
		this.server = await this.server.restart(context);
	}

	root<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
		return this.server.host.root(fn, context);
	}

	async asOwner<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
		return (await this.server.client(this.owner, context)).root(fn, context);
	}

	/** A session of the project whose agent answers `script`. */
	async session(name: string, script: string[], shared = true): Promise<SessionId> {
		const model = await modelOf(this.server, this.owner, this.project, script);
		const by = { kind: "person", person: this.owner.person } as const;
		return this.root(async (ctx) => {
			const input = { model, shared };
			const made = await makeWorkspace(
				await ctx.get(Things, {}),
				SessionWorkspace,
				{ workspace: this.project, name, input, by },
				ctx,
			);
			return sessionOf(made.workspace);
		});
	}

	say(session: SessionId, text: string): Promise<unknown> {
		return this.asOwner(async (ctx) => {
			const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
			return withTicks(feed, "send")!.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
		});
	}

	entries(session: SessionId): Promise<readonly Entry[]> {
		return this.asOwner(async (ctx) => {
			const feed = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "read")!;
			const { items } = await feed.entries({ limit: 50, order: "ascending" }, ctx);
			return (items as { kind: string }[]).map((entry) => ({ kind: entry.kind, text: JSON.stringify(entry) }));
		});
	}

	/** Waits until `session`'s conversation has `count` entries that say `words`; answers them. */
	async said(session: SessionId, words: string, count = 1): Promise<readonly Entry[]> {
		for (let tries = 0; ; tries++) {
			const found = (await this.entries(session)).filter(({ text }) => text.includes(words));
			if (found.length >= count) return found;
			if (tries === 200)
				throw new Error(`nothing says "${words}":\n${(await this.entries(session)).map((e) => e.text).join("\n")}`);
			await new Promise((done) => setTimeout(done, 50));
		}
	}

	/** Waits until `session` has children as `ready` wants them. */
	children(session: SessionId, ready: (children: readonly Child[]) => boolean) {
		return this.asOwner(async (ctx) => {
			const family = await ctx.get(Family, { session });
			return until(family.children, ready, within("the children", ctx));
		});
	}

	/** The id of the thing in effect at `session`. */
	settings(session: SessionId) {
		return this.asOwner(async (ctx) => {
			const list = await ctx.get(ThingsList, { workspace: session, kind: ChildrenKind.name, from: "" });
			return (await until(list.list, ({ rows }) => rows.length > 0, within("the thing", ctx))).rows.at(-1)!.thing;
		});
	}
}

async function modelOf(
	server: TestServer,
	by: PagePerson,
	workspace: WorkspaceId,
	script: string[],
): Promise<ModelChoice> {
	const provider = await testModelProvider(server, { workspace, by, script }, context);
	return { provider, model: ids.model("faux-1"), thinking: "off" };
}
