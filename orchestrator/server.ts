// The plugin on the server: the kind, who is whose child, the reports, and the store emptied of a session deleted for good.

import {
	type Admission,
	type AdmitSelf,
	allow,
	type Caller,
	type Ctx,
	contribute,
	defineFacet,
	deny,
	type FacetHost,
	forbidden,
	obj,
	type PiRoamPrincipal,
	type SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MANAGE, switchSchemas } from "@earendil-works/pi-roam/v1/harness";
import { callerOfPrincipal, givesTo, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { AT_ONCE, AtOnce, type Child, ChildrenKind, Family, Parents, SWITCHES } from "./contract.ts";
import { orchestratorPlugin } from "./plugin.ts";
import { serveReports } from "./reports.ts";
import { listChildren, startChild } from "./start.ts";
import { type Row, Store, serveStore } from "./store.ts";

const Settings = orchestratorPlugin.thingValue(ChildrenKind, "settings", {
	version: 1,
	schema: obj({ disabled: switchSchemas(SWITCHES).Disabled, atOnce: AtOnce }),
	empty: { disabled: [], atOnce: AT_ONCE },
});

const KNOWN = [...SWITCHES, MANAGE] as const;
const inOrder = (names: readonly string[]) => KNOWN.filter((name) => names.includes(name));

export default defineFacet((host) => {
	serveStore(host);
	serveReports(host);
	serveFamily(host);
	contribute(host, orchestratorPlugin.id("forget"), (self) => {
		const store = self.get(Store, {});
		self.contribute(SessionRemoved, async (session, ctx) => void (await store.forget({ session }, ctx)));
	});
	thingServer(host, ChildrenKind, {
		values: [Settings],
		implement: ({ thing, caller, self }) => {
			const settings = Settings.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const asServer = <T>(fn: (root: Ctx<PiRoamPrincipal>) => Promise<T>, ctx: Ctx<PiRoamPrincipal>) =>
				runtime.value.host.root(fn, ctx);
			return {
				disabled: () => self.derive([settings.value], ([{ disabled }]) => inOrder(disabled)),
				atOnce: () => self.derive([settings.value], ([{ atOnce }]) => atOnce),
				switchTool: async ({ tool, on }, ctx) => {
					let written = inOrder([]);
					await settings.update((now) => {
						written = inOrder(on ? now.disabled.filter((name) => name !== tool) : [...now.disabled, tool]);
						return { ...now, disabled: written };
					}, ctx);
					return written;
				},
				setAtOnce: async ({ atOnce }, ctx) => {
					await settings.update((now) => ({ ...now, atOnce }), ctx);
					return null;
				},
				start: (asked, ctx) =>
					asServer((root) => startChild(sessionOfCaller(caller), asked, settings.value.value.atOnce, root), ctx),
				list: (_args, ctx) =>
					asServer(
						async (root) => ({
							children: await listChildren(sessionOfCaller(caller), await root.get(Store, {}), root),
						}),
						ctx,
					),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await Settings.start(thing, { disabled: inOrder(input.disabled), atOnce: input.atOnce ?? AT_ONCE }, ctx);
		},
	});
});

/** Whose children: from who calls, never from what they say. */
function sessionOfCaller(caller: Caller): SessionId {
	if (caller.kind !== "agent") throw forbidden("orchestrator: only a session's agent has child sessions");
	return caller.session;
}

function serveFamily(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Family,
		({ session }, _principal, _admitted, self) => {
			const { rows } = self.get(Store, {});
			return {
				parent: self.derive(
					[rows],
					([now]) => Object.values(now).find((row) => row.session === session)?.parent ?? null,
				),
				children: self.derive([rows], ([now]) => childrenIn(now, session)),
			};
		},
		{ admit: ({ session }, principal, self) => present(session, principal, self) },
	);
	host.serve(
		Parents,
		(_params, _principal, _admitted, self) => ({
			parents: self.derive([self.get(Store, {}).rows], ([now]) =>
				Object.fromEntries(
					Object.values(now).flatMap(({ session, parent }) => (session === "" ? [] : [[session, parent]])),
				),
			),
		}),
		{ admit: ({ workspace }, principal, self) => present(workspace, principal, self) },
	);
}

/** Those still there, the newest first. */
const childrenIn = (rows: Readonly<Record<string, Row>>, parent: SessionId): Child[] =>
	Object.values(rows)
		.filter((row) => row.parent === parent && row.session !== "" && !row.closed)
		.sort((a, b) => b.startedAt - a.startedAt)
		.map(({ session, name, last }) => ({
			session: session as SessionId,
			name,
			...(last === undefined ? {} : { last }),
		}));

const PRESENT = allow({});
const NOT_HERE: Admission<never> = deny("orchestrator: not present there");

const present = (workspace: WorkspaceId, principal: PiRoamPrincipal, self: AdmitSelf) =>
	self.derive([givesTo(self, workspace, callerOfPrincipal(principal))], ([given]) =>
		Object.hasOwn(given, workspace) ? PRESENT : NOT_HERE,
	);
