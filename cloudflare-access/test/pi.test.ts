// A real Pi behind an Access of the test's own: over HTTP, then in Chromium (`npm run test:browser`).

import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as ctx, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, openPage, owner, PHONE, testServer } from "@earendil-works/pi-roam/v1/testing";
import { certsOf, newKey, tokenOf } from "../../test-support/access-tokens.ts";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const PLUGIN = await copyPlugins(["cloudflare-access"]);
const FILE = "etiennecrb.cloudflare-access.json";
const AUDIENCE = "a".repeat(64);
const SETTINGS = { team: "lighthouse", audience: AUDIENCE, owner: "Ada@example.com" };
const PATH = "/_pi-roam/sign-in/cloudflare-access/";

const key = newKey("one");
const tokenFor = (email: string) =>
	tokenOf(key, {
		iss: "https://lighthouse.cloudflareaccess.com",
		aud: [AUDIENCE],
		email,
		exp: Date.now() / 1000 + 600,
	});

/** The team's address answers with the test's key: the server runs in this process. */
function standInForAccess(t: TestContext): void {
	const real = globalThis.fetch;
	t.mock.method(globalThis, "fetch", (input: string | URL | Request, init?: RequestInit) =>
		String(input) === "https://lighthouse.cloudflareaccess.com/cdn-cgi/access/certs"
			? Promise.resolve(certsOf(key))
			: real(input, init),
	);
}

it("signs the owner in for a token that names them, and nobody for any other", async (t) => {
	standInForAccess(t);
	const dataDir = await mkdtemp(join(tmpdir(), "cloudflare-access-"));
	await writeFile(join(dataDir, FILE), JSON.stringify(SETTINGS));
	const server = await testServer({ plugins: [PLUGIN], dataDir }, ctx);
	try {
		const origin = `http://127.0.0.1:${server.port}`;
		const ask = (headers: Record<string, string>) => fetch(`${origin}${PATH}`, { method: "POST", headers });
		for (const [what, headers] of Object.entries({
			"no token": {},
			"another person's": { "cf-access-jwt-assertion": tokenFor("eve@example.com") },
			"a token nobody signed": { "cf-access-jwt-assertion": "a.b.c" },
			"Access's unsigned header": { "cf-access-authenticated-user-email": "ada@example.com" },
		}))
			assert.equal((await ask(headers as Record<string, string>)).status, 403, what);

		const answer = await ask({ "cf-access-jwt-assertion": tokenFor("ada@example.com"), "user-agent": "An iPhone" });
		assert.equal(answer.status, 200);
		const { token } = (await answer.json()) as { token: string };
		const signedIn = (bearer: string) =>
			fetch(`${origin}/_pi-roam/signed-in`, { headers: { authorization: `Bearer ${bearer}` } });
		assert.equal((await signedIn(token)).ok, true);
		assert.equal((await signedIn(`${token}x`)).ok, false);
		assert.deepEqual(server.errors, []);
	} finally {
		await server.close(ctx);
	}
});

it("signs nobody in without its file", async (t) => {
	standInForAccess(t);
	const server = await testServer({ plugins: [PLUGIN] }, ctx);
	try {
		const answer = await fetch(`http://127.0.0.1:${server.port}${PATH}`, {
			method: "POST",
			headers: { "cf-access-jwt-assertion": tokenFor("ada@example.com") },
		});
		assert.equal(answer.status, 403);
	} finally {
		await server.close(ctx);
	}
});

it("signs a signed-out page in by itself, and leaves it signed out once it was", { skip: BROWSER_SKIP }, async (t) => {
	standInForAccess(t);
	const page = await openPage(
		{ plugins: [PLUGIN], as: owner, viewport: PHONE, ownServer: "a config file of its own" },
		ctx,
	);
	const { browser, server } = page;
	try {
		await writeFile(join(server.dataDir, FILE), JSON.stringify(SETTINGS));
		const headers = { "cf-access-jwt-assertion": tokenFor("ada@example.com") };
		// The file is read a moment after it is written.
		const origin = `http://127.0.0.1:${server.port}`;
		for (const end = Date.now() + 15_000; ; ) {
			if ((await fetch(`${origin}${PATH}`, { method: "POST", headers })).ok) break;
			assert.ok(Date.now() < end, "the file is read");
			await new Promise((done) => setTimeout(done, 100));
		}
		await page.open("/");
		const signOut = `localStorage.removeItem(${JSON.stringify(SIGN_IN_STORAGE)})`;
		const signedIn = `localStorage.getItem(${JSON.stringify(SIGN_IN_STORAGE)}) !== null`;
		await browser.evaluate(signOut);
		await browser.call("Network.enable");
		await browser.call("Network.setExtraHTTPHeaders", { headers });
		await browser.reload();
		await browser.wait(`${signedIn} && !document.documentElement.hasAttribute("data-pi-roam-signed-out")`);
		await browser.wait(`document.querySelector("[data-frame]") !== null`);

		// Sign out holds in this tab, and the page says so.
		await browser.evaluate(signOut);
		await browser.reload();
		await browser.wait(`document.querySelector(".pi-roam-signed-out") !== null`);
		assert.equal(await browser.evaluate(signedIn), false);
		assert.equal(await browser.evaluate(`document.documentElement.style.visibility`), "");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(ctx);
	}
});
