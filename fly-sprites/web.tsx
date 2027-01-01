// The Fly Sprites machine on the page: its make form, which asks for a token in Pi's own sign-in form, and its Settings: the
// access to Fly, the setup scripts of the places it serves, and the Sprites there are.

import { Button, Field, Stack, Text, TextArea } from "@earendil-works/elanor-react";
import { defineFacet, type InputOf, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Access,
	ComputerIcon,
	ErrorLine,
	KeyIcon,
	type MakeProps,
	RowHeading,
	RowList,
	RowNote,
	SheetFrame,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useMakeState,
	useMessages,
	useSheet,
	useWatch,
	useWorkspace,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { SignInForm, SignInResume } from "@earendil-works/pi-roam/v1/web/auth";
import { MachineSettingsExtras } from "@earendil-works/pi-roam/v1/web/environments";
import { useEffect, useState } from "react";
import { FlySprites, type PlaceSetup, type SetupRow, type SetupRun, SPRITES_FLOW, type SpriteRow } from "./contract.ts";
import { messages } from "./messages.ts";

const FLY = "Fly";
const INFO = ["info"] as const;
const CHILDREN = ["info", "children"] as const;
const DAY: Intl.DateTimeFormatOptions = { dateStyle: "long" };
const MOMENT: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };
const CODE = { fontFamily: "monospace" } as const;

/** What a person who may edit the machine has of it. */
type Edit = Access<typeof FlySprites.contract, "edit">;

export default defineFacet((_host, self) => {
	thingPage(self, FlySprites, {
		title: messages.message("kindTitle"),
		icon: ComputerIcon,
		views: [],
		configuration: true,
		make: { component: SpritesMake },
		settings: { component: SpritesSettings },
	});
	self.contribute(Translations, messages.translations);
});

function SpritesMake({ onState, blocked }: MakeProps<InputOf<typeof FlySprites>>) {
	const { t } = useMessages(messages);
	const [done, setDone] = useState<AttemptId>();
	useMakeState(
		onState,
		() =>
			done === undefined ? { kind: "missing", line: t("enterToken") } : { kind: "ready", input: { attempt: done } },
		[done, t],
	);
	return (
		<Stack align="stretch" gap="small" inert={blocked}>
			<Text>{t("about")}</Text>
			<SignInResume value="started-here">
				<SignInForm
					flow={SPRITES_FLOW}
					name={FLY}
					onDone={setDone}
					onUndone={() => setDone(undefined)}
					press="choices"
				/>
			</SignInResume>
		</Stack>
	);
}

function SpritesSettings({ workspace, thing, held, readOnly }: ThingSettingsProps<typeof FlySprites>) {
	const { t, locale } = useMessages(messages);
	const edit = held.can.edit;
	const setup = useWatch(edit?.setup);
	const action = useAction(held);
	const extras = <MachineSettingsExtras machine={thing} readOnly={readOnly} workspace={workspace} />;
	if (edit === undefined || setup === undefined) return extras;
	const { expires, setups, sprites } = setup;
	const access =
		expires === 0
			? t("accessStays")
			: expires < Date.now()
				? t("accessEnded")
				: t("accessEnds", new Intl.DateTimeFormat(locale, DAY).format(expires));
	return (
		<>
			<Stack align="stretch" data-fly-sprites-settings="" gap="small">
				<RowHeading>{t("setups")}</RowHeading>
				<RowList>
					<PlaceRows edit={readOnly ? undefined : edit} place={workspace} setups={setups} />
					<RowNote>{t("setupsHint")}</RowNote>
				</RowList>
				<RowHeading>{t("sprites")}</RowHeading>
				<RowList>
					{sprites.length === 0 ? <RowNote>{t("none")}</RowNote> : null}
					{sprites.map((row) => (
						<SpriteLine key={row.box} row={row} />
					))}
				</RowList>
				<RowHeading>{t("access")}</RowHeading>
				<RowList data={{ "data-fly-sprites-access": "" }}>
					<RowNote>{access}</RowNote>
				</RowList>
				{readOnly ? null : (
					<SignInResume value="started-here">
						<SignInForm
							flow={SPRITES_FLOW}
							Icon={KeyIcon}
							label={t("renew")}
							name={FLY}
							onDone={(attempt) => void action.run((ctx) => edit.renew({ attempt }, ctx))}
							press="row"
						/>
					</SignInResume>
				)}
				<RowNote>{t("deleting")}</RowNote>
				<ErrorLine text={action.error} />
			</Stack>
			{extras}
		</>
	);
}

/** `place` with its setup script, then the places below it, each as it: the sessions in them are no places. */
function PlaceRows({
	place,
	setups,
	edit,
}: {
	readonly place: WorkspaceId;
	readonly setups: readonly SetupRow[];
	readonly edit: Edit | undefined;
}) {
	const { t } = useMessages(messages);
	const words = useRunWords();
	const sheet = useSheet();
	const held = useWorkspace(place, CHILDREN);
	if (held.kind !== "ready") return null;
	const { info, children } = held.held.data;
	const setup = setups.find((row) => row.place === place);
	const below = children.rows.filter((row) => row.kind !== SessionWorkspace.name);
	return (
		<>
			<ValueRow
				data={{ "data-fly-sprites-setup": place }}
				description={setup === undefined ? t("runNone") : words(setup.run)}
				label={info.name}
				{...(setup === undefined && edit === undefined ? {} : { onChoose: () => sheet.open(place) })}
			/>
			{sheet.isOpen(place) ? (
				<SheetFrame onClose={sheet.close} title={t("setupOf", info.name)}>
					<SetupEditor edit={edit} place={place} setup={setup} />
				</SheetFrame>
			) : null}
			{below.map((row) => (
				<PlaceRows edit={edit} key={row.workspace} place={row.workspace} setups={setups} />
			))}
		</>
	);
}

/** Says how a setup script stands. */
function useRunWords(): (run: SetupRun) => string {
	const { t, locale } = useMessages(messages);
	return ({ status, startedAt, seconds }) => {
		const when = new Intl.DateTimeFormat(locale, MOMENT).format(startedAt);
		if (status === "building") return t("runBuilding");
		if (status === "ready") return t("runReady", when, seconds);
		return status === "failed" ? t("runFailed", when) : t("runNone");
	};
}

const EXAMPLE = `mise use -g node@26
git clone https://github.com/you/shop repo
cd repo
npm ci`;

/** A place's script: written here and run at each save, with how it went. */
function SetupEditor({
	place,
	setup,
	edit,
}: {
	readonly place: WorkspaceId;
	readonly setup: SetupRow | undefined;
	readonly edit: Edit | undefined;
}) {
	const { t } = useMessages(messages);
	const words = useRunWords();
	const action = useAction();
	const [now, setNow] = useState<PlaceSetup>();
	const run = setup?.run;
	// Read again at each change of its run, which an agent may make too.
	const version = run === undefined ? "" : `${run.startedAt} ${run.status}`;
	const { overlap } = useAction();
	// biome-ignore lint/correctness/useExhaustiveDependencies: `version` says when there is something new to read.
	useEffect(() => {
		let current = true;
		void overlap(async (ctx) => {
			const read = await edit?.readSetup({ place, wait: false }, ctx);
			if (current) setNow(read);
		});
		return () => {
			current = false;
		};
	}, [edit, overlap, place, version]);
	// Not that of a place above, which this one only uses.
	const saved = now?.from === place ? now.script : "";
	const log = now?.from === place ? now.log : "";
	// What is typed, until it is saved.
	const [draft, setDraft] = useState<string>();
	const script = draft ?? saved;
	const save = async () => {
		const done = await action.run(async (ctx) => void (await edit?.writeSetup({ place, script }, ctx)));
		if (done.kind !== "done") return;
		setNow((was) => was && { ...was, from: place, script, log: "" });
		setDraft(undefined);
	};
	return (
		<Stack align="stretch" gap="small">
			<Field.Root>
				<Field.Label>{t("script")}</Field.Label>
				<TextArea
					data-fly-sprites-script=""
					onChange={(event) => setDraft(event.currentTarget.value)}
					placeholder={EXAMPLE}
					readOnly={edit === undefined}
					rows={12}
					spellCheck={false}
					style={CODE}
					value={script}
				/>
				<Field.Description>{t("scriptHint")}</Field.Description>
			</Field.Root>
			{edit === undefined ? null : (
				<Stack direction="row" gap="small">
					<Button
						data-fly-sprites-save=""
						disabled={action.pending || draft === undefined || draft === saved}
						onClick={() => void save()}
					>
						{t("save")}
					</Button>
					{setup === undefined ? null : (
						<Button
							data-fly-sprites-rebuild=""
							disabled={action.pending || run?.status === "building" || (draft !== undefined && draft !== saved)}
							hierarchy="secondary"
							onClick={() => void action.run(async (ctx) => void (await edit.rebuildSetup({ place }, ctx)))}
						>
							{t("rebuild")}
						</Button>
					)}
				</Stack>
			)}
			<ErrorLine text={action.error} />
			{run === undefined ? null : (
				<Text data-fly-sprites-run={run.status}>
					{words(run)}
					{run.older && run.status !== "ready" ? ` ${t("runOlder")}` : ""}
				</Text>
			)}
			{log === "" ? null : (
				<Field.Root>
					<Field.Label>{t("printed")}</Field.Label>
					<TextArea data-fly-sprites-log="" readOnly rows={10} style={CODE} value={log} />
				</Field.Root>
			)}
		</Stack>
	);
}

/** A sandbox by the name of its session, for a reader who may see it. */
function SpriteLine({ row }: { readonly row: SpriteRow }) {
	const { t } = useMessages(messages);
	// It is named by its session, a workspace.
	const held = useWorkspace(row.box as WorkspaceId, INFO);
	if (held.kind === "loading") return null;
	return (
		<ValueRow
			data={{ "data-fly-sprites-row": row.box }}
			description={row.why === "session" ? undefined : t(row.why)}
			label={held.kind === "ready" ? held.held.data.info.name : t("unknown")}
		/>
	);
}
