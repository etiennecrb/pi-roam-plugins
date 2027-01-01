// The keyboard improvements on the page, each in a file of its own.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { AddViewKey, addViewCommands } from "./add-view.tsx";
import { Items, itemCommands } from "./items.tsx";
import { MenuKeys, menuCommands } from "./menu-keys.tsx";
import { messages } from "./messages.ts";
import { Mode, modeCommands } from "./mode.tsx";
import { modeMark } from "./mode-mark.tsx";
import { MoveTab, moveTabCommands } from "./move-tab.tsx";
import { Recent, recentCommands } from "./recent.tsx";
import { Review, reviewCommands } from "./review.tsx";
import { Scroll, scrollCommands } from "./scroll.tsx";
import { SidebarFocus, sidebarFocusCommands } from "./sidebar-focus.tsx";
import { Terminal, terminalCommands } from "./terminal.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	sidebarFocusCommands(self);
	// Before the mode: a session it opens leaves the focus in the sidebar.
	pageHold(self, SidebarFocus);
	modeCommands(self);
	pageHold(self, Mode);
	modeMark(self);
	moveTabCommands(self);
	pageHold(self, MoveTab);
	terminalCommands(self);
	pageHold(self, Terminal);
	addViewCommands(self);
	pageHold(self, AddViewKey);
	itemCommands(self);
	pageHold(self, Items);
	reviewCommands(self);
	pageHold(self, Review);
	recentCommands(self);
	pageHold(self, Recent);
	menuCommands(self);
	pageHold(self, MenuKeys);
	scrollCommands(self);
	pageHold(self, Scroll);
});
