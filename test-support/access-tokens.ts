// Cloudflare Access as a test has it: a team's key, the tokens it signs, and what its address answers with its keys.

import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

export type Key = { readonly kid: string; readonly privateKey: KeyObject; readonly publicKey: KeyObject };

export function newKey(kid: string): Key {
	return { kid, ...generateKeyPairSync("rsa", { modulusLength: 2048 }) };
}

/** A token of `claims`, signed by `key`, its header's fields over the usual ones. */
export function tokenOf(key: Key, claims: object, header: object = {}): string {
	const signed = `${encode({ alg: "RS256", kid: key.kid, typ: "JWT", ...header })}.${encode(claims)}`;
	return `${signed}.${createSign("RSA-SHA256").update(signed).sign(key.privateKey, "base64url")}`;
}

/** What `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs` answers for `keys`. */
export function certsOf(...keys: readonly Key[]): Response {
	return Response.json({
		keys: keys.map(({ kid, publicKey }) => ({
			...publicKey.export({ format: "jwk" }),
			kid,
			alg: "RS256",
			use: "sig",
		})),
	});
}
