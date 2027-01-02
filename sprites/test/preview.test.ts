// The program between Fly and a site in a Sprite, in front of sites of the tests' own.

import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { createServer, type IncomingMessage, request, type Server } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { after, before, it } from "node:test";
import { PREVIEW } from "../preview.ts";
import { eventually } from "./stand-in.ts";

const HOST = "box-abc12.sprites.app";
let site: Server;
let port = 0;
let program: ChildProcess;
let at = 0;
/** The live pages the site has. */
let live = 0;

const listening = async (server: Server, host: string): Promise<number> => {
	await new Promise<void>((next) => server.listen(0, host, next));
	return (server.address() as AddressInfo).port;
};

/** One that listens on nothing, for now. */
async function free(): Promise<number> {
	const server = createServer();
	const found = await listening(server, "127.0.0.1");
	await new Promise((next) => server.close(next));
	return found;
}

/** Starts the program in front of `target`; where it listens. */
async function serve(target: number): Promise<{ child: ChildProcess; at: number }> {
	const own = await free();
	const child = spawn("/usr/bin/python3", ["-c", PREVIEW, "serve", String(own), String(target)], { stdio: "inherit" });
	await eventually(
		"it listens",
		() =>
			new Promise<boolean>((answer) => {
				const socket = connect(own, "127.0.0.1", () => answer(true)).on("error", () => answer(false));
				socket.on("connect", () => socket.destroy());
			}),
	);
	return { child, at: own };
}

before(async () => {
	site = createServer(async (asked, answer) => {
		// As a development server: nobody but this machine itself.
		if (asked.headers.host !== `localhost:${port}`) return answer.writeHead(403).end("who are you?");
		if (asked.url === "/old") return answer.writeHead(302, { location: `http://localhost:${port}/new?a=1` }).end();
		if (asked.url === "/away") return answer.writeHead(302, { location: "https://example.com/" }).end();
		const body = (await asked.toArray()).join("");
		const { origin, "x-forwarded-host": host, "x-forwarded-proto": proto } = asked.headers;
		answer.end(JSON.stringify({ url: asked.url, body: body.length, origin, host, proto }));
	});
	site.on("upgrade", (asked: IncomingMessage, socket) => {
		live++;
		socket.on("end", () => socket.end()).on("close", () => live--);
		socket.write(
			`HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: ${asked.headers.upgrade}\r\n\r\n`,
		);
		socket.on("data", (data: Buffer) => socket.write(`${asked.headers.origin} ${data}`));
	});
	// As those that listen on the newer of localhost's two addresses alone.
	port = await listening(site, "::1");
	({ child: program, at } = await serve(port));
});
after(() => {
	program?.kill();
	site?.closeAllConnections();
	site?.close();
});

function ask(path: string, { to = at, headers = {}, body = "" } = {}) {
	return new Promise<{ status: number; headers: IncomingMessage["headers"]; text: string }>((done, failed) => {
		const sent = request(
			{ port: to, host: "127.0.0.1", path, method: body ? "POST" : "GET", headers: { host: HOST, ...headers } },
			async (answer) =>
				done({
					status: answer.statusCode ?? 0,
					headers: answer.headers,
					text: (await answer.toArray()).join(""),
				}),
		);
		sent.on("error", failed);
		sent.end(body);
	});
}

it("has a site answer as to its own machine, and says where it was asked", async () => {
	const own = { origin: `https://${HOST}` };
	const { status, text } = await ask("/a?b=c", { headers: own, body: "x".repeat(300_000) });
	assert.equal(status, 200, text);
	const origin = `http://localhost:${port}`;
	assert.deepEqual(JSON.parse(text), { url: "/a?b=c", body: 300_000, origin, host: HOST, proto: "https" });
	const other = await ask("/", { headers: { origin: "https://example.com" } });
	assert.equal(JSON.parse(other.text).origin, "https://example.com", "another page stays another page");
});

it("keeps the browser at the address when the site sends it on", async () => {
	assert.equal((await ask("/old")).headers.location, `https://${HOST}/new?a=1`);
	assert.equal((await ask("/away")).headers.location, "https://example.com/");
});

it("carries a page's live updates both ways, and ends them with the page", async () => {
	const socket = connect(at, "127.0.0.1");
	let said = "";
	socket.on("data", (data) => {
		said += data;
	});
	socket.write(
		`GET /live HTTP/1.1\r\nHost: ${HOST}\r\nOrigin: https://${HOST}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n`,
	);
	await eventually("it switches", () => said.startsWith("HTTP/1.1 101") && said.endsWith("\r\n\r\n"));
	socket.write("hello");
	await eventually("it answers", () => said.endsWith(`http://localhost:${port} hello`));
	assert.equal(live, 1);
	socket.destroy();
	await eventually("the site hears of it", () => live === 0);
});

it("says so, in the reader's language, while no site runs", async () => {
	const { child, at: to } = await serve(await free());
	try {
		const french = await ask("/", { to, headers: { "accept-language": "fr-FR,fr;q=0.9" } });
		assert.equal(french.status, 502);
		assert.match(french.text, /lang="fr".*Aucun site ne répond/s);
		assert.match((await ask("/", { to })).text, /lang="en".*No site answers/s);
	} finally {
		child.kill();
	}
});
