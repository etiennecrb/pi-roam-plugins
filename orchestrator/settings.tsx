// How many children of one session work at once, after the switches in the thing's Settings.

import {
	ErrorLine,
	RowList,
	RowNote,
	type ThingSettingsProps,
	useAction,
	useMessages,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { LimitRow } from "@earendil-works/pi-roam/v1/web/harness";
import type { ChildrenKind } from "./contract.ts";
import { messages } from "./messages.ts";

const PRESETS = [1, 3, 5, 10, 15, 20];

export function AtOnceSetting(props: ThingSettingsProps) {
	// `switchesPage` types its part for any kind: this one is only ever given the plugin's own.
	const { held, readOnly } = props as unknown as ThingSettingsProps<typeof ChildrenKind>;
	const { t } = useMessages(messages);
	const atOnce = useWatch(held.can.read?.atOnce);
	const edit = readOnly ? undefined : held.can.edit;
	const action = useAction(held);
	if (atOnce === undefined) return null;
	return (
		<>
			<RowList>
				<LimitRow
					data={{ "data-orchestrator-at-once": String(atOnce) }}
					format={(count) => t("sessions", count)}
					label={t("atOnce")}
					pending={action.pending}
					presets={PRESETS}
					value={atOnce}
					{...(edit && {
						onPick: (next: number) => void action.run((ctx) => edit.setAtOnce({ atOnce: next }, ctx)),
					})}
				/>
			</RowList>
			<ErrorLine text={action.error} />
			<RowNote>{t("atOnceLine")}</RowNote>
		</>
	);
}
