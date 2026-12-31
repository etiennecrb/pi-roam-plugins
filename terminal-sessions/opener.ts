// Shows a terminal session just made. Opening a terminal and arranging the panes are Pi's own commands, reached as Cmd+K
// reaches them: where the session shown handles them.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useLinks, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { commandsAt, runCommand, useCommandsVersion, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { useCallback, useEffect, useState } from "react";
import { TERMINAL } from "./contract.web.ts";

const NEW_TERMINAL = "pi.terminals.new";
// The Terminals pane opens under the chat. As a tab of the chat's group, it leaves the chat to split off to the right.
const MOVE_UP = "pi.layout.move-up";
const PREVIOUS_TAB = "pi.layout.previous-tab";
const SPLIT_RIGHT = "pi.layout.split-right";

/** The terminal's part of the width, in percent. */
const TERMINAL_SHARE = 65;

const TERMINALS_AREA = `side:${TerminalsPane.part}`;

type Opening = {
	readonly session: WorkspaceId;
	/** `resize` once for each step of the divider. */
	readonly step: "arrive" | "join" | "chat" | "split" | "resize" | "terminal";
	/** How many steps the divider has moved. */
	readonly moved: number;
};

/**
 * Shows a session just made: a terminal opened in it, the chat at its right. The session's screen mounts its commands
 * as it loads, so each step waits for the one it needs, and going elsewhere meanwhile ends it. Where the person moves the
 * panes afterwards is theirs: opening the session again changes nothing of it.
 */
export function useTerminalOpener(): (session: WorkspaceId) => void {
	const links = useLinks();
	const narrow = useNarrowViewport();
	const route = useRoute();
	const at = route.kind === "target" || route.kind === "at" ? route.target.workspace : undefined;
	const version = useCommandsVersion();
	const [opening, setOpening] = useState<Opening>();
	// biome-ignore lint/correctness/useExhaustiveDependencies: `version` says the commands on the page changed.
	useEffect(() => {
		if (opening === undefined) return;
		const { session, step, moved } = opening;
		if (at !== session) {
			if (step !== "arrive") setOpening(undefined);
			return;
		}
		const area = document.querySelector<HTMLElement>(`[data-coding-session="${session}"] [data-coding-area]`);
		const shown = area?.dataset.codingArea;
		const next = (to: Opening["step"]) => setOpening({ session, step: to, moved: 0 });
		switch (step) {
			case "arrive":
				// A phone shows one view at a time: nothing to arrange.
				return next(narrow ? "terminal" : "join");
			case "join":
				if (shown === TERMINALS_AREA && run(MOVE_UP)) next("chat");
				return;
			case "chat":
				if (shown === TERMINALS_AREA && run(PREVIOUS_TAB)) next("split");
				return;
			case "split":
				if (shown === "transcript" && run(SPLIT_RIGHT)) next("resize");
				return;
			case "resize": {
				// The divider takes the arrow keys, as any separator that takes the focus.
				const divider = area?.querySelector<HTMLElement>("[data-pane-divider]");
				if (divider == null) return;
				if (moved > 5 || Number(divider.ariaValueNow) >= TERMINAL_SHARE) return next("terminal");
				divider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
				return setOpening({ session, step, moved: moved + 1 });
			}
			case "terminal":
				// Last, so it opens at its size and takes the focus.
				if (area !== null && run(NEW_TERMINAL)) setOpening(undefined);
		}
	}, [opening, at, version, narrow, route]);
	return useCallback(
		(session) => {
			links.open({ kind: "workspace", workspace: session }, TERMINAL);
			setOpening({ session, step: "arrive", moved: 0 });
		},
		[links],
	);
}

/** Runs `id` where the screen shown handles it; whether it does. */
function run(id: string): boolean {
	const handled = commandsAt(null).find(({ command }) => command === id);
	if (handled === undefined) return false;
	runCommand(id, () => handled.handler.run(undefined), undefined);
	return true;
}
