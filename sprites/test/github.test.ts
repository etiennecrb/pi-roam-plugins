// `git` and `gh` in a Sprite, to an imitation of Fly's gateway to GitHub.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Connection, RemoteExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { makeSprite, openSprite, PREFIX } from "../sprites.ts";
import { Fly, ROOT } from "./fly.ts";
import { eventually } from "./stand-in.ts";

const SCRATCH = "/home/sprite/.local/share/pi/scratch";
/** Asks for what it is told to as gh does, says which repository it sees, and ends with an error of its own. */
const GH = `#!/bin/sh
socket=$(sed -n 's/^http_unix_socket: //p' "$GH_CONFIG_DIR/config.yml" 2> /dev/null)
test -n "$socket" || { echo "own sign-in"; exit 0; }
curl -s --unix-socket "$socket" -H "Authorization: token $GH_TOKEN" -d '{"query":"mine"}' "http://\${2:-api.github.com}$1"
git remote -v | head -1
exit 3
`;

let fly: Fly;
let gateway: Server;
let root: string;
let url: string;
let count = 0;
/** What came to the gateway, each with the token it brought. */
const calls: string[] = [];

before(async () => {
	fly = await Fly.start();
	process.env.SPRITES_API_URL = fly.url;
	root = await mkdtemp(join(tmpdir(), "github-"));
	const git = (...command: string[]) => execFileSync("git", command, { cwd: root, stdio: "ignore" });
	git("init", "-q", "work");
	git("-C", "work", "-c", "user.name=a", "-c", "user.email=a@b.c", "commit", "-q", "--allow-empty", "-m", "first");
	git("clone", "-q", "--bare", "work", "git/acme/shop");
	git("-C", "git/acme/shop", "update-server-info");
	const text = async (request: IncomingMessage) => (await request.toArray()).join("");
	gateway = createServer(async (request, answer) => {
		const path = (request.url ?? "").split("?")[0] ?? "";
		calls.push(`${request.method} ${path} ${request.headers.authorization ?? "no token"}`);
		if (path === "/api/user") return answer.end(JSON.stringify({ login: "ada", id: 7, name: "Ada L." }));
		if (path === "/api/graphql") return answer.end(`asked ${await text(request)}\n`);
		const file = await readFile(join(root, path)).catch(() => undefined);
		answer.writeHead(file === undefined ? 404 : 200).end(file);
	}).listen(0, "127.0.0.1");
	await new Promise((next) => gateway.once("listening", next));
	url = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
});
after(async () => {
	gateway.close();
	await fly.close();
	await rm(root, { recursive: true, force: true });
});
beforeEach(() => {
	calls.length = 0;
});

const GIT_CONNECTOR = { provider: "custom_api", base_api_url: "https://github.com" };
const API_CONNECTOR = { provider: "github", base_api_url: null };

/** Has every Sprite find `connections` from now on. */
function connectors(...connections: readonly object[]): void {
	const found = connections.map((one) => ({
		...one,
		gateway_base_url: `${url}/${"provider" in one && one.provider === "github" ? "api" : "git"}`,
	}));
	fly.programs = { gh: GH, "sprite-env": `#!/bin/sh\necho '${JSON.stringify({ connections: found })}'\n` };
}

/** Connects to Sprite `name`, a new one by default, and runs commands there. */
async function sprite(t: TestContext, name?: string) {
	const own = name ?? `${PREFIX}gh-${process.pid}-${count++}`;
	if (name === undefined) await makeSprite(own, undefined, ROOT);
	const at = { name: own, folder: { scratch: SCRATCH, own: "own", from: "" }, token: ROOT };
	const connection = new Connection({
		transport: (token, events, signal) => openSprite(at, token, events, signal),
	});
	t.after(() => connection.close());
	const env = new RemoteExecutionEnv({ connection, id: own, cwd: `${SCRATCH}/own` });
	const run = async (command: string) => {
		const output: string[] = [];
		const ran = await env.exec(command, { onOutput: (text) => void output.push(text) }, context);
		assert.ok(ran.ok, JSON.stringify(ran));
		return { said: output.join("").trim(), code: ran.value.exitCode };
	};
	return { name: own, connection, run };
}

it("has the first command of a new Sprite clone through the connector, without a token", async (t) => {
	connectors(GIT_CONNECTOR, API_CONNECTOR);
	const { run } = await sprite(t);
	const cloned = await run(
		"git clone -q https://github.com/acme/shop && git -C shop log --format=%s && git -C shop config remote.origin.url",
	);
	assert.deepEqual(cloned, { said: "first\nhttps://github.com/acme/shop", code: 0 });
	assert.equal(
		(await run("git clone -q git@github.com:acme/shop again && git -C again log --format=%s")).said,
		"first",
	);
	assert.ok(calls.some((call) => call.startsWith("GET /git/acme/shop/")));
	assert.deepEqual(
		calls.filter((call) => !call.endsWith("no token")),
		[],
	);
	assert.equal(
		(await run("git config user.name; git config user.email")).said,
		"Ada L.\n7+ada@users.noreply.github.com",
	);
});

it("sends what gh asks to the other connector, without the token gh has, and ends as gh does", async (t) => {
	connectors(GIT_CONNECTOR, API_CONNECTOR);
	const { run } = await sprite(t);
	await run("git clone -q https://github.com/acme/shop");
	const asked = await run("cd shop && gh /graphql");
	assert.equal(asked.said, 'asked {"query":"mine"}\norigin\thttps://github.com/acme/shop (fetch)');
	assert.equal(asked.code, 3);
	assert.ok(calls.includes("POST /api/graphql no token"));
	assert.match((await run("gh /assets uploads.github.com")).said, /doesn't reach uploads\.github\.com/);
	assert.equal((await run("ls -d /tmp/gh-* 2> /dev/null | wc -l")).said, "0", "it leaves nothing");
});

it("leaves gh to who signed in by hand", async (t) => {
	connectors(API_CONNECTOR);
	const { run } = await sprite(t);
	assert.match((await run("gh /graphql")).said, /^asked/);
	assert.equal((await run("GH_TOKEN=mine gh /graphql")).said, "own sign-in");
	await run("mkdir -p ~/.config/gh && echo mine > ~/.config/gh/hosts.yml");
	assert.equal((await run("gh /graphql")).said, "own sign-in");
});

it("changes nothing without connectors, and finds later ones at the next connection", async (t) => {
	connectors();
	const first = await sprite(t);
	assert.equal((await first.run("gh /graphql")).said, "own sign-in");
	assert.equal((await first.run("git config --get-regexp '^url' | wc -l")).said, "0");
	await first.connection.close();
	connectors(GIT_CONNECTOR, API_CONNECTOR);
	const { run } = await sprite(t, first.name);
	await eventually("it has both", async () => (await run("git config --get-regexp '^url' | wc -l")).said === "3");
	assert.match((await run("gh /graphql")).said, /^asked/);
});
