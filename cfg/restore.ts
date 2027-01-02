// Makes what the file names and this Pi lacks. An entry is made once: one that was made here, or backed up from here, and
// is gone now was removed by someone, and stays so. What is here already, by name, is left as it is.

import { mkdir } from "node:fs/promises";
import type { Ctx, PiRoamPrincipal, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { McpServerKind, type McpTransportInput } from "@earendil-works/pi-roam/v1/mcp";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { cloneInto, folderHere } from "./git.ts";
import { type Places, type Problem, pointer, type Server, type Servers, type Snapshot, sandboxKey } from "./places.ts";
import { giveSandbox, startInScratch } from "./sandbox.ts";
import { writeSettings } from "./settings.ts";
import { projectsBelow, serversIn } from "./snapshot.ts";

type AsServer = Ctx<PiRoamPrincipal>;

/** What was made before: `has` an entry's key, and `add` one, kept before the next is made. */
export type Made = { has(key: string): boolean; add(key: string): Promise<void> };

const said = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Makes what is missing, each entry by itself: one that fails is a problem, tried again at the next start. */
export async function restore(
	home: string,
	{ settings, mcpServers, workspaces }: Snapshot,
	made: Made,
	ctx: AsServer,
): Promise<readonly Problem[]> {
	const things = await ctx.get(Things, {});
	const pi = await things.pi({}, ctx);
	const by = { kind: "person", person: await things.owner({}, ctx) } as const;
	const problems: Problem[] = [];
	/** Runs `make` for the entry `key` unless it was made before. */
	const once = async (key: string, make: () => Promise<void>) => {
		if (made.has(key)) return;
		try {
			await make();
			await made.add(key);
		} catch (error) {
			problems.push({ at: key, why: said(error) });
		}
	};

	const servers = async (workspace: WorkspaceId, entries: Servers | undefined, at: string) => {
		if (entries === undefined) return;
		const here = new Set((await serversIn(workspace, ctx)).map(({ name }) => name));
		for (const [name, server] of Object.entries(entries))
			await once(`${at}/mcpServers${pointer(name)}`, async () => {
				if (here.has(name)) return;
				const input = { transport: transportOf(server, home) };
				const { thing } = await makeThing(things, McpServerKind, { workspace, name, input, by }, ctx);
				if (server.alias === undefined) return;
				const held = await ctx.get(McpServerKind.contract, { workspace, thing });
				await held.setAlias!({ alias: server.alias }, ctx);
			});
	};

	const places = async (workspace: WorkspaceId, entries: Places | undefined, at: string) => {
		if (entries === undefined) return;
		const here = new Map(await projectsBelow(workspace, ctx));
		for (const [name, place] of Object.entries(entries)) {
			const key = at + pointer(name);
			await once(key, async () => {
				if (here.has(name)) return;
				// Pi makes a project with a folder only: one without is given scratch folders right after.
				const folder = place.folder === undefined ? home : folderHere(place.folder, home);
				await mkdir(folder, { recursive: true });
				const input = { folder: folder as never };
				const made = (await makeWorkspace(things, Project, { workspace, name, input, by }, ctx)).workspace;
				here.set(name, made);
				if (place.folder === undefined) await startInScratch(made, undefined, ctx);
			});
			const project = here.get(name);
			// Removed or renamed here since: what was in it isn't made elsewhere.
			if (project === undefined) continue;
			await servers(project, place.mcpServers, key);
			await places(project, place.projects, `${key}/projects`);
		}
	};

	for (const [name, values] of Object.entries(settings ?? {}))
		await once(`/settings${pointer(name)}`, async () => {
			if (!(await writeSettings(pi, name, values, ctx))) throw new Error("no such settings");
		});
	await servers(pi, mcpServers, "");
	await places(pi, workspaces, "/workspaces");
	return problems;
}

/**
 * Gives the projects here the sandboxes the file says, each once and as soon as there is a machine for it. Answers what
 * failed; one without a machine is no failure, it waits.
 */
export async function restoreSandboxes(places: Places | undefined, made: Made, ctx: AsServer): Promise<Problem[]> {
	const problems: Problem[] = [];
	const below = async (workspace: WorkspaceId, entries: Places | undefined, at: string) => {
		if (entries === undefined) return;
		const here = await projectsBelow(workspace, ctx);
		for (const [name, { folder, sandbox, projects }] of Object.entries(entries)) {
			const project = here.get(name);
			if (project === undefined) continue;
			const key = at + pointer(name);
			try {
				if (sandbox !== undefined && !made.has(sandboxKey(key)))
					if (await giveSandbox(project, sandbox, folder === undefined, ctx)) await made.add(sandboxKey(key));
			} catch (error) {
				problems.push({ at: sandboxKey(key), why: said(error) });
			}
			await below(project, projects, `${key}/projects`);
		}
	};
	await below(await (await ctx.get(Things, {})).pi({}, ctx), places, "/workspaces");
	return problems;
}

function transportOf(server: Server, home: string): McpTransportInput {
	if ("url" in server) return { kind: "http", url: server.url };
	const { command, args, cwd } = server;
	const folder = cwd === undefined ? {} : { folder: folderHere(cwd, home) as never };
	return { kind: "stdio", command, args: [...args], ...folder };
}

/** Clones each project's repository into its folder while that is there and empty. Answers what couldn't be cloned. */
export async function cloneMissing(home: string, places: Places | undefined, at = "/workspaces"): Promise<Problem[]> {
	const problems: Problem[] = [];
	for (const [name, { folder, repository, projects }] of Object.entries(places ?? {})) {
		const key = at + pointer(name);
		try {
			if (repository !== undefined && folder !== undefined) await cloneInto(folderHere(folder, home), repository);
		} catch (error) {
			problems.push({ at: key, why: `not cloned: ${said(error)}` });
		}
		problems.push(...(await cloneMissing(home, projects, `${key}/projects`)));
	}
	return problems;
}
