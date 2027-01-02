// Where the session's views are in the page's address. Pi documents its shape (`docs/target-api.md`, "The session frame"):
// what the session shows follows a `-` segment, a pane as `~side/<part>`, and the chat has none. A session another app
// shows isn't in the address at all, and its views take no step.

const VIEW = "/-/";

/** The address of `session`'s chat, from the one of the chat or a view over it; none where the address isn't of it. */
export function chatOf(path: string, session: string | undefined): string | undefined {
	const at = path.indexOf(VIEW);
	if (at !== -1) return path.slice(0, at);
	return session !== undefined && path.endsWith(`/${session}`) ? path : undefined;
}

/** The address of a pane over the chat. */
export function paneAt(chat: string, part: string): string {
	return `${chat}${VIEW}~side/${part}`;
}

/** An address right after the overview's own, for a view to take: without it, Pi puts a view in place of another. */
export function beyond(overview: string): string {
	return `${overview}/next`;
}

/** The newest of the steps below at `pane`, or inside it (one terminal of several), as Pi wrote it; else `pane`. */
export function stepAt(below: readonly (string | null)[], pane: string): string {
	for (const url of below) {
		const path = url === null ? "" : new URL(url).pathname;
		if (path === pane || path.startsWith(`${pane}/`)) return path;
	}
	return pane;
}
