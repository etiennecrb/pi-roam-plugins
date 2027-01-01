// The plugin's texts, in English and French.

import { nestedReposPlugin } from "./plugin.ts";

export const messages = nestedReposPlugin.messages({
	en: {
		badRange: "These changes aren't part of the repositories now: refresh.",
		noGit: "Turn on Git in Plugins to see the changes of these repositories.",
	},
	fr: {
		badRange: "Ces modifications ne font plus partie des dépôts : actualisez.",
		noGit: "Activez Git dans Plugins pour voir les modifications de ces dépôts.",
	},
});
