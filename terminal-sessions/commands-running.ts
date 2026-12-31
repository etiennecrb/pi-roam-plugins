// Whether a command runs in a session's terminals. Pi's Terminals plugin tells only its own pages and the session's own
// agents what is in front of a shell, so this reads its registry by name, declaring the little of it used here. Whatever
// it can't make out counts as running: who asks is about to end it.

import { allow, deny, type FacetHost, type PiRoamPrincipal, plugin, type SessionId } from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, type RemoteTerminal } from "@earendil-works/pi-roam/v1/server";
import { Commands } from "./contract.ts";

type Terminal = {
	readonly ended: boolean;
	/** The terminal on its machine; none while that can't be reached. */
	readonly attachment: Pick<RemoteTerminal, "foreground"> | undefined;
};
type Running =
	| { readonly kind: "live"; readonly host: { ofSession(session: SessionId): readonly Terminal[] } }
	| { readonly kind: "restarting" };

/** `RunningTerminalsRegistry` of Pi's `plugins/terminals/host.ts`. */
const RunningTerminals = plugin("pi.terminals").registry<Running, Running>("running", { version: 1 });

export function serveCommands(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Commands,
		({ session }, _principal, _admitted, self) => {
			const terminals = self.registry(RunningTerminals);
			return {
				running: async () => {
					const now = terminals.value;
					if (now.kind !== "live") return true;
					return (await Promise.all(now.host.ofSession(session).map(isBusy))).includes(true);
				},
			};
		},
		{
			admit: ({ session }, principal, self) =>
				self.derive([givesTo(self, session, callerOfPrincipal(principal))], ([given]) =>
					Object.hasOwn(given, session) ? PRESENT : NOT_HERE,
				),
		},
	);
}

const PRESENT = allow({});
const NOT_HERE = deny("terminal-sessions: not present in this session");

/** Whether anything but its shell's prompt is in front of a terminal. */
export async function isBusy(terminal: Terminal): Promise<boolean> {
	if (terminal.ended) return false;
	try {
		return (await terminal.attachment?.foreground())?.kind !== "program";
	} catch {
		// It may have ended meanwhile.
		return !terminal.ended;
	}
}
