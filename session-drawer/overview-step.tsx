// The overview as a view of the session's area, which gives it an address and so a step of the phone's history: what is
// opened from it goes one step further, and Back returns to it, then to the chat. The drawer draws it; here is only the
// view it stands on.

import type { RouteShape } from "@earendil-works/pi-roam/v1/web";
import { MoreHorizIcon, plugin, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { type SessionTab, useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect } from "react";
import { messages } from "./messages.ts";

export const OverviewStep = plugin("etienne.sessiondrawer").sidePart<readonly string[]>("overview");

/** Its own component, as its identity tells the overview's tab from others. */
export function DrawerIcon() {
	return <MoreHorizIcon />;
}

export const isOverview = (view: SessionTab): boolean => view.kind === "part" && view.icon === DrawerIcon;

/** Whatever follows is taken: `beyondOverview` adds to it. */
const route: RouteShape<readonly string[]> = {
	parse: (segments) => ({ value: segments, inner: [] }),
	format: (segments) => segments,
};

export const overviewPart = sidePart({
	token: OverviewStep,
	title: messages.message("session"),
	icon: DrawerIcon,
	component: Nothing,
	route,
	opens: "open",
});

/** A window widened on the overview: a desktop has no drawer, so its tab closes. */
function Nothing() {
	const narrow = useNarrowViewport();
	const tabs = useSessionTabs();
	useEffect(() => {
		const own = tabs?.views.find(isOverview);
		if (!narrow && own !== undefined) tabs?.close([own.pane]);
	}, [narrow, tabs]);
	return null;
}
