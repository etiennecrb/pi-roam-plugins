// The keyboard improvements on the page, each in a file of its own.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { ComposerFocus } from "./composer-focus.tsx";
import { CtrlLetters } from "./ctrl-letters.tsx";
import { messages } from "./messages.ts";
import { Scroll, scrollCommands } from "./scroll.tsx";
import { SidebarFocus, sidebarFocusCommands } from "./sidebar-focus.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, ComposerFocus);
	sidebarFocusCommands(self);
	pageHold(self, SidebarFocus);
	pageHold(self, CtrlLetters);
	scrollCommands(self);
	pageHold(self, Scroll);
});
