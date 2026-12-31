// The sidebar on the page: it takes the coding app's rail's place (`RailView`), and adds its keys and its item in
// Settings.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, DockToRightIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { RailView } from "@earendil-works/pi-roam/v1/web/coding";
import { sidebarCommands } from "./commands.ts";
import { SettingsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { SidebarSettings } from "./settings.tsx";
import { T3Sidebar } from "./sidebar.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Components, [componentOf(RailView, T3Sidebar, { replaces: true })]);
	thingPage(self, SettingsKind, {
		title: messages.message("kindTitle"),
		icon: DockToRightIcon,
		configuration: true,
		views: [],
		settings: { component: SidebarSettings },
	});
	self.contribute(Translations, messages.translations);
	sidebarCommands(self);
});
