// Making a terminal session: a part of the page that waits for an ask (`useStartTerminal`), from whichever plugin's
// button, and the plugin's own button and command, which ask for the project shown.

import { Button } from "@earendil-works/elanor-react";
import {
	type Context,
	MyMarks,
	PI_WORKSPACE,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	TerminalIcon,
	useAction,
	useCommand,
	useHeld,
	useLocate,
	useMessages,
	usePageSlot,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { AGENT_TEXT } from "./agent-text.ts";
import { TerminalMark } from "./contract.ts";
import { type Asked, AskedSlot, FailedSlot, NewTerminalSession, useStartTerminal } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { terminalName } from "./name.ts";
import { useTerminalOpener } from "./opener.ts";

/** The part of the page making what is asked for; it draws nothing. */
export function TerminalSessionsHold() {
	const [asked, setAsked] = usePageSlot(AskedSlot);
	const [, setFailed] = usePageSlot(FailedSlot);
	const open = useTerminalOpener();
	const onMade = useCallback(
		(session: SessionId) => {
			setAsked(null);
			setFailed(null);
			open(session);
		},
		[setAsked, setFailed, open],
	);
	const onFailed = useCallback(
		(why: string) => {
			setAsked(null);
			setFailed(why);
		},
		[setAsked, setFailed],
	);
	return (
		<>
			<StartCommand />
			{asked === null ? null : <Maker asked={asked} key={asked.at} onFailed={onFailed} onMade={onMade} />}
		</>
	);
}

/** Makes one terminal session as it mounts: the session, its mark, then the instructions in it. */
function Maker({
	asked: { place },
	onMade,
	onFailed,
}: {
	readonly asked: Asked;
	readonly onMade: (session: SessionId) => void;
	readonly onFailed: (why: string) => void;
}) {
	const { t } = useMessages(messages);
	const held = useWorkspace(place, CHILDREN);
	const mine = useHeld(MyMarks, {}, NO_READ);
	const { run } = useAction();
	const [made, setMade] = useState<SessionId>();
	const inside = useWorkspace(made, NO_READ);
	// What each step waits for; each runs once.
	const make = held.kind === "ready" ? held.held.can.make : undefined;
	const taken = held.kind === "ready" ? held.held.data.children.rows : undefined;
	const marks = mine.kind === "ready" ? mine.held.plain : undefined;
	const instruct = inside.kind === "ready" ? inside.held.can.make : undefined;
	const step = useRef<"session" | "instructions" | "done">("session");
	const act = useCallback(
		async (call: (ctx: Context) => Promise<void>) => {
			const result = await run(call);
			if (result.kind === "failed") onFailed(result.error);
		},
		[run, onFailed],
	);
	const refused =
		held.kind === "failed"
			? held.error
			: held.kind === "unavailable" || (held.kind === "ready" && make === undefined)
				? t("notHere")
				: undefined;
	useEffect(() => {
		if (refused !== undefined) onFailed(refused);
	}, [refused, onFailed]);
	const word = t("terminal");
	useEffect(() => {
		if (step.current !== "session" || make === undefined || marks === undefined || taken === undefined) return;
		step.current = "instructions";
		const name = terminalName(word, new Set(taken.map((row) => row.name)));
		void act(async (ctx) => {
			const { workspace } = await make.makeWorkspace({ kind: SessionWorkspace.name, name, input: {} }, ctx);
			await marks.set({ workspace, row: workspace, mark: TerminalMark.name, value: true }, ctx);
			setMade(sessionOf(workspace));
		});
	}, [make, marks, taken, word, act]);
	const title = t("agentInstructions");
	useEffect(() => {
		if (step.current !== "instructions" || made === undefined || instruct === undefined) return;
		step.current = "done";
		void act(async (ctx) => {
			await instruct.makeThing({ kind: InstructionsKind.name, name: title, input: { text: AGENT_TEXT } }, ctx);
			onMade(made);
		});
	}, [made, instruct, title, act, onMade]);
	return null;
}

const NO_READ = [] as const;
const CHILDREN = ["children"] as const;
const INFO = ["info"] as const;

/** The project shown, or the one of the session shown; Global where none is. */
function useShownPlace(): WorkspaceId | undefined {
	const route = useRoute();
	const target = route.kind === "target" || route.kind === "at" ? route.target : undefined;
	const located = useLocate(target);
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const place =
		located.kind === "ready" ? located.path.findLast((row) => row.kind !== SessionWorkspace.name) : undefined;
	return place?.workspace ?? (pi.kind === "ready" ? pi.held.data.info.workspace : undefined);
}

/** New terminal session in Cmd+K, wherever nothing nearer handles it. */
function StartCommand() {
	const place = useShownPlace();
	const terminal = useStartTerminal();
	useCommand(
		NewTerminalSession,
		place === undefined || terminal === undefined ? undefined : () => terminal.start(place),
	);
	return null;
}

/** The coding app's rail: a button below New. */
export function RailButton() {
	const { t } = useMessages(messages);
	const place = useShownPlace();
	const terminal = useStartTerminal();
	return (
		<>
			<Button
				data-terminal-sessions-new=""
				hierarchy="tertiary"
				disabled={place === undefined || terminal === undefined}
				iconStart={<TerminalIcon />}
				onClick={() => place !== undefined && terminal?.start(place)}
				style={{ justifyContent: "flex-start", inlineSize: "100%" }}
			>
				{t("newTerminal")}
			</Button>
			<ErrorLine text={terminal?.error} />
		</>
	);
}
