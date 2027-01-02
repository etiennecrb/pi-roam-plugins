// The file's format: a Pi's workspaces as nested projects, by name, each with its folder, its git repository and its MCP
// servers, and Global's own servers and switches. Data only: what reads it from a Pi is in `snapshot.ts`, what makes it
// there in `restore.ts`.

/** An MCP server as pi's `mcp.json` writes one: an address, or a program this machine starts. */
export type Server =
	| { readonly url: string; readonly alias?: string }
	| { readonly command: string; readonly args: readonly string[]; readonly cwd?: string; readonly alias?: string };

export type Servers = Readonly<Record<string, Server>>;

/**
 * That a project's sessions start in a sandbox of the Sprites plugin's, or may: the setup script they start with, if it has
 * one of its own.
 */
export type Sandbox = { readonly setup?: string };

/**
 * A project: its folder (`~/` is the home of the Pi's user; none where its sessions start in scratch folders), where it is
 * cloned from, and what is in it.
 */
export type Place = {
	readonly folder?: string;
	readonly repository?: string;
	readonly sandbox?: Sandbox;
	readonly mcpServers?: Servers;
	readonly projects?: Places;
};

export type Places = Readonly<Record<string, Place>>;

/** Global's switches, by the name `settings.ts` gives each thing holding some. */
export type Settings = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

export type Snapshot = {
	readonly settings?: Settings;
	readonly mcpServers?: Servers;
	readonly workspaces?: Places;
};

/** A problem of an entry: where it is, and why it is left out. It never quotes a value. */
export type Problem = { readonly at: string; readonly why: string };

type Raw = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** `names` as a JSON pointer: an entry's address in the file, and the key it is remembered by. */
export function pointer(...names: readonly string[]): string {
	return names.map((name) => `/${name.replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");
}

/** The file's value, each entry checked by itself: a bad one is left out with its reason, the others stay. */
export function readSnapshot(value: unknown): { readonly snapshot: Snapshot; readonly problems: readonly Problem[] } {
	const problems: Problem[] = [];
	const refuse = (at: string, why: string): undefined => {
		problems.push({ at, why });
		return undefined;
	};
	const entries = <T>(raw: unknown, at: string, read: (entry: Raw, at: string) => T | undefined) => {
		if (raw === undefined) return undefined;
		if (!isRecord(raw)) return refuse(at, "must be an object, by name");
		const found: Record<string, T> = {};
		for (const [name, entry] of Object.entries(raw)) {
			const where = at + pointer(name);
			const one = isRecord(entry) ? read(entry, where) : refuse(where, "must be an object");
			if (one !== undefined) found[name] = one;
		}
		return found;
	};
	const server = (raw: Raw, at: string): Server | undefined => {
		const { url, command, args = [], cwd, alias } = raw;
		const named = isText(alias) ? { alias } : {};
		if (isText(url) && command === undefined) {
			if (!/^https?:\/\/\S+$/.test(url)) return refuse(at, "its url must be a web address");
			return { url, ...named };
		}
		if (!isText(command) || url !== undefined) return refuse(at, "must have a url or a command");
		if (!Array.isArray(args) || !args.every((arg) => typeof arg === "string"))
			return refuse(at, "its args must be texts");
		return { command, args, ...(isText(cwd) ? { cwd } : {}), ...named };
	};
	const place = (raw: Raw, at: string): Place | undefined => {
		const { folder, repository, sandbox } = raw;
		if (folder !== undefined && (!isText(folder) || !/^(~\/|\/)/.test(folder)))
			return refuse(at, "its folder must start with ~/ or /");
		if (repository !== undefined && !isText(repository)) return refuse(at, "its repository must be an address");
		if (repository !== undefined && folder === undefined) return refuse(at, "its repository needs a folder");
		if (sandbox !== undefined && !(isRecord(sandbox) && (sandbox.setup === undefined || isText(sandbox.setup))))
			return refuse(at, "its sandbox must be an object, its setup a script");
		const mcpServers = entries(raw.mcpServers, `${at}/mcpServers`, server);
		const projects = entries(raw.projects, `${at}/projects`, place);
		return {
			...(folder === undefined ? {} : { folder }),
			...(repository === undefined ? {} : { repository }),
			...(sandbox === undefined
				? {}
				: { sandbox: sandbox.setup === undefined ? {} : { setup: sandbox.setup as string } }),
			...(mcpServers === undefined ? {} : { mcpServers }),
			...(projects === undefined ? {} : { projects }),
		};
	};
	const root = isRecord(value) ? value : {};
	const settings = entries(root.settings, "/settings", (entry) => entry);
	const mcpServers = entries(root.mcpServers, "/mcpServers", server);
	const workspaces = entries(root.workspaces, "/workspaces", place);
	return {
		snapshot: {
			...(settings === undefined ? {} : { settings }),
			...(mcpServers === undefined ? {} : { mcpServers }),
			...(workspaces === undefined ? {} : { workspaces }),
		},
		problems,
	};
}

/** `value` as one text, whatever order its names came in, so that only a real change is a change. */
export function fileText(value: unknown): string {
	const sorted = (each: unknown): unknown => {
		if (Array.isArray(each)) return each.map(sorted);
		if (!isRecord(each)) return each;
		return Object.fromEntries(
			Object.entries(each)
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([name, inner]) => [name, sorted(inner)]),
		);
	};
	return `${JSON.stringify(sorted(value), null, "\t")}\n`;
}

/** The key the sandbox of the project `project` names is remembered by, apart: it may be made long after its project. */
export const sandboxKey = (project: string) => `${project}/sandbox`;

/** The keys an entry is remembered by, of everything `snapshot` holds: once made, an entry is never made again. */
export function keysOf(snapshot: Snapshot): string[] {
	const keys: string[] = Object.keys(snapshot.settings ?? {}).map((name) => `/settings${pointer(name)}`);
	const servers = (of: Servers | undefined, at: string) => {
		for (const name of Object.keys(of ?? {})) keys.push(`${at}/mcpServers${pointer(name)}`);
	};
	const places = (of: Places | undefined, at: string) => {
		for (const [name, place] of Object.entries(of ?? {})) {
			const key = at + pointer(name);
			keys.push(key);
			if (place.sandbox !== undefined) keys.push(sandboxKey(key));
			servers(place.mcpServers, key);
			places(place.projects, `${key}/projects`);
		}
	};
	servers(snapshot.mcpServers, "");
	places(snapshot.workspaces, "/workspaces");
	return keys;
}

/** What tokens look like, by the services that make them; and a secret's name given a value that isn't a variable. */
const SECRETS = [
	/\b(gh[a-z]_|github_pat_|glpat-|sk-|xox[a-z]-|AKIA|fm2_|FlyV1)/,
	/-----BEGIN/,
	/\beyJ[\w-]+\.[\w-]+\./,
	/(token|secret|passw(or)?d|api[-_]?key|authorization)["']?\s*[=:]\s*["']?(?!["']?\$)[^\s"']/i,
	/\bbearer\s+(?!\$)\S/i,
];

/** Whether an address carries a sign-in or a query, where tokens hide. An ssh account (`git@`) is none. */
function addressLeaks(address: string): boolean {
	if (!URL.canParse(address)) return false;
	const { protocol, username, password, search } = new URL(address);
	return password !== "" || search !== "" || (protocol.startsWith("http") && username !== "");
}

/** Where `snapshot` seems to hold a secret, if anywhere: such a file must never leave the machine. */
export function secretIn(value: unknown, at = ""): string | undefined {
	if (typeof value === "string")
		return SECRETS.some((secret) => secret.test(value)) || addressLeaks(value) ? at : undefined;
	if (Array.isArray(value)) {
		// An option and its value are two arguments: "--token", "abc".
		const flag = value.findIndex(
			(arg, index) =>
				/^--?[\w-]*(token|secret|password|api-?key)$/i.test(String(arg)) &&
				value[index + 1] !== undefined &&
				!String(value[index + 1]).startsWith("$"),
		);
		if (flag >= 0) return `${at}/${flag}`;
	}
	if (typeof value !== "object" || value === null) return undefined;
	for (const [name, inner] of Object.entries(value)) {
		const found = secretIn(inner, at + pointer(name));
		if (found !== undefined) return found;
	}
	return undefined;
}
