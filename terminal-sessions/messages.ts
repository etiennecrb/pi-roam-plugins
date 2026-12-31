// The plugin's texts, in English and French.

import { terminalSessionsPlugin } from "./plugin.ts";

export const messages = terminalSessionsPlugin.messages({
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
