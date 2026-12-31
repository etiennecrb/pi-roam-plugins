// The plugin on the page: the part making terminal sessions, its command, and its button in the coding app's rail.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { command, pageHold } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { NewTerminalSession, RAIL_BUTTON } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { RailButton, TerminalSessionsHold } from "./start.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, TerminalSessionsHold);
	command(self, NewTerminalSession);
	self.contribute(CodingRailSections, [{ slot: "header", part: RAIL_BUTTON, order: 5, component: RailButton }]);
	self.contribute(Translations, messages.translations);
});
