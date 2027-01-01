// The sign-in on the server: one more provider of the sign-in plugin's, whose one route gives the owner a sign-in for a
// token of Access's that names them, and the script that asks for it from a signed-out page.

import { type Ctx, contribute, defineFacet, type PiRoamPrincipal, type StoreSelf } from "@earendil-works/pi-roam/v1";
import {
	ConfigFiles,
	configFile,
	type HttpRequest,
	type HttpResponse,
	PageHeadScripts,
	People,
} from "@earendil-works/pi-roam/v1/server";
import { SIGN_IN_PREFIX, SignInFlow, SignInProviders } from "@earendil-works/pi-roam/v1/server/sign-in";
import { type ReadToken, TOKEN_HEADER, tokensOf } from "./access.ts";
import { AccessFile, REPORTER } from "./file.ts";
import { messages } from "./messages.ts";
import { signedOutScript } from "./signed-out.ts";

/** The provider's name, and so its route's address. */
const NAME = "cloudflare-access";

const REFUSED: HttpResponse = { kind: "error", status: 403 };

export default defineFacet((host, facet) => {
	facet.contribute(ConfigFiles, [AccessFile]);
	contribute(host, REPORTER, serve);
});

function serve(self: StoreSelf<PiRoamPrincipal>): void {
	const file = configFile(self, AccessFile);
	const now = self.follow(file.attach);
	/** Whom tokens are read for; none without the file, or with one that can't be read: nobody is signed in then. */
	let trusted: { readonly read: ReadToken; readonly owner: string } | undefined;
	const load = () => {
		const { generation, layers } = now.value;
		const layer = layers.pi;
		trusted =
			layer.kind === "read" ? { read: tokensOf(layer.value), owner: layer.value.owner.toLowerCase() } : undefined;
		file.report({
			generation,
			reporter: REPORTER,
			entries:
				layer.kind === "read"
					? (["/team", "/audience", "/owner"] as const).map((at) => ({
							at,
							layer: "pi",
							status: "applied",
							text: "in use",
						}))
					: [],
		});
	};
	self.on(now, load);
	// What the file says can be read once this is live, and `on` tells only of a change after that.
	self.onLive(load);

	const signIn = async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
		const token = request.headers.get(TOKEN_HEADER);
		const by = trusted;
		if (token === null || by === undefined || (await by.read(token)) !== by.owner) return REFUSED;
		const owner = await (await ctx.get(People, {})).owner({}, ctx);
		const flow = await ctx.get(SignInFlow, {});
		const identity = { provider: NAME, subject: by.owner };
		await flow.identify({ ...identity, person: owner.person }, ctx);
		const done = await flow.complete(
			{
				...identity,
				name: owner.name,
				makes: "none",
				label: deviceOf(request.headers.get("user-agent")),
				kind: "browser",
			},
			ctx,
		);
		return done.kind === "signed-in" ? { kind: "json", value: { token: done.issued.token } } : REFUSED;
	};
	self.contribute(SignInProviders, {
		name: NAME,
		title: messages.message("provider"),
		routes: { "POST /": signIn },
	});
	self.contribute(PageHeadScripts, { source: signedOutScript(`${SIGN_IN_PREFIX}${NAME}/`), when: "signedOut" });
}

/** The device a `User-Agent` names, for a person to tell their sign-ins apart: nothing is decided by it. */
function deviceOf(userAgent: string | null): string {
	// In this order: an Android phone says Linux too, an iPhone Mac OS X.
	const known = ["iPhone", "iPad", "Android", "Windows", "Mac", "Linux"];
	return known.find((name) => userAgent?.includes(name)) ?? "";
}
