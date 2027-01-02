// Agents' port forwards in a real Pi: each session's site at its own Sprite's address, also on the same port.

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { after, before, it } from "node:test";
import { type Ctx, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { ForwardsOn, PortsKind } from "@earendil-works/pi-roam/v1/ports";
import { callAnswer, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { type Session, SpritesPi } from "./pi.ts";
import { eventually } from "./stand-in.ts";
import { scripted, send } from "./talk.ts";

/** Keeps a Sprite's services as the real one does, `http` for good, and starts none. */
const SPRITE_ENV = `#!/usr/bin/python3
import json, os, sys
kept = os.path.expanduser("~/services.json")
services = json.load(open(kept)) if os.path.exists(kept) else {"http": {"endpoint": {"port": 8080}}}
group, verb, name, *rest = [*sys.argv[1:], "", ""][:3] + sys.argv[4:]
if group != "services" or (verb == "restart" and name not in services) or verb == "delete":
    sys.exit("sprite-env: no " + " ".join(sys.argv[1:]))
if verb == "create":
    services[name] = {"endpoint": {"port": int(rest[1])}}
    if "--" in rest:
        services[name]["process"] = {"argv": rest[rest.index("--") + 1:]}
json.dump(services, open(kept, "w"))
print(json.dumps({"services": services}))
`;

let pi: SpritesPi;
before(
	async () => {
		pi = await SpritesPi.start({ plugins: [TEST_MODEL_PROVIDER] });
		pi.fly.programs = { "sprite-env": SPRITE_ENV };
	},
	{ timeout: 120_000 },
);
after(() => pi?.close());

const PORTS = "tools.pi__ports__forwards__";

/** A session whose agent runs each of `codes`, one an input; each answer as the script returned it. */
async function agent(name: string, ...codes: string[]) {
	const attempt =
		"const attempt = async (call) => { try { return await call(); } catch (e) { return e.message; } };\n";
	const answers = codes.flatMap((code, at) => [callAnswer("codemode", { code: attempt + code }), `all done ${at}`]);
	const session = await scripted(pi, name, answers);
	let at = 0;
	const next = async (ctx: Ctx<PiRoamPrincipal>) => {
		const said = await send(session, "Go", ctx, `all done ${at++}`);
		return said.replaceAll("\\", "");
	};
	return { session: session.session, box: () => session.box, next };
}

/** What the session's Sprite has at its address: the port, `undefined` for nothing. */
async function shown(box: Session["box"]): Promise<string | undefined> {
	const services = JSON.parse(await readFile(box.path("services.json"), "utf8"));
	return services.http.process?.argv.at(-1);
}

/** The machine's forwards as Settings lists them. */
function listed() {
	return pi.asAda(async (ctx) => {
		const [forwards] = await pi.things(PortsKind.name, ctx);
		const on = await ctx.get(ForwardsOn, { workspace: pi.pi, forwards: forwards as never, machine: pi.machine });
		const { rows } = await until(on.forwards, (now) => now !== undefined, within("the forwards", ctx));
		assert.equal(on.status.value?.kind, "ready");
		return rows.map(({ port, url, opened }) => ({
			port,
			url,
			by: opened?.kind === "agent" ? opened.session : undefined,
		}));
	});
}

it("shows the same port of two sessions, each at its own address, and closes one without the other", async () => {
	const open = `return await ${PORTS}open({ port: 8000, name: "Blog" });`;
	const one = await agent("One", open, `return await ${PORTS}list({});`);
	const two = await agent("Two", open, `return [await ${PORTS}list({}), await ${PORTS}close({ port: 8000 })];`);
	const address = (box: Session["box"]) => `https://${box.name}-abc12.sprites.app`;
	await pi.asAda(async (ctx) => {
		const [first, second] = [await one.next(ctx), await two.next(ctx)];
		assert.ok(first.includes(address(one.box())), first.slice(0, 4000));
		assert.ok(second.includes(address(two.box())) && !second.includes(one.box().name), second.slice(0, 4000));
		assert.deepEqual([await shown(one.box()), await shown(two.box())], ["8000", "8000"]);
		const both = [one, two].map(({ box, session }) => ({ port: 8000, url: address(box()), by: session }));
		const byUrl = (a: { url: string | null }, b: { url: string | null }) => (a.url! < b.url! ? -1 : 1);
		assert.deepEqual((await listed()).sort(byUrl), both.sort(byUrl));

		const closed = await two.next(ctx);
		assert.ok(!closed.includes(one.box().name), "an agent sees its own session's alone");
		assert.deepEqual([await shown(one.box()), await shown(two.box())], ["8000", undefined]);
		assert.deepEqual(await listed(), [{ port: 8000, url: address(one.box()), by: one.session }]);
		const left = await one.next(ctx);
		assert.ok(left.includes(address(one.box())) && !left.includes(two.box().name), left.slice(0, 4000));
	});
	await pi.store.removeWorkspace({ workspace: one.session }, pi.context);
	await eventually("a deleted session's goes with it", async () => (await listed()).length === 0);
	assert.deepEqual(pi.server.errors, []);
});

it("shows one port at a time, to its owner alone, and leaves a service of the Sprite's own", async () => {
	const code = `
		const open = (args) => attempt(() => ${PORTS}open(args));
		const shared = await open({ port: 3000, public: true });
		const both = await Promise.all([open({ port: 3000 }), open({ port: 4000 })]);
		await ${PORTS}close({ port: 3000 });
		await ${PORTS}close({ port: 4000 });
		return { shared, both };`;
	const session = await agent("Three", code, `return await attempt(() => ${PORTS}open({ port: 3000 }));`);
	await pi.asAda(async (ctx) => {
		const said = await session.next(ctx);
		assert.match(said, /can't make a Sprite's address public/, said.slice(0, 4000));
		assert.match(said, /this one shows port (3000|4000): close that first/);
		assert.match(said, /sprites\.app/, "one of the two is shown");
		assert.equal(await shown(session.box()), undefined);

		const own = { http: { endpoint: { port: 8080 }, process: { argv: ["caddy", "run"] } } };
		await writeFile(session.box().path("services.json"), JSON.stringify(own));
		assert.match(await session.next(ctx), /its service 'http' runs caddy run/);
		assert.equal(await shown(session.box()), "run");
	});
	assert.deepEqual(pi.server.errors, []);
});
