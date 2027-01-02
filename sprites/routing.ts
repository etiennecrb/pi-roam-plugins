// Many boxes as one machine, for Pi's server: Files, Changes, the prompt's lists and the terminals ask a machine for a
// path, never for a session, so the path says which box. Session `a` works in `<scratch>/a` and its attachments are in
// `<uploads>/a`; both are in box `a`. The folders above them are in no box: they are answered from here, so that looking
// at the machine wakes nothing. Anything else on the disk isn't there for the server: only a session's own agents and
// shells see all of their box.

import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import type { Context } from "@earendil-works/pi-roam/v1";
import { type ExecutionEnv, FileError, type Result } from "@earendil-works/pi-roam/v1/server";
import { type KeptTerminals, scratchRootOf } from "@earendil-works/pi-roam/v1/server/environments";
import type { BoxName, Layout } from "./boxes.ts";

type FileInfo = Extract<Awaited<ReturnType<ExecutionEnv["fileInfo"]>>, { ok: true }>["value"];
type DirReader = Extract<Awaited<ReturnType<ExecutionEnv["openDirReader"]>>, { ok: true }>["value"];
type Watcher = Extract<Awaited<ReturnType<ExecutionEnv["watch"]>>, { ok: true }>["value"];

const BOX = /^[A-Za-z0-9_-]{1,64}$/;

/** The box `path`, a full one, is in; none for the folders above the sessions' and the rest of the disk. */
export function boxOf(layout: Layout, path: string): BoxName | undefined {
	const full = posix.resolve("/", path);
	for (const root of [scratchRootOf(layout), layout.uploads]) {
		if (!full.startsWith(`${root}/`)) continue;
		const box = full.slice(root.length + 1).split("/")[0]!;
		if (BOX.test(box)) return box;
	}
	return undefined;
}

export type Routes = {
	/** The machine's file namespace (`FileSystem.id`). */
	readonly id: string;
	readonly layout: Layout;
	readonly names: () => readonly BoxName[];
	readonly make: (box: BoxName, context: Context) => Promise<void>;
	/** The environment of a box there is; asking for it wakes nothing. */
	readonly env: (box: BoxName) => ExecutionEnv;
};

/** What takes a path first and answers a file's `Result`, sent on to the path's box as it is. */
const BY_PATH = [
	"readTextFile",
	"openTextLineReader",
	"readTextLines",
	"readBinaryFile",
	"openBinaryReader",
	"writeFile",
	"appendFile",
	"truncateFile",
	"flushFile",
	"flushDir",
	"listFiles",
	"openFileSearch",
	"remove",
] as const satisfies readonly (keyof ExecutionEnv)[];

const fine = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });
const not = (code: FileError["code"], why: string, path?: string) => ({
	ok: false as const,
	error: new FileError(code, why, path),
});
const missing = (path: string) => not("not_found", `Not in a session's folder: ${path}`, path);

/** The machine's environment, over its boxes'. */
export function routingEnv({ id, layout, names, make, env }: Routes): ExecutionEnv {
	const scratch = scratchRootOf(layout);
	const above = new Set<string>();
	for (const from of [layout.home, layout.uploads, scratch])
		for (let folder: string = from; ; folder = posix.dirname(folder)) {
			above.add(folder);
			if (folder === "/") break;
		}
	const full = (path: string) => {
		if (path.startsWith("file://")) return posix.resolve(fileURLToPath(path));
		if (path === "~" || path.startsWith("~/")) return posix.join(layout.home, path.slice(1));
		return posix.resolve(routed.cwd, path);
	};
	/** The box `path` is in, when there is one of that name. */
	const at = (path: string): ExecutionEnv | undefined => {
		const box = boxOf(layout, path);
		return box !== undefined && names().includes(box) ? env(box) : undefined;
	};
	/** Whether it is a session's own folder: there, and no link. A new session needn't wait for its box to hear so. */
	const own = (path: string) => posix.dirname(path) === scratch && at(path) !== undefined;
	const folder = (path: string): FileInfo => ({
		name: posix.basename(path),
		path,
		kind: "directory",
		size: 0,
		mtimeMs: 0,
	});
	/** What is in one of the folders above the sessions': the next of them, and the sessions' own. */
	const inside = (path: string): FileInfo[] => {
		const entries = [...above].filter((child) => child !== path && posix.dirname(child) === path);
		if (path === scratch) entries.push(...names().map((box) => posix.join(path, box)));
		return entries.sort().map(folder);
	};
	const byPath = Object.fromEntries(
		BY_PATH.map((method) => [
			method,
			async (path: string, ...rest: unknown[]) => {
				const target = full(path);
				const box = at(target);
				if (box === undefined)
					return above.has(target) ? not("is_directory", `A folder: ${target}`, target) : missing(target);
				const call = box[method] as ((path: string, ...rest: unknown[]) => unknown) | undefined;
				return call === undefined ? not("not_supported", method, target) : call.call(box, target, ...rest);
			},
		]),
	) as Pick<Required<ExecutionEnv>, (typeof BY_PATH)[number]>;

	const routed: ExecutionEnv = {
		...byPath,
		id,
		cwd: "/",
		absolutePath: async (path) => fine(full(path)),
		joinPath: async (parts) => fine(posix.join(...parts)),
		async createDir(path, options, context) {
			const target = full(path);
			if (above.has(target)) return fine(undefined);
			const box = boxOf(layout, target);
			if (box === undefined) return missing(target);
			// A new session's folder (`machineScratch`): its box comes with it, and has the folder from the start.
			if (target === posix.join(scratch, box)) {
				if (!names().includes(box)) await make(box, context);
				return fine(undefined);
			}
			return names().includes(box) ? env(box).createDir(target, options, context) : missing(target);
		},
		async canonicalPath(path, context) {
			const target = full(path);
			if (above.has(target)) return fine(target);
			return own(target) ? fine(target) : (at(target)?.canonicalPath(target, context) ?? missing(target));
		},
		async fileInfo(path, context) {
			const target = full(path);
			if (above.has(target) || own(target)) return fine(folder(target));
			return at(target)?.fileInfo(target, context) ?? missing(target);
		},
		async exists(path, context) {
			const target = full(path);
			return above.has(target) ? fine(true) : (at(target)?.exists(target, context) ?? fine(false));
		},
		async listDir(path, context) {
			const target = full(path);
			if (above.has(target)) return fine(inside(target));
			return at(target)?.listDir(target, context) ?? missing(target);
		},
		async openDirReader(path, context): Promise<Result<DirReader, FileError>> {
			const target = full(path);
			if (!above.has(target)) return at(target)?.openDirReader(target, context) ?? missing(target);
			const left = inside(target);
			return fine({
				next: async (most: number) => fine({ entries: left.splice(0, most), done: left.length === 0 }),
				close: async () => {},
			});
		},
		async renameFile(source, destination, context) {
			const [from, to] = [full(source), full(destination)];
			if (boxOf(layout, from) !== boxOf(layout, to)) return not("invalid", "Two sessions don't share a disk", to);
			return at(from)?.renameFile(from, to, context) ?? missing(from);
		},
		// Which box would it be in?
		createTempDir: async () => not("not_supported", "No temporary folder outside a session"),
		createTempFile: async () => not("not_supported", "No temporary file outside a session"),
		async watch(targets, onChange, context): Promise<Result<Watcher, FileError>> {
			// The folders above change only with the sessions, which nobody watches through the machine.
			const boxes = Map.groupBy(
				targets.map((target) => ({ ...target, path: full(target.path) })),
				({ path }) => at(path),
			);
			const started: Watcher[] = [];
			const stop = async () => void (await Promise.all(started.map((watcher) => watcher.stop(context))));
			for (const [box, own] of boxes) {
				if (box === undefined) continue;
				const watcher = await box.watch(own, onChange, context);
				if (!watcher.ok) {
					await stop();
					return watcher;
				}
				started.push(watcher.value);
			}
			return fine({
				mode: started.some((watcher) => watcher.mode === "polling") ? "polling" : "native",
				stop,
			});
		},
		async exec(command, options, context) {
			const box = at(full(options?.cwd ?? routed.cwd));
			if (box !== undefined)
				return box.exec(command, { ...options, cwd: full(options?.cwd ?? routed.cwd) }, context);
			// pi-env's own answer to a folder that isn't there; its class isn't in Pi's API.
			const error = Object.assign(new Error("Commands run in a session's folder"), { code: "spawn_error" as const });
			return { ok: false, error: error as never };
		},
		cleanup: async () => {},
	};
	return routed;
}

/** Between a box's name and a terminal's id in it: in neither. */
const IN = ".";

/**
 * The machine's kept terminals, over its boxes'. Pi keeps a terminal's id and asks for it again after a restart, without
 * saying where it was: its box is in the id.
 */
export function routingTerminals(
	layout: Layout,
	boxes: {
		readonly terminals: (box: BoxName) => KeptTerminals;
		readonly names: () => readonly BoxName[];
		readonly awake: (box: BoxName) => boolean;
	},
): KeptTerminals {
	const gone = (what: string) => Object.assign(new Error(`No sandbox for ${what}`), { code: "ENOENT" });
	const split = (id: string) => {
		const [box = "", kept = ""] = id.split(IN);
		if (!boxes.names().includes(box)) throw gone(`terminal ${id}`);
		return { box, kept };
	};
	/** What a sleeping box said last: nothing in it changes until it wakes. */
	const said = new Map<string, Awaited<ReturnType<KeptTerminals["list"]>>>();
	return {
		open: async (options) => {
			const box = boxOf(layout, options.cwd);
			if (box === undefined || !boxes.names().includes(box)) throw gone(options.cwd);
			const terminal = await boxes.terminals(box).open(options);
			return terminal.kept === undefined
				? terminal
				: Object.assign(terminal, { kept: `${box}${IN}${terminal.kept}` });
		},
		attach: async (options) => {
			const { box, kept } = split(options.id);
			const terminal = await boxes.terminals(box).attach({ ...options, id: kept });
			return Object.assign(terminal, { kept: options.id });
		},
		list: async (scope) => {
			const lists = boxes.names().map(async (box) => {
				const key = JSON.stringify([box, scope]);
				if (boxes.awake(box)) {
					const listed = await boxes.terminals(box).list(scope);
					said.set(
						key,
						listed.map((terminal) => ({ ...terminal, id: `${box}${IN}${terminal.id}` })),
					);
				}
				return said.get(key) ?? [];
			});
			return (await Promise.all(lists)).flat();
		},
		close: async (scope, id) => {
			const { box, kept } = split(id);
			await boxes.terminals(box).close(scope, kept);
		},
	};
}
