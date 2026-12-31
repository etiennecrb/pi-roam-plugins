// Global's switches the backup holds: each a thing Pi has one of, read whole and set through the thing's own methods.

import { type Ctx, type PiRoamPrincipal, until, type WorkspaceId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { AgentsFilesKind, SkillsKind, TemplatesKind } from "@earendil-works/pi-roam/v1/prompt";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { CODING_SWITCHES, CodingToolsKind } from "@earendil-works/pi-roam/v1/tools";
import type { Settings } from "./places.ts";

type AsServer = Ctx<PiRoamPrincipal>;
type Values = Readonly<Record<string, unknown>>;

/** One thing's switches: read as the file writes them, and set from there. */
type Holder = {
	read(pi: WorkspaceId, ctx: AsServer): Promise<Values>;
	write(pi: WorkspaceId, values: Values, ctx: AsServer): Promise<void>;
};

/** How long a thing Pi makes at its start may take to be there, in milliseconds. */
const MADE_WITHIN = 10_000;

/** The one thing of `kind`, waited for: at a Pi's first start this plugin may come before the thing is made. */
export async function seedOf(kind: { readonly name: string }, ctx: AsServer, within = MADE_WITHIN): Promise<string> {
	const { thing } = await ctx.get(OneThing, { kind: kind.name as never });
	const late = AbortSignal.timeout(within);
	try {
		return await until<string>(thing, (id) => id !== "", withAbortSignal(late, ctx));
	} catch (error) {
		if (late.aborted) throw new Error(`Pi has no ${kind.name}: is its plugin on?`);
		throw error;
	}
}

/** The booleans among `values`: what a file says that isn't one is no switch. */
const switches = (values: Values) =>
	Object.fromEntries(Object.entries(values).filter(([, on]) => typeof on === "boolean"));

const HOLDERS: Readonly<Record<string, Holder>> = {
	agentsFiles: {
		read: async (workspace, ctx) => {
			const held = await ctx.get(AgentsFilesKind.contract, {
				workspace,
				thing: (await seedOf(AgentsFilesKind, ctx)) as never,
			});
			return {
				serverGlobal: held.serverGlobal!.value,
				machineGlobal: held.machineGlobal!.value,
				workingFolder: held.workingFolder!.value,
			};
		},
		write: async (workspace, values, ctx) => {
			const held = await ctx.get(AgentsFilesKind.contract, {
				workspace,
				thing: (await seedOf(AgentsFilesKind, ctx)) as never,
			});
			await held.set!(switches(values), ctx);
		},
	},
	codingTools: {
		read: async (workspace, ctx) => {
			const held = await ctx.get(CodingToolsKind.contract, {
				workspace,
				thing: (await seedOf(CodingToolsKind, ctx)) as never,
			});
			return { disabled: held.disabled!.value, maxLines: held.maxLines!.value, maxBytes: held.maxBytes!.value };
		},
		write: async (workspace, values, ctx) => {
			const held = await ctx.get(CodingToolsKind.contract, {
				workspace,
				thing: (await seedOf(CodingToolsKind, ctx)) as never,
			});
			const { disabled, maxLines, maxBytes } = values;
			if (Array.isArray(disabled))
				for (const tool of CODING_SWITCHES) await held.switchTool!({ tool, on: !disabled.includes(tool) }, ctx);
			await held.configure!(
				{
					...(typeof maxLines === "number" ? { maxLines } : {}),
					...(typeof maxBytes === "number" ? { maxBytes } : {}),
				},
				ctx,
			);
		},
	},
	promptTemplates: {
		read: async (workspace, ctx) => {
			const held = await ctx.get(TemplatesKind.contract, {
				workspace,
				thing: (await seedOf(TemplatesKind, ctx)) as never,
			});
			return { user: held.user!.value, project: held.project!.value };
		},
		write: async (workspace, values, ctx) => {
			const held = await ctx.get(TemplatesKind.contract, {
				workspace,
				thing: (await seedOf(TemplatesKind, ctx)) as never,
			});
			await held.set!(switches(values), ctx);
		},
	},
	skills: {
		read: async (workspace, ctx) => {
			const held = await ctx.get(SkillsKind.contract, {
				workspace,
				thing: (await seedOf(SkillsKind, ctx)) as never,
			});
			return { user: held.user!.value, project: held.project!.value };
		},
		write: async (workspace, values, ctx) => {
			const held = await ctx.get(SkillsKind.contract, {
				workspace,
				thing: (await seedOf(SkillsKind, ctx)) as never,
			});
			await held.set!(switches(values), ctx);
		},
	},
	subagents: {
		read: async (workspace, ctx) => {
			const held = await ctx.get(SubagentToolsKind.contract, {
				workspace,
				thing: (await seedOf(SubagentToolsKind, ctx)) as never,
			});
			return { enabled: held.enabled!.value, manage: !held.disabled!.value.includes("manage") };
		},
		write: async (workspace, values, ctx) => {
			const held = await ctx.get(SubagentToolsKind.contract, {
				workspace,
				thing: (await seedOf(SubagentToolsKind, ctx)) as never,
			});
			if (typeof values.enabled === "boolean") await held.set!({ enabled: values.enabled }, ctx);
			if (typeof values.manage === "boolean") await held.switchTool!({ tool: "manage", on: values.manage }, ctx);
		},
	},
};

/** Global's switches as they are now. */
export async function readSettings(pi: WorkspaceId, ctx: AsServer): Promise<Settings> {
	const found: Record<string, Values> = {};
	for (const [name, holder] of Object.entries(HOLDERS)) found[name] = await holder.read(pi, ctx);
	return found;
}

/** Sets the switches `name` holds; whether there is such a name. */
export async function writeSettings(pi: WorkspaceId, name: string, values: Values, ctx: AsServer): Promise<boolean> {
	const holder = HOLDERS[name];
	await holder?.write(pi, values, ctx);
	return holder !== undefined;
}
