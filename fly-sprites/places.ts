// Where a session is, which decides the setup script it starts with. Pi asks a machine for a new session's folder before the
// session is there, without saying where it will be: so this waits for it.

import {
	arr,
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	str,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Things, WorkspaceKindOf } from "@earendil-works/pi-roam/v1/server";
import { flySpritesPlugin } from "./plugin.ts";

/** Longer than a session's make takes, once it has its folder. */
const MADE_MS = 30_000;

export const Places = flySpritesPlugin.local("places", {
	version: 1,
	params: {},
	members: {
		/** The places session `session` is in, its own first, up to Pi; refused when it isn't made soon. */
		of: method(obj({ session: str() }), arr(str())),
		/** The name of `place`; `""` for one that isn't there. */
		name: method(obj({ place: str() }), str()),
		/** Those of `places` which are still there, archived or not. */
		there: method(obj({ places: arr(str()) }), arr(str())),
	},
});

export function servePlaces(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Places, () => ({
		of: async ({ session }, ctx) => {
			// A session is a workspace.
			let at = session as WorkspaceId;
			const { kind } = await ctx.get(WorkspaceKindOf, { workspace: at });
			await until(
				kind,
				(now) => now !== undefined && now !== null,
				withAbortSignal(AbortSignal.timeout(MADE_MS), ctx),
			);
			const places: string[] = [];
			for (;;) {
				const { info } = await ctx.get(Workspace, { workspace: at });
				await until(info, (now) => now !== undefined, ctx);
				const parent = info.value?.parent ?? null;
				if (parent === null) return places;
				places.push(parent);
				at = parent;
			}
		},
		name: async ({ place }, ctx) => {
			const { kind } = await ctx.get(WorkspaceKindOf, { workspace: place as WorkspaceId });
			await until(kind, (now) => now !== undefined, ctx);
			if (kind.value === null) return "";
			const { info } = await ctx.get(Workspace, { workspace: place as WorkspaceId });
			await until(info, (now) => now !== undefined, ctx);
			return info.value?.name ?? "";
		},
		there: async ({ places }, ctx) => {
			const things = await ctx.get(Things, {});
			const found = await things.archivedOf({ workspaces: places as WorkspaceId[] }, ctx);
			return found.map(({ workspace }) => workspace);
		},
	}));
}
