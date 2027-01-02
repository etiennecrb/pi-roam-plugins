// The sidebar's workspaces: a place right below its root that holds projects (Work, Personal). Nothing marks one as
// such, so moving a project into another is all it takes. "Area" in the code, as Pi calls every place a workspace.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";

type Placed = {
	readonly id: WorkspaceId;
	/** From Pi down to it, itself included. */
	readonly path: readonly WorkspaceId[];
};

/** The place right below `root` that `path` leads through. */
function topOf(path: readonly WorkspaceId[], root: WorkspaceId): WorkspaceId | undefined {
	const at = path.indexOf(root);
	return at === -1 ? undefined : path[at + 1];
}

/** Those of `projects` right below `root` that hold others of them. */
export function areasOf<P extends Placed>(projects: readonly P[], root: WorkspaceId): readonly P[] {
	const holding = new Set(
		projects.map(({ id, path }) => {
			const top = topOf(path, root);
			return top === id ? undefined : top;
		}),
	);
	return projects.filter((project) => holding.has(project.id));
}

/** The one of `areas` that `path` is in. */
export function areaAt<P extends Placed>(
	path: readonly WorkspaceId[],
	areas: readonly P[],
	root: WorkspaceId,
): P | undefined {
	const top = topOf(path, root);
	return areas.find((area) => area.id === top);
}
