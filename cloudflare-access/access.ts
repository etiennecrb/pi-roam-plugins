// Whom a token of Cloudflare Access names. Access puts one in `Cf-Access-Jwt-Assertion` on every request it lets through,
// signed with the team's key. Anyone may send that header to Pi, so only the signature counts, with the team (`iss`),
// the application (`aud`) and the expiry. Access's unsigned header, `Cf-Access-Authenticated-User-Email`, is never read.

import { createPublicKey, type JsonWebKey, type KeyObject, verify } from "node:crypto";

/** Where Access puts its token. */
export const TOKEN_HEADER = "cf-access-jwt-assertion";

/** How long the team's keys are used before they are fetched again: Access changes them every six weeks. */
const KEYS_TTL_MS = 60 * 60_000;
/** How soon after a fetch, one that failed included, a token of an unknown key fetches again: a forged one costs no more. */
const REFETCH_MS = 60_000;
const FETCH_TIMEOUT_MS = 10_000;
/** How far this machine's clock may be behind Access's. */
const LEEWAY_S = 60;
/** No token of Access's is longer: a header is at most 16 KB in Node anyway. */
const TOKEN_MAX = 16_384;

export type Application = { readonly team: string; readonly audience: string };

/** The network and the clock, which a test stands in for. */
export type World = { readonly fetchKeys: (url: string) => Promise<Response>; readonly now: () => number };

const WORLD: World = {
	fetchKeys: (url) => fetch(url, { redirect: "error", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }),
	now: Date.now,
};

/** Reads the address a token names, in lower case; `undefined` for any token not to be believed. */
export type ReadToken = (token: string) => Promise<string | undefined>;

/** Reads the tokens of `application`, by the team's keys, kept in memory. Until they are fetched, no token is believed. */
export function tokensOf({ team, audience }: Application, { fetchKeys, now }: World = WORLD): ReadToken {
	const issuer = `https://${team}.cloudflareaccess.com`;
	let keys: ReadonlyMap<string, KeyObject> = new Map();
	let keptAt = Number.NEGATIVE_INFINITY;
	let triedAt = Number.NEGATIVE_INFINITY;
	let fetching: Promise<void> | undefined;

	const refresh = async () => {
		triedAt = now();
		try {
			const response = await fetchKeys(`${issuer}/cdn-cgi/access/certs`);
			if (!response.ok) throw new Error(`answered ${response.status}`);
			keys = keysIn(await response.json());
			keptAt = now();
		} catch (error) {
			// The keys kept go on: the team's old ones sign nothing new, so they are no less safe.
			console.warn("cloudflare-access: the team's keys can't be fetched:", error);
		}
	};
	const keyOf = async (kid: string) => {
		const wanted = !keys.has(kid) || now() - keptAt >= KEYS_TTL_MS;
		if (wanted && now() - triedAt >= REFETCH_MS) {
			fetching ??= refresh().finally(() => {
				fetching = undefined;
			});
		}
		await fetching;
		return keys.get(kid);
	};

	return async (token) => {
		if (token.length > TOKEN_MAX) return undefined;
		const [head, body, signature, ...more] = token.split(".");
		if (head === undefined || body === undefined || signature === undefined || more.length > 0) return undefined;
		const header = jsonIn(head);
		// The algorithm is this code's choice, never the token's.
		if (header?.alg !== "RS256" || typeof header.kid !== "string") return undefined;
		const key = await keyOf(header.kid);
		if (key === undefined) return undefined;
		if (!verify("RSA-SHA256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature, "base64url")))
			return undefined;

		const claims = jsonIn(body);
		const audiences = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
		if (claims === undefined || claims.iss !== issuer || !audiences.includes(audience)) return undefined;
		const seconds = now() / 1000;
		if (typeof claims.exp !== "number" || claims.exp <= seconds) return undefined;
		if (claims.nbf !== undefined && !(typeof claims.nbf === "number" && claims.nbf <= seconds + LEEWAY_S))
			return undefined;
		// A service token's has no address: it is nobody.
		return typeof claims.email === "string" && claims.email !== "" ? claims.email.toLowerCase() : undefined;
	};
}

/** The RSA keys in what the team's address answers, by their id. */
function keysIn(answer: unknown): ReadonlyMap<string, KeyObject> {
	const listed = (answer as { readonly keys?: unknown } | null)?.keys;
	if (!Array.isArray(listed)) throw new Error("answered without keys");
	const found = new Map<string, KeyObject>();
	for (const jwk of listed as readonly (JsonWebKey & { readonly kid?: unknown })[])
		if (jwk?.kty === "RSA" && typeof jwk.kid === "string")
			found.set(jwk.kid, createPublicKey({ key: jwk, format: "jwk" }));
	return found;
}

/** The JSON object a part of a token holds; `undefined` for anything else. */
function jsonIn(part: string): Readonly<Record<string, unknown>> | undefined {
	try {
		const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
		return typeof value === "object" && value !== null && !Array.isArray(value)
			? (value as Readonly<Record<string, unknown>>)
			: undefined;
	} catch {
		return undefined;
	}
}
