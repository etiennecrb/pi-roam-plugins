// A project's icon, drawn from its look (`project-look.ts`).

import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ComponentType, createElement, useMemo } from "react";
import { ScratchIcon } from "./icons.tsx";
import { useGlyph } from "./lucide.ts";
import { COLORS, colorOf, IMAGES, type Look, lookOf, monogramOf } from "./project-look.ts";
import { ProjectUploads } from "./project-uploads.ts";
import styles from "./sidebar.module.css";

type Named = { readonly name: string; readonly icon: string };

/** The icon of `project`; `undefined`: a session in no project. */
export function ProjectIcon({ project }: { readonly project: Named | undefined }) {
	if (project === undefined)
		return (
			<span aria-hidden="true" className={styles.projectIcon} style={{ color: COLORS.get("gray") }}>
				<ScratchIcon />
			</span>
		);
	return <LookIcon look={lookOf(project.icon, project.name)} name={project.name} />;
}

/** `project`'s icon as a component, for what draws an icon itself. */
export function useProjectIcon(project: Named | undefined): ComponentType {
	return useMemo(() => () => <ProjectIcon project={project} />, [project]);
}

/** A Lucide icon: empty while the full set loads, the project's initials where Lucide has none of that name. */
function GlyphIcon({ glyph, color, name }: { readonly glyph: string; readonly color: string; readonly name: string }) {
	const drawn = useGlyph(glyph);
	if (drawn === null) return <LookIcon look={{ kind: "monogram", color }} name={name} />;
	return (
		<span aria-hidden="true" className={styles.projectIcon} style={{ color: COLORS.get(color) }}>
			<svg
				aria-hidden="true"
				fill="none"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				viewBox="0 0 24 24"
			>
				{(drawn ?? []).map(([tag, attributes], index) =>
					createElement(tag, { ...attributes, key: `${glyph}-${index}` }),
				)}
			</svg>
		</span>
	);
}

/** The person's own image; its project's initials where it was deleted since. */
function UploadIcon({ id, name }: { readonly id: string; readonly name: string }) {
	const [uploads] = usePreference(ProjectUploads);
	const data = uploads.find((upload) => upload.id === id)?.data;
	if (data === undefined) return <LookIcon look={{ kind: "monogram", color: colorOf(name) }} name={name} />;
	return <img alt="" className={styles.projectIcon} src={data} />;
}

export function LookIcon({ look, name }: { readonly look: Look; readonly name: string }) {
	switch (look.kind) {
		case "image":
			return <img alt="" className={styles.projectIcon} src={IMAGES.get(look.image)} />;
		case "upload":
			return <UploadIcon id={look.id} name={name} />;
		case "emoji":
			return (
				<span aria-hidden="true" className={`${styles.projectIcon} ${styles.emoji}`}>
					{look.emoji}
				</span>
			);
		case "glyph":
			return <GlyphIcon color={look.color} glyph={look.glyph} name={name} />;
		case "monogram": {
			const text = monogramOf(name);
			return (
				<span
					aria-hidden="true"
					className={`${styles.projectIcon} ${styles.monogram}`}
					style={{ color: COLORS.get(look.color) }}
				>
					<svg aria-hidden="true" viewBox="0 0 16 16">
						<text
							fill="currentColor"
							fontSize="8.25"
							fontWeight="700"
							lengthAdjust="spacingAndGlyphs"
							textAnchor="middle"
							textLength={text.length === 1 ? 6 : 12}
							x="8"
							y="10.8"
						>
							{text}
						</text>
					</svg>
				</span>
			);
		}
	}
}
