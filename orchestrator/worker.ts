// The plugin on a session's worker: the tools of the thing in effect, each while its switch is on.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { HeldThings, switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { ChildrenKind, SWITCHES } from "./contract.ts";
import { orchestratorPlugin } from "./plugin.ts";
import { childrenTools, DESCRIPTION, INSTRUCTIONS } from "./tools.ts";

export default defineFacet((host) => {
	contribute(host, orchestratorPlugin.id("agent"), (part) => {
		switchedTools(part, ChildrenKind, childrenTools(part.registry(HeldThings)));
		switchesTools(part, ChildrenKind, {
			description: DESCRIPTION,
			instructions: INSTRUCTIONS,
			names: SWITCHES,
			seed: "Child sessions",
			scope: "main",
		});
	});
});
