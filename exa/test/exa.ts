// An Exa for the tests, which knows two keys.

import type { TestContext } from "node:test";

export const KEY = "exa-test-first-0123456789";
export const SECOND = "exa-test-second-0123456789";

type Sent = { readonly url: string; readonly key: string | null };

/** Exa's two addresses answer from here: the server runs in this process. */
export function standInForExa(t: TestContext): Sent[] {
	const sent: Sent[] = [];
	const real = globalThis.fetch;
	t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
		const request = new Request(input, init);
		if (!new URL(request.url).hostname.endsWith("exa.ai")) return real(input, init);
		const key = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
		sent.push({ url: request.url, key });
		const known = key === KEY || key === SECOND;
		if (request.url === "https://api.exa.ai/search") return new Response("{}", { status: known ? 400 : 401 });
		if (!known) return new Response(null, { status: 401 });
		if (request.method !== "POST") return new Response(null, { status: 405 });
		const { id, method, params } = (await request.json()) as {
			id?: number;
			method: string;
			params?: { protocolVersion?: string };
		};
		if (id === undefined) return new Response(null, { status: 202 });
		const results: Record<string, unknown> = {
			initialize: {
				protocolVersion: params?.protocolVersion,
				capabilities: { tools: {} },
				serverInfo: { name: "exa", version: "1" },
			},
			"tools/list": { tools: [{ name: "web_search_exa", inputSchema: { type: "object" } }] },
		};
		return Response.json({ jsonrpc: "2.0", id, result: results[method] ?? {} });
	});
	return sent;
}
