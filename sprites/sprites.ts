// Fly's Sprites, the few calls this plugin makes: https://docs.fly.io/sprites/api. Every error says what Fly said, never
// the token. The start of pi-env in a Sprite follows Fly's own pi-roam-sprites (MIT).

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { piEnvDaemons, type Transport, type TransportEvents, WebSocket } from "@earendil-works/pi-roam/v1/server";
import { GITHUB } from "./github.ts";

/** Fly's address; `SPRITES_API_URL`, as Fly's own tools read it, names another. */
const api = () => process.env.SPRITES_API_URL ?? "https://api.sprites.dev";
const VERSION = { "Sprites-Api-Version": "2026-12-01" };

/** All of this plugin's Sprites start so, and its token reaches no other. */
export const PREFIX = "pi-sandbox-";

/** What the token may do with them. Not among them: reading or changing anything else of the organization. */
const ACTIONS = ["read", "create", "exec", "destroy", "checkpoint", "fork"];

const CALL_MS = 30_000;
/** Making one, or its copy: Fly answers once it runs. */
const MAKE_MS = 180_000;
const START_MS = 60_000;
/** Before a refusal Fly calls temporary is believed. */
const RETRIES_MS = [1000, 3000];

export class SpritesError extends Error {
	readonly code: string;
	readonly status: number;
	constructor(status: number, code: string, message: string) {
		super(message);
		this.status = status;
		this.code = code;
	}
}

/** What Fly says of a failure: `{ error: { code, message } }`, or the two at its top. */
function refusal(status: number, text: string): SpritesError {
	let said: { code?: unknown; message?: unknown; error?: unknown } = {};
	try {
		const body = JSON.parse(text) as typeof said;
		said = typeof body.error === "object" && body.error !== null ? (body.error as typeof said) : body;
	} catch {
		// A proxy's page, say.
	}
	const code = typeof said.code === "string" ? said.code : "";
	const message = typeof said.message === "string" ? said.message : typeof said.error === "string" ? said.error : code;
	return new SpritesError(status, code, `Fly refused (${status})${message === "" ? "" : `: ${message}`}`);
}

async function call(method: string, path: string, token: string, body?: object, ms = CALL_MS): Promise<string> {
	let answer: Response;
	try {
		answer = await fetch(`${api()}/v1${path}`, {
			method,
			headers: { ...VERSION, authorization: `Bearer ${token}`, "content-type": "application/json" },
			redirect: "error",
			signal: AbortSignal.timeout(ms),
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
	} catch (error) {
		throw new SpritesError(0, "unreachable", `Fly didn't answer: ${error instanceof Error ? error.message : error}`);
	}
	const text = await answer.text();
	if (!answer.ok) throw refusal(answer.status, text);
	// A stream of steps may end in a failure after a good status.
	if (answer.headers.get("content-type")?.includes("ndjson"))
		for (const line of text.split("\n")) if (/"error"/.test(line) && hasError(line)) throw refusal(200, line);
	return text;
}

function hasError(line: string): boolean {
	const step = JSON.parse(line) as { type?: unknown; error?: unknown };
	return step.type === "error" || (step.error !== undefined && step.error !== null);
}

/** A copy of `token` that reaches this plugin's Sprites alone, and when it ends (`0`: never). The first is not kept. */
export async function narrowed(token: string): Promise<{ readonly token: string; readonly expires: number }> {
	const made = await call("POST", "/tokens/attenuate", token, { name_prefix: PREFIX, sprites: { "*": ACTIONS } });
	const own = (JSON.parse(made) as { token?: unknown }).token;
	if (typeof own !== "string") throw new SpritesError(200, "", "Fly answered no token");
	const { expires_at } = JSON.parse(await call("GET", "/tokens/self", own)) as { expires_at?: string | null };
	return { token: own, expires: typeof expires_at === "string" ? Date.parse(expires_at) : 0 };
}

/** Where a new Sprite's disk comes from. */
export type From = { readonly name: string; readonly checkpoint: string };

/**
 * Makes Sprite `name`, a copy of `from` if given. One of that name may be there, made by a call Pi didn't hear the end
 * of: it is the one asked for if it is a copy of the same.
 */
export async function makeSprite(name: string, from: From | undefined, token: string): Promise<void> {
	try {
		if (from === undefined) await call("POST", "/sprites", token, { name }, MAKE_MS);
		else {
			const copy = { id: from.checkpoint, new_sprite_name: name };
			await call("POST", `/sprites/${from.name}/fork`, token, copy, MAKE_MS);
		}
	} catch (error) {
		const taken = error instanceof SpritesError && error.status === 409 && error.code !== "name_being_deleted";
		if (!taken || !(await isCopyOf(name, from, token))) throw error;
	}
}

async function isCopyOf(name: string, from: From | undefined, token: string): Promise<boolean> {
	const { fork_origin: origin } = JSON.parse(await call("GET", `/sprites/${name}`, token)) as {
		fork_origin?: { readonly checkpoint_id?: string; readonly source_compute_ref?: string } | null;
	};
	if (from === undefined) return origin === undefined || origin === null;
	return origin?.checkpoint_id === from.checkpoint && origin.source_compute_ref?.split("/").at(-1) === from.name;
}

/** Where Sprite `name` is on the internet: for the organization's admins, signed in at Fly, unless someone opened it there. */
export async function addressOf(name: string, token: string): Promise<string> {
	const { url } = JSON.parse(await call("GET", `/sprites/${name}`, token)) as { url?: unknown };
	if (typeof url !== "string" || !url.startsWith("https://"))
		throw new SpritesError(200, "", "Fly answered no address");
	return url;
}

/** Keeps Sprite `name`'s disk as it is now, as `id`. */
export async function checkpoint(name: string, id: string, comment: string, token: string): Promise<void> {
	await call("POST", `/sprites/${name}/checkpoint`, token, { id, comment }, MAKE_MS);
}

export async function removeSprite(name: string, token: string): Promise<void> {
	try {
		await call("DELETE", `/sprites/${name}`, token);
	} catch (error) {
		if (!(error instanceof SpritesError && error.status === 404)) throw error;
	}
}

/**
 * Run at each connection, as the Sprite's own user. Its session's folder first: new, or the copied one's under its own
 * name, the old one leading to it for what wrote its path down; one connection at a time, as Pi's server and the
 * session's worker may both be the first. Then pi-env and `GITHUB`, which Pi brings: `N` asks for them, once per version.
 * `GITHUB` runs, before the first command and later beside them. `R` says that what follows is pi-env's own.
 */
const START = `
scratch=$1 own=$2 from=$3 hash=$4 size=$5 github=$6 token=$7
mkdir -p "$scratch" "$HOME/.cache/pi-roam"
exec 9> "$HOME/.cache/pi-roam/lock"
flock 9
cd "$scratch"
if ! test -d "$own"; then
	if test "$from" != - && test -d "$from"; then
		mv -T "$(readlink -f "$from")" "$own"
		for old in *; do if test -L "$old"; then ln -sfnT "$own" "$old"; fi; done
		ln -sfnT "$own" "$from"
	else
		mkdir "$own"
	fi
fi
cd "$HOME"
bin="$HOME/.cache/pi-roam/pi-env-$hash"
if ! test -x "$bin"; then
	test "$(uname -sm)" = "Linux x86_64"
	chmod 700 "$HOME/.cache/pi-roam"
	new=$(mktemp "$bin.XXXXXXXX")
	trap 'rm -f "$new"' EXIT
	printf N
	head -c "$size" > "$new"
	test "$(sha256sum < "$new" | cut -d " " -f 1)" = "$hash"
	tail -c "$github" "$new" > "$bin.py"
	truncate -s "-$github" "$new"
	chmod 700 "$new"
	mv -T "$new" "$bin"
	trap - EXIT
fi
if test -z "$SHELL" && test -x /bin/bash; then export SHELL=/bin/bash; fi
if command -v sprite-env > /dev/null && test -x /usr/bin/python3; then
	if test -e "$HOME/.cache/pi-roam/github.gitconfig"; then
		/usr/bin/python3 "$bin.py" < /dev/null > /dev/null 2>&1 9>&- &
	else
		/usr/bin/python3 "$bin.py" < /dev/null > /dev/null 2>&1 9>&- || :
	fi
fi
exec 9>&-
printf R
exec "$bin" serve --token "$token"`;

/** The first byte of a frame: which stream it is of. */
const STDIN = 0;
const STDOUT = 1;
const STDERR = 2;
const EXIT = 3;
const STDIN_END = 4;
/** Fly takes frames of any size; a large upload goes in several. */
const FRAME = 256 * 1024;

const GITHUB_BYTES = Buffer.from(GITHUB);

let pulled: Promise<{ readonly bytes: Uint8Array; readonly hash: string }> | undefined;

/** What Pi brings to a Sprite: its own pi-env, and `GITHUB` after it. */
function piEnv() {
	pulled ??= (async () => {
		const path = piEnvDaemons().for({ platform: "linux", arch: "x64" });
		if (path === undefined) throw new Error("This Pi brings no pi-env for Linux");
		const bytes = Buffer.concat([await readFile(path), GITHUB_BYTES]);
		return { bytes, hash: createHash("sha256").update(bytes).digest("hex") };
	})();
	return pulled;
}

/** A session's folder in its Sprite: its name, below `scratch`, and the copied one's whose files it starts with. */
export type Folder = { readonly scratch: string; readonly own: string; readonly from: string };

/** A daemon's byte stream which its reader may hold back. */
export type Stream = Transport & { pause(): void; resume(): void };

/** Wakes Sprite `name` and starts pi-env there, serving `nonce`. It stays awake until the stream ends. */
export async function openSprite(
	{ name, folder, token }: { readonly name: string; readonly folder: Folder; readonly token: string },
	nonce: string,
	events: TransportEvents,
	signal: AbortSignal,
): Promise<Stream> {
	for (const wait of [...RETRIES_MS, undefined])
		try {
			return await start({ name, folder, token }, nonce, events, signal);
		} catch (error) {
			// Nothing ran yet: asking again does nothing twice.
			const passing = error instanceof SpritesError && [429, 502, 503].includes(error.status);
			if (!passing || wait === undefined || signal.aborted) throw error;
			await new Promise((next) => setTimeout(next, wait));
		}
	throw new Error("unreachable");
}

async function start(
	{ name, folder, token }: Parameters<typeof openSprite>[0],
	nonce: string,
	events: TransportEvents,
	signal: AbortSignal,
): Promise<Stream> {
	const { bytes, hash } = await piEnv();
	signal.throwIfAborted();
	const url = new URL(`${api().replace(/^http/, "ws")}/v1/sprites/${name}/exec?stdin=true`);
	const { scratch, own, from } = folder;
	// Fly refuses an empty argument: `-` is none copied.
	for (const part of [
		"sh",
		"-ec",
		START,
		"pi-env",
		scratch,
		own,
		from || "-",
		hash,
		String(bytes.length),
		String(GITHUB_BYTES.length),
		nonce,
	])
		url.searchParams.append("cmd", part);
	const socket = new WebSocket(url, {
		headers: { ...VERSION, authorization: `Bearer ${token}` },
		followRedirects: false,
		handshakeTimeout: START_MS,
		perMessageDeflate: false,
	});
	const ready = Promise.withResolvers<void>();
	const gone = Promise.withResolvers<void>();
	let phase: "starting" | "running" | "closing" = "starting";
	let served = false;
	let complaint = "";
	const send = (stream: number, data: Uint8Array) => {
		for (let at = 0; at < data.length; at += FRAME)
			socket.send(Buffer.concat([Buffer.from([stream]), data.subarray(at, at + FRAME)]));
	};
	const close = (): Promise<void> => {
		if (phase === "running" && socket.readyState === WebSocket.OPEN) {
			// The daemon ends by itself at the end of its input, and its session with it.
			socket.resume();
			socket.send(Buffer.from([STDIN_END]));
			setTimeout(() => socket.terminate(), 2000).unref();
		} else if (phase !== "closing") socket.terminate();
		phase = "closing";
		return gone.promise;
	};
	const late = setTimeout(() => {
		ready.reject(new SpritesError(0, "slow", `The sandbox didn't start within ${START_MS / 1000} s`));
		void close();
	}, START_MS);
	const aborted = () => void close();
	signal.addEventListener("abort", aborted, { once: true });
	socket.on("unexpected-response", (_request: unknown, answer: IncomingMessage) => {
		let text = "";
		answer.on("data", (chunk: Buffer) => {
			text += chunk;
		});
		answer.on("end", () => {
			ready.reject(refusal(answer.statusCode ?? 0, text));
			socket.terminate();
		});
	});
	socket.on("error", (error: Error) =>
		ready.reject(new SpritesError(0, "unreachable", `Fly didn't answer: ${error.message}`)),
	);
	socket.on("close", (_code: number, reason: Buffer) => {
		clearTimeout(late);
		signal.removeEventListener("abort", aborted);
		phase = "closing";
		const why = complaint.trim() || String(reason);
		ready.reject(
			new SpritesError(0, "ended", `The sandbox ended before it was ready${why === "" ? "" : `: ${why}`}`),
		);
		gone.resolve();
		// One that never served is its caller's to ask for again.
		if (served) events.end("The sandbox's connection ended");
	});
	socket.on("message", (frame: Buffer, binary: boolean) => {
		if (!binary || frame.length === 0) return;
		const data = frame.subarray(1);
		if (frame[0] === EXIT) return socket.close();
		if (frame[0] === STDERR) {
			complaint = (complaint + data).slice(-2000);
			return events.log(String(data));
		}
		if (frame[0] !== STDOUT || data.length === 0) return;
		if (phase === "running") return events.data(data);
		if (phase !== "starting") return;
		// One byte of the script's own before pi-env speaks; the two may come together.
		let rest: Uint8Array = data;
		if (rest[0] === 78) {
			send(STDIN, bytes);
			rest = rest.subarray(1);
			if (rest.length === 0) return;
		}
		if (rest[0] !== 82) return void close();
		phase = "running";
		served = true;
		clearTimeout(late);
		ready.resolve();
		if (rest.length > 1) events.data(rest.subarray(1));
	});
	await ready.promise;
	return {
		write: (data) => {
			if (socket.readyState === WebSocket.OPEN) send(STDIN, data);
		},
		close,
		pause: () => socket.pause(),
		resume: () => socket.resume(),
	};
}
