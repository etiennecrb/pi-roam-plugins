// The plugin's texts, in English and French.

import { cloudflareAccessPlugin } from "./plugin.ts";

export const messages = cloudflareAccessPlugin.messages({
	en: { provider: "Cloudflare Access" },
	fr: { provider: "Cloudflare Access" },
});
