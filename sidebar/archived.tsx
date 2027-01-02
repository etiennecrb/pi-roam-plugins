// The archived sessions and projects, in the sidebar's Settings: from a project its own, from Global every one. Restoring
// brings one back to the list; Delete… is for good.

import { Button } from "@earendil-works/elanor-react";
import type { ArchivedRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project as ProjectKind } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConfirmSheet,
	ErrorLine,
	RowHeading,
	RowNote,
	useAction,
	useArchived,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { messages } from "./messages.ts";
import { ProjectIcon } from "./project-icon.tsx";
import type { Project } from "./rows.ts";
import { inScope } from "./shelves.ts";
import styles from "./sidebar.module.css";

const SCREEN = { screen: "etiennecrb.sidebar.archived" } as const;
const NO_READ = [] as const;

export function Archived({
	root,
	projects,
	within,
}: {
	readonly root: WorkspaceId;
	readonly projects: readonly Project[];
	/** The project whose archived ones show; none: every one. */
	readonly within: WorkspaceId | undefined;
}) {
	const { t } = useMessages(messages);
	const archived = useArchived(root, SCREEN);
	const paging = useAction();
	if (archived.kind === "failed") return <ErrorLine text={archived.error} />;
	if (archived.kind !== "ready") return null;
	const byId = new Map(projects.map((project) => [project.id, project]));
	const scope = within === undefined ? [] : [within];
	const rows = archived.rows.filter((row) => inScope(byId.get(row.parent)?.path ?? [], scope));
	return (
		<section data-t3-archived-list="">
			<RowHeading>{t("archived")}</RowHeading>
			{rows.length === 0 && !archived.moreAfter ? <RowNote>{t("noneArchived")}</RowNote> : null}
			<ul className={styles.archived}>
				{rows.map((row) => (
					<ArchivedItem key={row.workspace} project={byId.get(row.parent)} row={row} />
				))}
			</ul>
			{archived.moreAfter ? (
				<Button hierarchy="tertiary" onClick={() => paging.run(archived.more)} pending={paging.pending}>
					{t("more")}
				</Button>
			) : null}
			<ErrorLine text={paging.error} />
		</section>
	);
}

/** An archived session with its project's icon, or an archived project with its own. */
function ArchivedItem({ row, project }: { readonly row: ArchivedRow; readonly project: Project | undefined }) {
	const { t } = useMessages(messages);
	const place = useWorkspace(row.parent, NO_READ);
	// Restoring and deleting are the place's to allow; without them the row only says what is archived.
	const move = place.kind === "ready" ? place.held.can.move : undefined;
	const action = useAction();
	const [removing, setRemoving] = useState(false);
	const session = row.kind === SessionWorkspace.name;
	return (
		<li className={styles.archivedRow} data-t3-archived={row.workspace}>
			<ProjectIcon project={session ? project : { name: row.name, icon: "" }} />
			<span className={styles.archivedName} title={row.name}>
				{row.name}
			</span>
			<TimeAgo at={row.archivedAt} className={styles.when} />
			{move === undefined ? null : (
				<>
					<Button
						data-t3-act="restore"
						hierarchy="tertiary"
						onClick={() =>
							action.run((ctx) => move.archiveWorkspace({ workspace: row.workspace, archived: false }, ctx))
						}
						pending={action.pending}
					>
						{t("restore")}
					</Button>
					<Button data-t3-act="delete" hierarchy="tertiary" onClick={() => setRemoving(true)} semantic="negative">
						{t("remove")}…
					</Button>
				</>
			)}
			<ErrorLine text={action.error} />
			{removing && move !== undefined ? (
				<ConfirmSheet
					act={t("remove")}
					onClose={() => setRemoving(false)}
					onConfirm={(ctx) => move.removeWorkspace({ workspace: row.workspace }, ctx)}
					text={t(row.kind === ProjectKind.name ? "removeProjectText" : "removeText")}
					title={t("removeTitle", row.name)}
				/>
			) : null}
		</li>
	);
}
