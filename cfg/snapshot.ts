// The Pi as the file writes it: its projects, nested as they are, with their folders and MCP servers, and Global's own.
// Left out: sessions and what people make, sign-ins, a server another plugin or an mcp.json keeps, what is archived.

import type { Ctx, PiRoamPrincipal, Reference, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ThingsList, Workspace } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { folderInFile, originOf } from "./git.ts";
import { type Place, type Places, pointer, type Server, type Servers, type Snapshot, sandboxKey } from "./places.ts";
import { sandboxOf } from "./sandbox.ts";
import { readSettings } from "./settings.ts";

type AsServer = Ctx<PiRoamPrincipal>;

/** The projects right below `workspace`, by name (of two of one name, the first alone). */
export async function projectsBelow(workspace: WorkspaceId, ctx: AsServer): Promise<ReadonlyMap<string, WorkspaceId>> {
	const held = await ctx.get(Workspace, { workspace });
	const found = new Map<string, WorkspaceId>();
	const children = await held.children!.watch(ctx);
	for (const row of children.value.rows)
		if (row.kind === Project.name && !found.has(row.name)) found.set(row.name, row.workspace);
	await children.stop();
	return found;
}

/** The names of the MCP servers that live in `workspace`, with their things. */
export async function serversIn(workspace: WorkspaceId, ctx: AsServer) {
	const list = await (await ctx.get(ThingsList, { workspace, kind: McpServerKind.name, from: "here" })).list.watch(
		ctx,
	);
	const { rows } = list.value;
	await list.stop();
	return rows;
}

async function readServers(
	things: Reference<typeof Things>,
	workspace: WorkspaceId,
	home: string,
	ctx: AsServer,
): Promise<{ mcpServers?: Servers }> {
	const found: Record<string, Server> = {};
	for (const { thing, name } of await serversIn(workspace, ctx)) {
		if ((await things.keptOf({ thing }, ctx)) !== null) continue;
		const held = await ctx.get(McpServerKind.contract, { workspace, thing: thing as never });
		const transport = held.transport!.value;
		if (transport === null || held.source!.value !== null) continue;
		const alias = held.alias!.value === "" ? {} : { alias: held.alias!.value };
		found[name] =
			transport.kind === "http"
				? { url: transport.url, ...alias }
				: {
						command: transport.command,
						args: transport.args,
						...(transport.folder === undefined ? {} : { cwd: folderInFile(transport.folder, home) }),
						...alias,
					};
	}
	return Object.keys(found).length === 0 ? {} : { mcpServers: found };
}

/**
 * The Pi now. `before` is the file's: a project whose folder isn't cloned here yet keeps the repository it had, and one
 * whose sandbox isn't here the sandbox it had, its key added to `waiting`. `made`: whether an entry was made here.
 */
export async function takeSnapshot(
	home: string,
	before: Snapshot,
	ctx: AsServer,
	made: (key: string) => boolean = () => false,
	waiting = new Set<string>(),
): Promise<Snapshot> {
	const things = await ctx.get(Things, {});
	const pi = await things.pi({}, ctx);
	const below = async (workspace: WorkspaceId, known: Places | undefined, at: string): Promise<Places | undefined> => {
		const found: Record<string, Place> = {};
		for (const [name, project] of await projectsBelow(workspace, ctx)) {
			const { location } = await nearestDefaults(project, ctx);
			// None where sessions start in scratch folders, maybe on another machine: what is in the project is kept all the same.
			const folder = location?.kind === "folder" ? location.location.folder : undefined;
			const repository = folder === undefined ? undefined : ((await originOf(folder)) ?? known?.[name]?.repository);
			const key = at + pointer(name);
			const projects = await below(project, known?.[name]?.projects, `${key}/projects`);
			const here = await sandboxOf(project, ctx);
			let sandbox = here === "no machine" ? undefined : here;
			if (sandbox === undefined && (here === "no machine" || !made(sandboxKey(key)))) {
				sandbox = known?.[name]?.sandbox;
				waiting.add(sandboxKey(key));
			}
			found[name] = {
				...(folder === undefined ? {} : { folder: folderInFile(folder, home) }),
				...(repository === undefined ? {} : { repository }),
				...(sandbox === undefined ? {} : { sandbox }),
				...(await readServers(things, project, home, ctx)),
				...(projects === undefined ? {} : { projects }),
			};
		}
		return Object.keys(found).length === 0 ? undefined : found;
	};
	const workspaces = await below(pi, before.workspaces, "/workspaces");
	return {
		settings: await readSettings(pi, ctx),
		...(await readServers(things, pi, home, ctx)),
		...(workspaces === undefined ? {} : { workspaces }),
	};
}
