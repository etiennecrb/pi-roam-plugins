// What a phone has of its own: no top bar over the chat, and a drawer with everything of the session in place of the strip
// of its tabs. A desktop has neither.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { TitleBarView } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionStripView } from "@earendil-works/pi-roam/v1/web/coding";
import { SessionParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { PhoneBar } from "./bar.tsx";
import { SessionDrawer } from "./drawer.tsx";
import { messages } from "./messages.ts";
import { overviewPart } from "./overview-step.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(Components, [
		componentOf(TitleBarView, PhoneBar, { replaces: true }),
		componentOf(SessionStripView, SessionDrawer, { replaces: true }),
	]);
	self.contribute(SessionParts, [overviewPart]);
});
