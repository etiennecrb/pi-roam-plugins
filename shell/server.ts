// The plugin on the server: the mark that tells a terminal session, and whether a command runs in one.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveMarks } from "@earendil-works/pi-roam/v1/server";
import { serveCommands } from "./commands-running.ts";
import { TerminalMark } from "./contract.ts";

export default defineFacet((host) => {
	serveMarks(host, [TerminalMark]);
	serveCommands(host);
});
