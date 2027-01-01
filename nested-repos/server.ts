// The plugin on the server: its backend, which reads each repository through Pi's git one.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { VcsBackends } from "@earendil-works/pi-roam/v1/server/vcs";
import { nestedBackend } from "./backend.ts";
import { nestedReposPlugin } from "./plugin.ts";

export default defineFacet((host) => {
	contribute(host, nestedReposPlugin.id("backend"), (self) => {
		const backends = self.registry(VcsBackends);
		// By its name, which isn't in Pi's API: renamed, these folders are in no repository again, as without the plugin.
		self.contribute(VcsBackends, [nestedBackend(() => backends.value.get("git")?.value)]);
	});
});
