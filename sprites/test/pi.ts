// A real Pi with a Fly Sprites machine at a Fly of the tests' own, and its owner's hands on it: what their page calls.

import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type KindName,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	type Watchable,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { CredentialSignIns } from "@earendil-works/pi-roam/v1/server/auth";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import {
	owner,
	type PagePerson,
	type TestServer,
	testServer,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
// The pane's own contract, not in Pi's API: its page alone uses it, and the tests stand in for that page.
import { Terminals } from "../../node_modules/@earendil-works/pi-roam/plugins/terminals/own.ts";
import { copyPlugins } from "../../test-support/copy-plugins.ts";
import { FlySprites, type FlySpritesId, type PlaceSetup, SPRITES_FLOW, type SpritesSetup } from "../contract.ts";
import { Fly, ROOT } from "./fly.ts";
import { eventually, type StandIn } from "./stand-in.ts";

/** What a person with Edit has of the machine. */
type Settings = {
	readonly setup: Watchable<SpritesSetup>;
	renew(args: { attempt: AttemptId }, ctx: Ctx<PiRoamPrincipal>): Promise<null>;
	readSetup(args: { place: string; wait: boolean }, ctx: Ctx<PiRoamPrincipal>): Promise<PlaceSetup>;
	writeSetup(args: { place: string; script: string }, ctx: Ctx<PiRoamPrincipal>): Promise<null>;
	rebuildSetup(args: { place: string }, ctx: Ctx<PiRoamPrincipal>): Promise<null>;
};

export type Session = {
	readonly session: SessionId;
	readonly folder: string;
	/** Its Sprite, which a new session has a moment after it was made. */
	readonly box: StandIn;
};

const SCRATCH = "/home/sprite/.local/share/pi/scratch";

export class SpritesPi {
	readonly context = context;
	fly!: Fly;
	server!: TestServer;
	ada!: PagePerson;
	machine!: FlySpritesId;
	pi!: WorkspaceId;
	store!: Awaited<ReturnType<typeof thingsStore>>;

	static async start({ idle = 0.5, plugins = [] as string[], token = ROOT, url = "" } = {}): Promise<SpritesPi> {
		const pi = new SpritesPi();
		pi.fly = await Fly.start();
		Object.assign(process.env, { SPRITES_API_URL: url || pi.fly.url, PI_FLY_SPRITES_IDLE: String(idle) });
		pi.server = await testServer({ plugins: [await copyPlugins(["sprites"]), ...plugins] }, context);
		await pi.#find();
		// The vault is made a moment after the start.
		await pi.asServer(async (ctx) => {
			const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
			await until(vault.thing, (id) => (id ?? "") !== "", within("the vault", ctx));
		});
		const { attempt } = await pi.typeToken(token);
		pi.machine = await pi.asAda(async (ctx) => {
			const place = await ctx.get(Workspace, { workspace: pi.pi });
			await until(place.state, () => place.makeThing !== undefined, within("Make", ctx));
			const made = await place.makeThing!({ kind: FlySprites.name, name: "Fly Sprites", input: { attempt } }, ctx);
			return made.thing as FlySpritesId;
		});
		return pi;
	}

	/** Types `token` in the sign-in, as the page does: the finished attempt, and why there is none. */
	typeToken(token: string) {
		return this.asServer(async (ctx) => {
			const signIns = await ctx.get(CredentialSignIns, { person: this.ada.person });
			const attempt = await signIns.start({ flow: SPRITES_FLOW, method: "api_key" }, ctx);
			const asked = (now: unknown) => JSON.stringify(now).includes('"secret"');
			await until(signIns.attempt, asked, within("the question", ctx));
			const prompt = /"prompt":"([^"]+)"/.exec(JSON.stringify(signIns.attempt.value))?.[1];
			await signIns.answer({ prompt: prompt as never, value: token }, ctx);
			await until(signIns.attempt, (now) => now?.status !== "working", within("the answer", ctx));
			return { attempt, said: JSON.stringify(signIns.attempt.value) };
		});
	}

	asServer<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
		return this.server.host.root(fn, context);
	}

	/** Runs `fn` with the machine held, as its Settings hold it. */
	settings<T>(fn: (edit: Settings, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
		return this.asAda(async (ctx) => {
			const held = await ctx.get(FlySprites.contract, { thing: this.machine, workspace: this.pi } as never);
			return fn(held as unknown as Settings, ctx);
		});
	}

	/** Writes `place`'s setup script and waits for the end of its run. */
	prepare(place: string, script: string): Promise<PlaceSetup> {
		return this.settings(async (edit, ctx) => {
			await edit.writeSetup({ place, script }, ctx);
			return edit.readSetup({ place, wait: true }, ctx);
		});
	}

	/** The things of kind `kind` at Pi itself. */
	async things(kind: KindName, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> {
		const { list } = await ctx.get(ThingsList, { workspace: this.pi, kind, from: "" });
		const { rows } = await until(list, (now) => now.rows.length > 0, within(kind, ctx));
		return rows.map(({ thing }) => thing);
	}

	spriteOf(session: string): StandIn | undefined {
		return [...this.fly.sprites].find(([name]) => name.endsWith(session))?.[1];
	}

	async #find(): Promise<void> {
		this.ada = await owner(this.server, context);
		this.store = await thingsStore(this.server.host, context);
		this.pi = this.store.pi;
	}

	async restart(): Promise<void> {
		this.server = await this.server.restart(context);
		await this.#find();
	}

	async close(): Promise<void> {
		await this.server.close(context);
		await this.fly.close();
	}

	/** A new project, right below Pi. */
	project(name: string): Promise<WorkspaceId> {
		const by = { kind: "person", person: this.ada.person } as const;
		const input = { folder: this.server.home, model: null };
		return this.store.makeWorkspace({ workspace: this.pi, kind: Project.name, name, input, by }, context);
	}

	/** A new session as the start screen makes it with "a scratch folder at Fly Sprites". */
	async session(name: string, input: Record<string, unknown> = {}, place = this.pi): Promise<Session> {
		const workspace = await this.store.makeWorkspace(
			{
				workspace: place,
				kind: SessionWorkspace.name,
				name,
				input: { location: { kind: "scratch", machine: this.machine }, ...input } as never,
				by: { kind: "person", person: this.ada.person },
			},
			context,
		);
		const spriteOf = () => this.spriteOf(workspace);
		return {
			session: sessionOf(workspace),
			folder: `${SCRATCH}/${workspace}`,
			get box() {
				const box = spriteOf();
				if (box === undefined) throw new Error(`session ${workspace} has no Sprite yet`);
				return box;
			},
		};
	}

	/** Runs `fn` over the owner's own link, as their page. */
	async asAda<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
		return (await this.server.client(this.ada, context)).root(fn, context);
	}

	/** Opens a terminal in `session` and shows it, as the pane does. */
	async terminal({ session, folder }: Session) {
		const opened = await this.#inTerminals(session, (terminals, ctx) =>
			terminals.open({ at: { machine: this.machine, folder }, size: { cols: 80, rows: 24 } }, ctx),
		);
		return { ...opened, view: await this.show(session, opened.terminal) };
	}

	async show(session: SessionId, terminal: TerminalId): Promise<View> {
		const { url } = await this.#inTerminals(session, (terminals, ctx) => terminals.attach({ terminal }, ctx));
		const at = new URL(url, `ws://127.0.0.1:${this.server.port}`);
		// The address signs a browser's sign-in in once; the test's own is a token.
		at.search = "";
		return View.open(at, this.server.token(this.ada));
	}

	/** Asks the session's terminals, again while Pi's terminals start, as the pane does. */
	async #inTerminals<T>(
		session: SessionId,
		ask: (terminals: Reference<typeof Terminals>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	): Promise<T> {
		for (;;)
			try {
				return await this.asAda(async (ctx) => ask(await ctx.get(Terminals, { session }), ctx));
			} catch (error) {
				if (!String(error).includes("the terminals restart")) throw error;
				await new Promise((next) => setTimeout(next, 100));
			}
	}
}

/** A terminal on a page: what it shows, and keys. */
export class View {
	screen = "";
	readonly #socket: WebSocket;

	private constructor(socket: WebSocket) {
		this.#socket = socket;
		socket.binaryType = "arraybuffer";
		socket.addEventListener("message", ({ data }) => {
			if (typeof data === "string") return;
			this.screen += Buffer.from(data as ArrayBuffer);
			socket.send(JSON.stringify({ type: "ack", bytes: (data as ArrayBuffer).byteLength }));
		});
	}

	static async open(url: URL, token: string): Promise<View> {
		// From the page's own origin, as Pi asks of it: Node's WebSocket takes headers, which its types don't say.
		const options = {
			headers: { origin: `http://${url.host}`, authorization: `Bearer ${token}` },
		} as unknown as string[];
		const view = new View(new WebSocket(url, options));
		await eventually("the terminal shows", () => view.#socket.readyState === WebSocket.OPEN);
		return view;
	}

	/** Types `line` and waits for `answer` after it. */
	async run(line: string, answer: RegExp | string): Promise<void> {
		this.screen = "";
		this.#socket.send(new TextEncoder().encode(`${line}\r`));
		await eventually(`${line} answers ${answer}`, () =>
			typeof answer === "string" ? this.screen.includes(answer) : answer.test(this.screen),
		).catch((error: unknown) => {
			throw new Error(`${String(error)}\nit shows: ${JSON.stringify(this.screen)}`);
		});
	}

	close(): void {
		this.#socket.close();
	}
}
