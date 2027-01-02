// A Fly of the tests' own: the calls of its Sprites API that the plugin makes, as
// https://api.sprites.dev/openapi.json?version=2026-12-01 has them, over stand-ins on this computer. It checks what the
// real one would: the version, the token, what the token may do and where.

import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StandIn } from "./stand-in.ts";

// Pi's own copy, which its API gives as the class alone.
const require = createRequire(import.meta.resolve("@earendil-works/pi-roam/v1/server"));
const { WebSocketServer } = require("ws") as { WebSocketServer: new (options: object) => Upgrades };
type Upgrades = { handleUpgrade(...args: unknown[]): void };
type Socket = {
	send(data: Uint8Array | string): void;
	close(code?: number, reason?: string): void;
	on(event: "message", listener: (data: Buffer) => void): void;
	on(event: "close", listener: () => void): void;
};

/** What a person has from Fly's dashboard. */
export const ROOT = "fm2_root-token-of-the-tests";

type Origin = { readonly checkpoint_id: string; readonly source_compute_ref: string } | null;
type Grant = { readonly prefix: string; readonly actions: readonly string[] | undefined };
class Refused extends Error {
	readonly status: number;
	readonly code: string;
	constructor(status: number, code: string, message: string) {
		super(message);
		this.status = status;
		this.code = code;
	}
}

export class Fly {
	readonly sprites = new Map<string, StandIn>();
	/** Every call it took, as `METHOD path`, and every token it saw in one. */
	readonly calls: string[] = [];
	readonly tokens = new Map<string, Grant>([[ROOT, { prefix: "", actions: undefined }]]);
	expires: string | null = null;
	/** How many calls in a row answer that it is busy. */
	busy = 0;
	/** Programs every Sprite has before this computer's, by name. */
	programs: Readonly<Record<string, string>> = {};
	/** What a make or a fork waits for: a test holds it back. */
	gate: Promise<void> = Promise.resolve();
	/** Where each came from, also one still being made. */
	readonly #origins = new Map<string, Origin>();
	readonly #root: string;
	readonly #server: Server;

	private constructor(root: string, server: Server) {
		this.#root = root;
		this.#server = server;
	}

	static async start(): Promise<Fly> {
		const server = createServer();
		const fly = new Fly(await realpath(await mkdtemp(join(tmpdir(), "fly-"))), server);
		server.on("request", (request, response) => {
			const chunks: Buffer[] = [];
			request.on("data", (chunk: Buffer) => chunks.push(chunk));
			request.on("end", () => {
				fly.#answer(request, Buffer.concat(chunks).toString()).then(
					({ status, body, stream }) => {
						response.writeHead(status, { "content-type": stream ? "application/x-ndjson" : "application/json" });
						response.end(body);
					},
					(error: unknown) => {
						const { status, code, message } =
							error instanceof Refused ? error : new Refused(500, "bug", String(error));
						response.writeHead(status, { "content-type": "application/json" });
						response.end(JSON.stringify({ error: { code, message, details: {}, request_id: null } }));
					},
				);
			});
		});
		const upgrades = new WebSocketServer({ noServer: true });
		server.on("upgrade", (request, socket, head) => {
			try {
				const { sprite, url } = fly.#admit(request, "exec");
				if (url.searchParams.getAll("cmd").includes("")) throw new Refused(400, "", "Invalid argv.");
				upgrades.handleUpgrade(request, socket, head, (opened: Socket) => fly.#exec(sprite, url, opened));
			} catch (error) {
				const { status, code, message } = error instanceof Refused ? error : new Refused(500, "bug", String(error));
				const body = JSON.stringify({ error: { code, message } });
				socket.end(
					`HTTP/1.1 ${status} No\r\ncontent-type: application/json\r\ncontent-length: ${Buffer.byteLength(body)}\r\nconnection: close\r\n\r\n${body}`,
				);
			}
		});
		await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
		return fly;
	}

	get url(): string {
		return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
	}

	async close(): Promise<void> {
		for (const sprite of this.sprites.values()) await sprite.remove();
		this.#server.closeAllConnections();
		this.#server.close();
		await rm(this.#root, { recursive: true, force: true });
	}

	/** The Sprite a request names, if its token may do `action` there. */
	#admit(request: IncomingMessage, action: string): { sprite: StandIn; name: string; url: URL } {
		const { grant, url } = this.#known(request);
		const name = url.pathname.split("/")[3] ?? "";
		this.#may(grant, action, name);
		const sprite = this.sprites.get(name);
		if (sprite === undefined && this.#origins.has(name)) throw new Refused(503, "starting", `${name} is being made`);
		if (sprite === undefined) throw new Refused(404, "not_found", `sprite not found: ${name}`);
		return { sprite, name, url };
	}

	#known(request: IncomingMessage): { grant: Grant; url: URL; token: string } {
		const url = new URL(request.url ?? "/", this.url);
		this.calls.push(`${request.method} ${url.pathname}`);
		if (request.headers["sprites-api-version"] !== "2026-12-01") throw new Refused(409, "version", "no version");
		const token = (request.headers.authorization ?? "").replace(/^Bearer /, "");
		const grant = this.tokens.get(token);
		if (grant === undefined) throw new Refused(401, "unauthorized", "authentication failed");
		if (this.busy > 0) {
			this.busy--;
			throw new Refused(503, "storage_busy", "try again");
		}
		return { grant, url, token };
	}

	#may(grant: Grant, action: string, name: string): void {
		if (grant.actions !== undefined && !grant.actions.includes(action))
			throw new Refused(
				403,
				"forbidden",
				`token does not allow this request: sprite_action_not_allowed (:${action})`,
			);
		if (!name.startsWith(grant.prefix))
			throw new Refused(403, "forbidden", "token does not allow this request: sprite_name_prefix");
	}

	async #answer(request: IncomingMessage, text: string): Promise<{ status: number; body: string; stream?: true }> {
		const { grant, url } = this.#known(request);
		const body = (text === "" ? {} : JSON.parse(text)) as Record<string, unknown>;
		const json = (status: number, value: unknown) => ({ status, body: JSON.stringify(value) });
		const steps = (...lines: object[]) => ({
			status: 200,
			body: lines.map((line) => `${JSON.stringify(line)}\n`).join(""),
			stream: true as const,
		});
		const create = async (name: string, from?: { readonly disk: string; readonly origin: Origin }) => {
			this.#may(grant, "create", name);
			if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(name) || name.includes("--"))
				throw new Refused(400, "invalid", "bad name");
			// From the moment it is asked for. The real one has a code of its own for a copy.
			if (this.#origins.has(name))
				throw new Refused(409, from === undefined ? "already_exists" : "idempotency_conflict", `${name} exists`);
			this.#origins.set(name, from?.origin ?? null);
			await this.gate;
			this.sprites.set(name, await StandIn.make(this.#root, name, from?.disk));
		};
		const name = url.pathname.split("/")[3] ?? "";
		const call = `${request.method} ${name === "" ? url.pathname : url.pathname.replace(`/${name}`, "/{}")}`;
		switch (call) {
			case "POST /v1/tokens/{}": {
				const { name_prefix: prefix = "", sprites } = body as {
					name_prefix?: string;
					sprites?: Record<string, string[]>;
				};
				if (!prefix.startsWith(grant.prefix))
					throw new Refused(400, "invalid", "the child token would allow more than its parent");
				const token = `fm2_narrow-${this.tokens.size}`;
				this.tokens.set(token, { prefix, actions: sprites?.["*"] });
				return json(200, { token });
			}
			case "GET /v1/tokens/{}":
				return json(200, { id: "t", format: "macaroon", max_child_ttl: 0, expires_at: this.expires, caveats: [] });
			case "POST /v1/sprites":
				await create(String(body.name));
				return json(201, { id: `id-${body.name}`, name: body.name, status: "running" });
			case "GET /v1/sprites/{}":
				this.#may(grant, "read", name);
				if (!this.#origins.has(name)) throw new Refused(404, "not_found", `sprite not found: ${name}`);
				return json(200, { name, url: `https://${name}-abc12.sprites.app`, fork_origin: this.#origins.get(name) });
			case "DELETE /v1/sprites/{}": {
				const { sprite } = this.#admit(request, "destroy");
				this.sprites.delete(name);
				this.#origins.delete(name);
				await sprite.remove();
				return { status: 204, body: "" };
			}
			case "POST /v1/sprites/{}/checkpoint": {
				const { sprite } = this.#admit(request, "checkpoint");
				await sprite.save(this.#saved(name, String(body.id)));
				return steps({ type: "info", data: `ID: ${body.id}` }, { type: "complete", data: "done" });
			}
			case "POST /v1/sprites/{}/fork": {
				this.#admit(request, "fork");
				const copy = String(body.new_sprite_name);
				const origin = { checkpoint_id: String(body.id), source_compute_ref: `default/${name}` };
				await create(copy, { disk: this.#saved(name, String(body.id)), origin });
				return steps({ type: "fork", sprite_name: copy, sprite: { id: `id-${copy}`, name: copy } });
			}
		}
		throw new Refused(404, "no_route", call);
	}

	/** As if a person deleted it in the dashboard. */
	forget(name: string): void {
		this.sprites.delete(name);
		this.#origins.delete(name);
	}

	#saved(name: string, id: string): string {
		return join(this.#root, `${name}@${id}`);
	}

	#exec(sprite: StandIn, url: URL, socket: Socket): void {
		const child = sprite.run(url.searchParams.getAll("cmd"), this.programs);
		socket.send(JSON.stringify({ type: "session_info", session_id: "1", tty: false }));
		const frame = (stream: number, data: Uint8Array) => socket.send(Buffer.concat([Buffer.from([stream]), data]));
		child.stdout.on("data", (data: Buffer) => frame(1, data));
		child.stderr.on("data", (data: Buffer) => frame(2, data));
		child.on("close", (code) => {
			frame(3, Buffer.from([code ?? 255]));
			socket.close(1000, `exit ${code}`);
		});
		socket.on("message", (data) => {
			if (data[0] === 0) child.stdin.write(data.subarray(1));
			if (data[0] === 4) child.stdin.end();
		});
		socket.on("close", () => void child.stdin.end());
	}
}
