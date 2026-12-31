// The keyboard improvements on the page, each in a file of its own.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { ComposerFocus } from "./composer-focus.tsx";
import { CtrlLetters } from "./ctrl-letters.tsx";
import { MenuKeys } from "./menu-keys.tsx";
import { messages } from "./messages.ts";
import { Prefix } from "./prefix.tsx";
import { Scroll, scrollCommands } from "./scroll.tsx";
import { SidebarFocus, sidebarFocusCommands } from "./sidebar-focus.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, ComposerFocus);
	sidebarFocusCommands(self);
	pageHold(self, SidebarFocus);
	// Before the letters: after the prefix, they are its keys.
	pageHold(self, Prefix);
	pageHold(self, CtrlLetters);
	pageHold(self, MenuKeys);
	scrollCommands(self);
	pageHold(self, Scroll);
});
