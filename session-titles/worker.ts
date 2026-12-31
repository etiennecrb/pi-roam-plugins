// The plugin on a session's worker: an extension in every conversation, whose hook titles the session at a run's end.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { WorkerBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { sessionTitlesPlugin } from "./plugin.ts";
import { titlingExtension } from "./titling.ts";

export default defineFacet((host) => {
	contribute(host, sessionTitlesPlugin.id("titling"), (self) => {
		const runtime = self.registry(WorkerRuntime);
		const settings = self.registry(SessionSettings);
		const harness = self.registry(SessionHarness);
		// An idle worker stops itself: not while it waits for a title.
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		self.contribute(HarnessPlugins, [
			titlingExtension({
				session: () => runtime.value.session,
				main: () => (settings.value?.known === true ? settings.value.main : undefined),
				harness: () => (harness.value?.closing === false ? harness.value.durable : undefined),
				busy: (now) => busy.set(now ? 1 : 0),
			}),
		]);
	});
});
