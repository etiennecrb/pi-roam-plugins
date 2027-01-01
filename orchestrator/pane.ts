// The plugin's names on the page.

import { plugin } from "@earendil-works/pi-roam/v1/web";

/** A session's child sessions, a view beside its conversation. */
export const ChildrenPane = plugin("etienne.orchestrator").sidePart<undefined>("pane");
