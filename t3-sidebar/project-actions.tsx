// What a project's right click does in the project menu: the menu, and the sheets it opens (rename, the icon, delete…), which the
// sidebar draws once that menu has closed.

import { Button } from "@earendil-works/elanor-react";
import { NAME_MAX } from "@earendil-works/pi-roam/v1";
import { Project as ProjectKind } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { RailModel, RailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type FormEvent, useMemo, useState } from "react";
import { ImagePlusIcon } from "./icons.tsx";
import { findIcons, useLucide } from "./lucide.ts";
import { messages } from "./messages.ts";
import { PressGroup, PressItem } from "./press-menu.tsx";
import { GLYPHS } from "./project-glyphs.ts";
import { LookIcon, useProjectIcon } from "./project-icon.tsx";
import { COLORS, emojiIn, IMAGES, iconOf, type Look, lookOf } from "./project-look.ts";
import { ProjectUploads, UPLOADS_MAX } from "./project-uploads.ts";
import { ARCHIVE, type Dialog, PiItems, RowDialog, useRowMenu } from "./row-menu.tsx";
import type { Project } from "./rows.ts";
import { shrinkImage } from "./shrink-image.ts";
import styles from "./sidebar.module.css";

/** What a project's menu asked for. */
export type ProjectAsk = { readonly project: Project; readonly what: "icon" | Dialog["kind"] };

/** `project` as the rail's row, what Pi's menu is made for. */
function useProjectRow(project: Project): RailRow {
	return useMemo(
		() => ({
			kind: "workspace",
			workspace: project.id,
			workspaceKind: project.kind,
			name: project.name,
			path: project.path,
			presence: { kind: "present", touchedAt: 0 as never, attention: "none", summary: null, marks: {} },
			access: undefined,
		}),
		[project],
	);
}

/** The items of `project`'s menu, drawn while it is open. */
export function ProjectItems({
	project,
	model,
	onAsk,
	onClose,
	onGone,
}: {
	readonly project: Project;
	readonly model: RailModel;
	readonly onAsk: (ask: ProjectAsk) => void;
	readonly onClose: () => void;
	readonly onGone: (project: Project) => void;
}) {
	const { t } = useMessages(messages);
	const menu = useRowMenu(useProjectRow(project), model, true);
	const Icon = useProjectIcon(project);
	return (
		<>
			{/* Icons are listed for projects alone, no other place. */}
			{project.kind === ProjectKind.name ? (
				<PressGroup first>
					<PressItem Icon={Icon} id="icon" onPick={() => onAsk({ project, what: "icon" })}>
						{`${t("changeIcon")}…`}
					</PressItem>
				</PressGroup>
			) : null}
			<PiItems
				first={project.kind !== ProjectKind.name}
				menu={menu}
				onClose={onClose}
				onDialog={(dialog) => onAsk({ project, what: dialog.kind })}
				onRan={(id) => {
					if (id === ARCHIVE) onGone(project);
				}}
			/>
		</>
	);
}

/** The sheet of what a project's menu asked for. It holds the project's calls itself, as the menu is gone. */
export function ProjectSheet({
	ask,
	project,
	model,
	setIcon,
	onClose,
	onGone,
}: {
	readonly ask: ProjectAsk;
	/** The project as it is now. */
	readonly project: Project;
	readonly model: RailModel;
	readonly setIcon: (project: Project, icon: string) => void;
	readonly onClose: () => void;
	readonly onGone: (project: Project) => void;
}) {
	const { t } = useMessages(messages);
	const menu = useRowMenu(useProjectRow(project), model, true);
	if (ask.what === "icon")
		return (
			<SheetFrame onClose={onClose} title={`${t("changeIcon")} · ${project.name}`}>
				<IconPicker onPick={(icon) => setIcon(project, icon)} project={project} />
			</SheetFrame>
		);
	if (menu.kind === "failed") return <ErrorLine text={menu.error} />;
	if (menu.kind !== "ready") return null;
	const item = [...menu.items, ...menu.end].find((each) => each.kind === "dialog" && each.dialog.kind === ask.what);
	const dialog = item?.kind === "dialog" ? item.dialog : undefined;
	if (dialog?.kind === "rename") return <RenameSheet name={project.name} onClose={onClose} rename={dialog.rename} />;
	return (
		<RowDialog
			dialog={dialog}
			onClose={onClose}
			onRemoved={() => onGone(project)}
			removeText={t("removeProjectText")}
		/>
	);
}

function RenameSheet({
	name,
	rename,
	onClose,
}: {
	readonly name: string;
	readonly rename: Extract<Dialog, { readonly kind: "rename" }>["rename"];
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction();
	const [draft, setDraft] = useState(name);
	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const next = draft.trim();
		if (next === "") return;
		if (next === name) return onClose();
		const result = await action.run((ctx) => rename(next, ctx));
		if (result.kind === "done") onClose();
	};
	return (
		<SheetFrame onClose={onClose} title={t("renameProject")}>
			<form className={styles.sheet} data-t3-rename="" onSubmit={submit}>
				<input
					aria-label={t("rename")}
					// biome-ignore lint/a11y/noAutofocus: the sheet was opened to type this name.
					autoFocus
					className={styles.field}
					maxLength={NAME_MAX}
					onChange={(event) => setDraft(event.currentTarget.value)}
					onFocus={(event) => event.currentTarget.select()}
					value={draft}
				/>
				<ErrorLine text={action.error} />
				<Button disabled={draft.trim() === ""} pending={action.pending} type="submit">
					{t("rename")}
				</Button>
			</form>
		</SheetFrame>
	);
}

/** How many icons a search shows at once. */
const FOUND_MAX = 90;

/** Every icon a project can have; a pick applies at once, everywhere it shows. */
export function IconPicker({
	project,
	onPick,
}: {
	readonly project: Project;
	readonly onPick: (icon: string) => void;
}) {
	const { t } = useMessages(messages);
	const look = lookOf(project.icon, project.name);
	const [color, setColor] = useState("color" in look ? look.color : "blue");
	const pick = (next: Look) => onPick(iconOf(next));
	const [uploads, setUploads] = usePreference(ProjectUploads);
	const uploading = useAction();
	const [refused, setRefused] = useState<string>();
	const upload = async (file: File) => {
		setRefused(undefined);
		if (uploads.length >= UPLOADS_MAX) return setRefused(t("tooManyImages", UPLOADS_MAX));
		const data = await shrinkImage(file);
		if (data === undefined) return setRefused(t("notAnImage", file.name));
		const known = uploads.find((each) => each.data === data);
		const id = known?.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
		// Kept first: an icon never names an image that isn't there.
		const kept = await uploading.run((ctx) =>
			known === undefined ? setUploads([...uploads, { id, data }], ctx) : Promise.resolve(),
		);
		if (kept.kind === "done") pick({ kind: "upload", id });
	};
	const removeUpload = async (id: string) => {
		pick({ kind: "monogram", color });
		await uploading.run((ctx) =>
			setUploads(
				uploads.filter((each) => each.id !== id),
				ctx,
			),
		);
	};
	const [query, setQuery] = useState("");
	const searching = query.trim() !== "";
	const lucide = useLucide(searching);
	const found = useMemo(() => (lucide.kind === "ready" ? findIcons(lucide.icons, query) : []), [lucide, query]);
	const looks: Look[] = searching
		? found.slice(0, FOUND_MAX).map((glyph): Look => ({ kind: "glyph", glyph, color }))
		: [
				{ kind: "monogram", color },
				...uploads.map(({ id }): Look => ({ kind: "upload", id })),
				...[...IMAGES.keys()].map((image): Look => ({ kind: "image", image })),
				// The icon it has, found by a search before, stays in sight.
				...(look.kind === "glyph" && !GLYPHS.has(look.glyph) ? [look] : []),
				...[...GLYPHS.keys()].map((glyph): Look => ({ kind: "glyph", glyph, color })),
			];
	const current = iconOf(look);
	return (
		<div className={styles.sheet} data-t3-icons="">
			<fieldset className={styles.swatches}>
				<legend>{t("color")}</legend>
				{[...COLORS].map(([name, value]) => (
					<button
						aria-label={name}
						aria-pressed={name === color}
						className={styles.swatch}
						data-t3-color={name}
						key={name}
						onClick={() => {
							setColor(name);
							if ("color" in look) pick({ ...look, color: name });
						}}
						style={{ color: value }}
						title={name}
						type="button"
					/>
				))}
			</fieldset>
			<fieldset className={styles.glyphs}>
				<legend>{t("icon")}</legend>
				<input
					aria-label={t("searchIcons")}
					className={`${styles.field} ${styles.iconSearch}`}
					data-t3-icon-search=""
					onChange={(event) => setQuery(event.currentTarget.value)}
					placeholder={t("searchIcons")}
					type="search"
					value={query}
				/>
				{looks.map((each) => {
					const icon = iconOf(each);
					const label =
						each.kind === "glyph"
							? each.glyph
							: each.kind === "image"
								? each.image
								: t(each.kind === "upload" ? "yourImage" : "initials");
					return (
						<button
							aria-label={label}
							aria-pressed={icon === current}
							className={styles.glyph}
							data-t3-icon={icon}
							key={icon}
							onClick={() => pick(each)}
							title={label}
							type="button"
						>
							<LookIcon look={each} name={project.name} />
						</button>
					);
				})}
				{searching ? (
					<output className={styles.found}>
						{lucide.kind === "failed"
							? t("iconsFailed")
							: lucide.kind !== "ready"
								? t("loading")
								: found.length === 0
									? t("noIcons")
									: found.length > FOUND_MAX
										? t("moreIcons", found.length - FOUND_MAX)
										: null}
					</output>
				) : null}
			</fieldset>
			<div className={styles.uploads}>
				<label className={styles.upload} data-busy={uploading.pending ? "" : undefined}>
					<ImagePlusIcon />
					{t("addImage")}
					<input
						accept="image/*"
						data-t3-upload=""
						disabled={uploading.pending}
						onChange={(event) => {
							const file = event.currentTarget.files?.[0];
							// The same file can be chosen again after a refusal.
							event.currentTarget.value = "";
							if (file !== undefined) void upload(file);
						}}
						type="file"
					/>
				</label>
				{look.kind === "upload" ? (
					<button
						className={styles.upload}
						data-t3-delete-image=""
						disabled={uploading.pending}
						onClick={() => removeUpload(look.id)}
						type="button"
					>
						{t("deleteImage")}
					</button>
				) : null}
			</div>
			<ErrorLine text={refused ?? uploading.error} />
			<label className={styles.emojiField}>
				{t("emoji")}
				<input
					className={styles.field}
					data-t3-emoji=""
					onChange={(event) => {
						const emoji = emojiIn(event.currentTarget.value);
						if (emoji !== undefined) pick({ kind: "emoji", emoji });
					}}
					placeholder={look.kind === "emoji" ? look.emoji : "🚀"}
				/>
			</label>
		</div>
	);
}
