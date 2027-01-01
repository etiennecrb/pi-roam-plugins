// The Exa key on the page: its make form and its Settings part, both Pi's own sign-in form, so the key is typed in a
// masked field and stays on the server.

import { Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, type InputOf, Translations } from "@earendil-works/pi-roam/v1";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import {
	ErrorLine,
	KeyIcon,
	type MakeProps,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { SignInForm, SignInResume } from "@earendil-works/pi-roam/v1/web/auth";
import { useState } from "react";
import { EXA_FLOW, ExaKeyKind } from "./contract.ts";
import { messages } from "./messages.ts";

const NAME = "Exa";
const SETTINGS_READ = ["server"] as const;

export default defineFacet((_host, self) => {
	thingPage(self, ExaKeyKind, {
		title: messages.message("kindTitle"),
		icon: KeyIcon,
		views: [],
		configuration: true,
		make: { component: ExaKeyMake },
		settings: { component: ExaKeySettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});

function ExaKeyMake({ onState, blocked }: MakeProps<InputOf<typeof ExaKeyKind>>) {
	const { t } = useMessages(messages);
	const [done, setDone] = useState<AttemptId>();
	useMakeState(
		onState,
		() =>
			done === undefined ? { kind: "missing", line: t("enterKey") } : { kind: "ready", input: { attempt: done } },
		[done, t],
	);
	return (
		<div inert={blocked}>
			<SignInResume value="started-here">
				<SignInForm
					flow={EXA_FLOW}
					name={NAME}
					onDone={setDone}
					onUndone={() => setDone(undefined)}
					press="choices"
				/>
			</SignInResume>
		</div>
	);
}

function ExaKeySettings({ held, readOnly }: ThingSettingsProps<typeof ExaKeyKind, typeof SETTINGS_READ>) {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;
	return (
		<Stack align="stretch" gap="small">
			<Text>{t("kept")}</Text>
			{edit === undefined ? null : (
				<SignInResume value="started-here">
					<SignInForm
						flow={EXA_FLOW}
						Icon={KeyIcon}
						label={t("replace")}
						name={NAME}
						onDone={(attempt) => void action.run((ctx) => edit.replaceKey({ attempt }, ctx))}
						press="row"
					/>
				</SignInResume>
			)}
			<ErrorLine text={action.error} />
		</Stack>
	);
}
