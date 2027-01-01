// Which tokens are believed.

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { it } from "node:test";
import { certsOf, newKey, tokenOf } from "../../test-support/access-tokens.ts";
import { tokensOf } from "../access.ts";

const AUDIENCE = "a".repeat(64);
const NOW = 1_800_000_000_000;
const seconds = NOW / 1000;
const key = newKey("one");
const other = newKey("two");
const claims = {
	iss: "https://lighthouse.cloudflareaccess.com",
	aud: [AUDIENCE],
	email: "Ada@Example.com",
	exp: seconds + 60,
	nbf: seconds - 60,
};
const app = { team: "lighthouse", audience: AUDIENCE };
const reader = () => tokensOf(app, { fetchKeys: async () => certsOf(key), now: () => NOW });

it("names the address of a token Access signed for the application", async () => {
	const read = reader();
	assert.equal(await read(tokenOf(key, claims)), "ada@example.com");
	assert.equal(await read(tokenOf(key, { ...claims, aud: AUDIENCE })), "ada@example.com");
	assert.equal(await read(tokenOf(key, { ...claims, nbf: undefined })), "ada@example.com");
});

it("believes no other token", async () => {
	const read = reader();
	const good = tokenOf(key, claims);
	const [head, , signature] = good.split(".");
	const forged = Buffer.from(JSON.stringify({ ...claims, email: "eve@example.com" })).toString("base64url");
	const none = Buffer.from(JSON.stringify({ alg: "none", kid: "one" })).toString("base64url");
	// The public key is public: signed with it as a shared secret, a token must not pass.
	const shared = `${Buffer.from(JSON.stringify({ alg: "HS256", kid: "one" })).toString("base64url")}.${forged}`;
	const pem = key.publicKey.export({ format: "pem", type: "spki" });
	const refused = {
		"another application's": tokenOf(key, { ...claims, aud: ["b".repeat(64)] }),
		"one for no application": tokenOf(key, { ...claims, aud: undefined }),
		"another team's": tokenOf(key, { ...claims, iss: "https://other.cloudflareaccess.com" }),
		"an expired one": tokenOf(key, { ...claims, exp: seconds }),
		"one that never expires": tokenOf(key, { ...claims, exp: undefined }),
		"one for later": tokenOf(key, { ...claims, nbf: seconds + 600 }),
		"a service's, of nobody": tokenOf(key, { ...claims, email: undefined }),
		"one of an unknown key": tokenOf(other, claims),
		"one of another key under a known name": tokenOf({ ...other, kid: "one" }, claims),
		"one with another body": `${head}.${forged}.${signature}`,
		"one without a signature": `${head}.${forged}.`,
		"one that says it needs none": `${none}.${forged}.`,
		"one signed with the public key": `${shared}.${createHmac("sha256", pem).update(shared).digest("base64url")}`,
		"one with a part more": `${good}.x`,
		"no token at all": "hello",
		"an empty one": "",
		"a huge one": `${good}${"A".repeat(20_000)}`,
	};
	for (const [what, token] of Object.entries(refused)) assert.equal(await read(token), undefined, what);
	assert.equal(await read(good), "ada@example.com");
});

it("fetches the keys again for a new one, and no more than once a minute", async () => {
	let at = NOW;
	let asked = 0;
	let keys = [key];
	const read = tokensOf(app, {
		fetchKeys: async (url) => {
			asked++;
			assert.equal(url, "https://lighthouse.cloudflareaccess.com/cdn-cgi/access/certs");
			return certsOf(...keys);
		},
		now: () => at,
	});
	const later = { ...claims, exp: seconds + 86_400 };
	await Promise.all([read(tokenOf(key, later)), read(tokenOf(key, later))]);
	assert.equal(asked, 1);
	keys = [key, other];
	for (let time = 0; time < 5; time++) assert.equal(await read(tokenOf(other, later)), undefined);
	assert.equal(asked, 1);
	at += 61_000;
	assert.equal(await read(tokenOf(other, later)), "ada@example.com");
	assert.equal(asked, 2);
});

it("believes nobody until the keys are there, and keeps those it has when they can't be fetched", async (t) => {
	t.mock.method(console, "warn", () => {});
	let at = NOW;
	let up = false;
	const read = tokensOf(app, {
		fetchKeys: async () => (up ? certsOf(key) : new Response("down", { status: 503 })),
		now: () => at,
	});
	const token = tokenOf(key, { ...claims, exp: seconds + 86_400 });
	assert.equal(await read(token), undefined);
	up = true;
	at += 61_000;
	assert.equal(await read(token), "ada@example.com");
	up = false;
	at += 2 * 3_600_000;
	assert.equal(await read(token), "ada@example.com");
});
