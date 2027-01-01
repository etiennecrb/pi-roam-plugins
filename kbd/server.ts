// The plugin's config file on the server, read live: a change reaches every page as it is saved.

import { allow, constant, contribute, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { ConfigFiles, configFile, type LayerRead } from "@earendil-works/pi-roam/v1/server";
import { KeyboardFile, REPORTER } from "./file.ts";
import { messages } from "./messages.ts";
import { ModeTexts, type Texts } from "./mode-texts.ts";

const MODES = ["normal", "insert"] as const;

export default defineFacet((host, facet) => {
	facet.contribute(ConfigFiles, [KeyboardFile]);
	contribute(host, REPORTER, (self) => {
		const file = configFile(self, KeyboardFile);
		const now = self.follow(file.attach);
		const report = () => {
			const { generation, layers } = now.value;
			const texts = layers.pi.kind === "read" ? textsOf(layers.pi) : {};
			file.report({
				generation,
				reporter: REPORTER,
				entries: MODES.filter((mode) => texts[mode] !== undefined).map((mode) => ({
					at: `/modeText/${mode}`,
					layer: "pi",
					status: "applied",
					text: "in use",
				})),
			});
		};
		self.on(now, report);
		// What the file says can be read once this is live, and `on` tells only of a change after that.
		self.onLive(report);
	});
	host.serve(
		ModeTexts,
		(_params, _principal, _admitted, self) => {
			const state = self.follow(configFile(self, KeyboardFile).attach);
			return { texts: self.derive([state], ([now]) => textsOf(now.layers.pi)) };
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person"
						? allow({ person: principal.person })
						: deny("forbidden", messages.message("personOnly")),
				),
		},
	);
});

/** The file's texts; its last good ones while it can't be read, none without a file. */
function textsOf(layer: LayerRead<{ modeText?: Texts }>): Texts {
	if (layer.kind === "absent") return {};
	return (layer.kind === "read" ? layer.value : layer.held?.value)?.modeText ?? {};
}
