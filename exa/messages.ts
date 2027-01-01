// The plugin's texts, in English and French.

import { exaPlugin } from "./plugin.ts";

export const messages = exaPlugin.messages({
	en: {
		kindTitle: "Exa key",
		tickRead: "Read",
		tickEdit: "Edit",
		method: "API key",
		enterKey: "Enter the key first.",
		replace: "Replace the key",
		kept: "The key is in Pi's vault. Deleting this deletes the key and its MCP server.",
		source: "an Exa key",
		noKey: "Its Exa key is gone.",
	},
	fr: {
		kindTitle: "Clé Exa",
		tickRead: "Lire",
		tickEdit: "Modifier",
		method: "Clé d'API",
		enterKey: "Saisissez d'abord la clé.",
		replace: "Remplacer la clé",
		kept: "La clé est dans le coffre de Pi. Supprimer ceci supprime la clé et son serveur MCP.",
		source: "une clé Exa",
		noKey: "Sa clé Exa n'existe plus.",
	},
});
