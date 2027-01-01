// The mode, in each composer beside Attach, as vim says it at the bottom left. A terminal says insert mode by its cursor,
// which Pi draws hollow while it isn't typed in. The style shows the text of the mode there is (`focus.module.css`).

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { ModeTexts } from "./mode-texts.ts";
import { kbdPlugin } from "./plugin.ts";

export function modeMark(self: FacetSelf): void {
	composerPart(self, { slot: "controls", part: kbdPlugin.id("mode-mark"), component: ModeMark });
}

const TEXTS = ["texts"] as const;

function ModeMark() {
	const { t } = useMessages(messages);
	const hold = useHeld(ModeTexts, {}, TEXTS);
	// Not the plugin's own texts for a moment, where the Pi has others.
	if (hold.kind === "loading") return null;
	const texts = hold.kind === "ready" ? hold.held.data.texts : {};
	// Seen alone: the field's own focus says it to those who listen.
	return (
		<span aria-hidden="true" data-kbd-mode-mark="">
			<span data-kbd-says="normal">{texts.normal ?? t("normalMark")}</span>
			<span data-kbd-says="insert">{texts.insert ?? t("insertMark")}</span>
		</span>
	);
}
