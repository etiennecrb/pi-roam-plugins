// The Fly Sprites machine on a session's worker: its agents' tools in the box their folder is in, over the server.

import {
	type Ctx,
	contribute,
	defineFacet,
	type PiRoamPrincipal,
	untilAborted,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Connection, connectionFetch, openProcess, RemoteExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { AGENT_TOOLS } from "./agent-tools.ts";
import { Channel, FlySprites, Where } from "./contract.ts";
import { parking } from "./parking.ts";
import { flySpritesPlugin } from "./plugin.ts";

const Parking = parking(Connection);
/** As `Channel` takes them. */
const CHUNK = 262_144;

type Idle = { readonly idleMs: number; readonly programIdleMs: number };

function connect(ctx: Ctx<PiRoamPrincipal>, machine: MachineId, workspace: WorkspaceId, box: string, idle: Idle) {
	const connection = new Parking({
		...idle,
		transport: async (token, events) => {
			const channel = await ctx.get(Channel, { workspace, machine, box, token });
			let open = true;
			const close = () => {
				if (!open) return;
				open = false;
				channel.release();
			};
			const lost = () => {
				if (!open) return;
				close();
				events.end("The sandbox's connection ended");
			};
			void (async () => {
				while (open) {
					const chunk = await channel.read(ctx);
					if (chunk.length === 0) break;
					events.data(chunk);
				}
			})().then(lost, lost);
			let sent = Promise.resolve();
			return {
				close,
				write: (data) => {
					for (let at = 0; at < data.length; at += CHUNK) {
						const chunk = data.slice(at, at + CHUNK);
						sent = sent.then(async () => void (open && (await channel.write({ chunk }, ctx)))).catch(lost);
					}
				},
			};
		},
	});
	return { connection, http: connectionFetch(connection) };
}

export default defineFacet((host, self) => {
	thingHarness(self, FlySprites);
	thingTools(self, FlySprites, AGENT_TOOLS);
	contribute(host, flySpritesPlugin.id("envs"), (part) => {
		const links = new Map<string, ReturnType<typeof connect>>();
		const live = Promise.withResolvers<Ctx<PiRoamPrincipal>>();
		part.onLive(async (ctx) => {
			live.resolve(ctx);
			await untilAborted(ctx).finally(() => {
				for (const { http, connection } of links.values()) {
					http.close();
					void connection.close();
				}
				links.clear();
			});
		});
		const inBox = async (machine: MachineId, workspace: WorkspaceId, box: string, idle: Idle) => {
			const ctx = await live.promise;
			const key = JSON.stringify([machine, workspace, box]);
			const link = links.get(key) ?? connect(ctx, machine, workspace, box, idle);
			links.set(key, link);
			return link;
		};
		const at = async (machine: MachineId, workspace: WorkspaceId, folder: string) => {
			const ctx = await live.promise;
			const { box, ...idle } = await (await ctx.get(Where, { workspace, machine })).box({ folder }, ctx);
			if (box === "") throw new Error(`No sandbox has ${folder}: a session works in the folder made for it.`);
			return { box, ...(await inBox(machine, workspace, box, idle)) };
		};
		part.contribute(MachineEnvs, [
			{
				kind: FlySprites.name,
				env: async (machine, workspace, { folder }) => {
					const { box, connection } = await at(machine, workspace, folder);
					return new RemoteExecutionEnv({ connection, id: `${FlySprites.name}:${machine}:${box}`, cwd: folder });
				},
				process: async (machine, workspace, { folder }, options) =>
					openProcess((await at(machine, workspace, folder)).connection, { ...options, cwd: folder }),
				// The one call that names no folder: the session's own box.
				fetch: async (machine, workspace, input, init) => {
					const ctx = await live.promise;
					const where = await ctx.get(Where, { workspace, machine });
					const folder = `${await where.uploads(ctx)}/${workspace}`;
					return (await at(machine, workspace, folder)).http.fetch(input, init);
				},
				uploads: async (machine, workspace, context) => {
					const ctx = await live.promise;
					return (await ctx.get(Where, { workspace, machine })).uploads(context);
				},
			},
		]);
	});
});
