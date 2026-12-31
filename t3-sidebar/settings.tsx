// The sidebar's screen in Settings. From a project: that project's icon and what is archived in it. From Global: every
// project, each opening its icons, and everything archived.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project as ProjectKind } from "@earendil-works/pi-roam/v1/coding";
import {
	ActionRow,
	ErrorLine,
	RowHeading,
	RowList,
	RowNote,
	SheetFrame,
	type ThingSettingsProps,
	useLocate,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Archived } from "./archived.tsx";
import { ArchiveAfterField } from "./auto-archive.tsx";
import type { SettingsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { IconPicker } from "./project-actions.tsx";
import { ProjectIcon } from "./project-icon.tsx";
import { useProjects, useSessionActs } from "./rows.ts";

/** Pi calls a copy opened below Global read only; an icon is the person's own mark, so it changes here all the same. */
export function SidebarSettings({ workspace }: ThingSettingsProps<typeof SettingsKind>) {
	const located = useLocate({ kind: "workspace", workspace });
	const pi = located.kind === "ready" ? located.path[0]?.workspace : undefined;
	return pi === undefined ? null : <ProjectIcons pi={pi} workspace={workspace} />;
}

function ProjectIcons({ pi, workspace }: { readonly pi: WorkspaceId; readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const { projects: places, settled } = useProjects(pi);
	const { acts, ready, error } = useSessionActs();
	const [open, setOpen] = useState<WorkspaceId>();
	if (!settled || !ready) return null;
	const projects = places.filter((project) => project.kind === ProjectKind.name);
	const here = projects.find((project) => project.id === workspace);
	const opened = projects.find((project) => project.id === open);
	return (
		<div data-t3-settings="">
			<RowHeading>{t(here === undefined ? "projectIcons" : "projectIcon")}</RowHeading>
			{here === undefined ? (
				<RowList>
					{projects.map((project) => (
						<ActionRow
							data={{ "data-t3-settings-project": project.id }}
							Icon={() => <ProjectIcon project={project} />}
							key={project.id}
							label={project.name}
							onChoose={() => setOpen(project.id)}
							plain
						/>
					))}
				</RowList>
			) : (
				<IconPicker key={here.id} onPick={(icon) => acts.setIcon(here, icon)} project={here} />
			)}
			<RowNote>{t("iconNote")}</RowNote>
			<ErrorLine text={error} />
			{workspace === pi ? <ArchiveAfterField /> : null}
			<Archived projects={places} root={pi} within={workspace === pi ? undefined : workspace} />
			{opened === undefined ? null : (
				<SheetFrame onClose={() => setOpen(undefined)} title={`${t("changeIcon")} · ${opened.name}`}>
					<IconPicker onPick={(icon) => acts.setIcon(opened, icon)} project={opened} />
				</SheetFrame>
			)}
		</div>
	);
}
