// The keyboard improvements on the page, each in a file of its own.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { ComposerFocus } from "./composer-focus.tsx";
import { MenuKeys, menuCommands } from "./menu-keys.tsx";
import { messages } from "./messages.ts";
import { PaneKeys } from "./pane-keys.tsx";
import { Prefix, prefixCommands } from "./prefix.tsx";
import { Scroll, scrollCommands } from "./scroll.tsx";
import { SidebarFocus, sidebarFocusCommands } from "./sidebar-focus.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, ComposerFocus);
	sidebarFocusCommands(self);
	pageHold(self, SidebarFocus);
	prefixCommands(self);
	// Before the others: after the prefix, their keys are its.
	pageHold(self, Prefix);
	pageHold(self, PaneKeys);
	menuCommands(self);
	pageHold(self, MenuKeys);
	scrollCommands(self);
	pageHold(self, Scroll);
});
