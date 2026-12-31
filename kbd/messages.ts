// The plugin's texts, in English and French.

import { kbdPlugin } from "./plugin.ts";

export const messages = kbdPlugin.messages({
	en: {
		focusSidebar: "Focus the sidebar",
		leaveSidebar: "Leave the sidebar",
		nextRow: "Next session, from the sidebar",
		previousRow: "Previous session, from the sidebar",
	},
	fr: {
		focusSidebar: "Aller à la barre latérale",
		leaveSidebar: "Quitter la barre latérale",
		nextRow: "Session suivante, depuis la barre latérale",
		previousRow: "Session précédente, depuis la barre latérale",
	},
});
