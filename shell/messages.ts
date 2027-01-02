// The plugin's texts, in English and French.

import { shellPlugin } from "./plugin.ts";

export const messages = shellPlugin.messages({
	en: {
		newTerminal: "New terminal session",
		terminal: "Terminal",
		agentInstructions: "Terminal assistant",
		notHere: "You can't make a session here",
	},
	fr: {
		newTerminal: "Nouvelle session terminal",
		terminal: "Terminal",
		agentInstructions: "Assistant du terminal",
		notHere: "Vous ne pouvez pas créer de session ici",
	},
});
