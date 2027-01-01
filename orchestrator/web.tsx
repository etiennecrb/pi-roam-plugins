// The plugin on the page: the children's chip and pane, the thing's Settings, and the tools' steps in the transcript.

import { agentTool, defineFacet, type JsonValue, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, ForumIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { composerPart, SessionParts, sidePart, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChildrenList, FamilyChip } from "./children.tsx";
import { ChildrenKind, SWITCHES } from "./contract.ts";
import { messages } from "./messages.ts";
import { ChildrenPane } from "./pane.ts";
import { orchestratorPlugin } from "./plugin.ts";
import { AtOnceSetting } from "./settings.tsx";

/** A call's argument as the model wrote it: anything. */
const text = (value: JsonValue | undefined) => (typeof value === "string" ? value : undefined);

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "below", part: orchestratorPlugin.id("family"), component: FamilyChip });
	self.contribute(SessionParts, [
		sidePart({
			token: ChildrenPane,
			title: messages.message("children"),
			icon: ForumIcon,
			component: ChildrenList,
		}),
	]);
	switchesPage(self, ChildrenKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: ForumIcon,
		switches: SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("hiddenLine"),
		labels: {
			start: { label: messages.message("toolStart") },
			list: { label: messages.message("toolList") },
		},
		more: AtOnceSetting,
	});
	toolCard(self, agentTool(ChildrenKind.name, "start"), {
		describe: () => ({ kind: "agent", verb: messages.message("cardStarted") }),
		running: () => ({ kind: "agent", verb: messages.message("cardStarting") }),
		description: ({ args }) => (args.kind === "object" ? text(args.value.name) : undefined),
	});
	toolCard(self, agentTool(ChildrenKind.name, "list"), {
		describe: () => ({ kind: "search", verb: messages.message("cardListed") }),
		running: () => ({ kind: "search", verb: messages.message("cardListing") }),
	});
});
