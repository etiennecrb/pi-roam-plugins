// The agents' tools over their project's setup script: what new sessions' sandboxes start with. An agent reads it, writes
// it and hears how it ran, once a person gave it Admin there; the access to Fly stays people's.

import {
	agentTool,
	bool,
	described,
	int,
	nul,
	obj,
	oneOf,
	opt,
	str,
	union,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	type KindToolsDeclaration,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { FlySprites, FlySpritesId, type PlaceSetup } from "./contract.ts";

const Machine = described(
	FlySpritesId,
	`The machine: \`thing\` of a row of kind \`etienne__fly_sprites__machine\` from ${agentTool(Workspace.name, "things")}.`,
);

const Project = opt(
	described(WorkspaceId, "Another project or workspace, where you have a role; left out: the one your session is in."),
);

/** What the tools answer. */
const Setup = obj({
	project: described(str(), "The project (or workspace) this is the setup of."),
	script: described(str(), 'The script its new sessions start with; `""`: none, they start with an empty folder.'),
	inheritedFrom: described(
		union([str(), nul()]),
		"The place above whose script it is, while the project has none of its own; `null`: its own, or none.",
	),
	status: described(
		oneOf("none", "building", "ready", "failed"),
		"`building`: it runs now (`read_setup` with `wait` hears the end); `failed`: read `log`, correct it, write it again.",
	),
	seconds: described(int(), "How long it took, or runs already."),
	log: described(str(), "The end of what it printed."),
	note: opt(str()),
});

const told = ({ name, place, from, fromName, script, log, run }: PlaceSetup) => ({
	project: name,
	script,
	inheritedFrom: from === "" || from === place ? null : fromName,
	status: run.status,
	seconds: run.seconds,
	log,
	...(run.older && run.status !== "ready"
		? { note: "Until this version works, new sessions start with what the last one that worked made." }
		: {}),
});

export const AGENT_TOOLS: KindToolsDeclaration = {
	description:
		"Fly Sprites: a sandbox per session at Fly. Read and write the setup script of your project, which prepares them.",
	instructions:
		"Each session that starts in a scratch folder on a Fly Sprites machine gets a sandbox of its own. The setup " +
		"script of its project runs once, in a sandbox apart; the disk it leaves is copied for every new session. It " +
		"runs again when it changes, and when a session starts two days after the last time. Use it for what you would " +
		"otherwise do at each start: tools, the repository, its packages. When the person asks to set a project up, " +
		"write the script, wait for its end with `read_setup({ machine, wait: true })`, and correct it until it is " +
		"`ready`: nothing else tells them that it fails.\n" +
		"- It runs with `bash -eo pipefail`, as the user `sprite` (with `sudo`), in an empty folder which becomes each " +
		"session's own: `git clone <url> repo` there is `repo` in the session. It may take 15 minutes.\n" +
		"- Node, Python, Go, Ruby and mise are there. `mise use -g node@<version>` changes a version for every command.\n" +
		"- Only the disk is kept, no running program. Sessions already open stay as they are.\n" +
		"- Never put a secret in it, nor write one to the disk: every session's sandbox gets a copy, and people read the " +
		"script.\n" +
		"- A private repository of GitHub needs a connector at Fly, which adds the token to what the sandbox sends. Start " +
		"the script with:\n" +
		'  `gateway=$(sprite-env connectors list | jq -er \'.connections[] | select(.base_api_url == "https://github.com") ' +
		"| .gateway_base_url')`\n" +
		'  `git config --global "url.$gateway/.insteadOf" https://github.com/`\n' +
		"  Then clone and push `https://github.com/…` as usual. It fails there when there is no connector: a person makes " +
		"one, as the plugin's README says. Never ask for the token.\n" +
		"- New sessions start there by themselves once the project's Session defaults have the location " +
		'`{ kind: "scratch", machine }` (`api("pi__sessions__defaults")`).\n' +
		"- Writing needs Admin in the project, as its Session defaults do: ask the person once with " +
		`\`${agentTool(Workspace.name, "ask-elevation")}\`, saying why, and give it up when the project is set up.\n` +
		"- Only a person gives the machine its access to Fly, in its Settings.",
	tools: () => [read(), write(), rebuild()],
};

function read() {
	return defineTool({
		name: "read-setup",
		description:
			"Reads the setup script your project's new sessions start with, and how it last ran. `wait: true` answers once " +
			"it ended, or still `building` after a minute and a half: call it again.",
		parameters: obj({ machine: Machine, project: Project, wait: opt(bool()) }),
		structuredOutputSchema: Setup,
		replay: "safe",
		execute: async ({ machine, project = "", wait = false }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const sprites = await getThingWith(FlySprites, machine, "prepare", ctx);
					return told(await sprites.readSetup({ place: project, wait }, ctx));
				}, context),
			),
	});
}

function write() {
	return defineTool({
		name: "write-setup",
		description:
			"Writes the whole setup script of your project and runs it in a sandbox apart: read its end with " +
			'`read_setup({ machine, wait: true })`. `""` removes it: new sessions then start with that of a place above, or ' +
			"with an empty folder.",
		parameters: obj({ machine: Machine, project: Project, script: str({ max: 64 * 1024 }) }),
		structuredOutputSchema: Setup,
		// The same script again starts nothing twice.
		replay: "safe",
		execute: async ({ machine, project = "", script }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const sprites = await getThingWith(FlySprites, machine, "prepare", ctx);
					await sprites.writeSetup({ place: project, script }, ctx);
					return told(await sprites.readSetup({ place: project, wait: false }, ctx));
				}, context),
			),
	});
}

function rebuild() {
	return defineTool({
		name: "rebuild-setup",
		description:
			"Runs your project's own setup script again as it is, for newer packages or a newer repository than it has.",
		parameters: obj({ machine: Machine, project: Project }),
		structuredOutputSchema: Setup,
		execute: async ({ machine, project = "" }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const sprites = await getThingWith(FlySprites, machine, "prepare", ctx);
					await sprites.rebuildSetup({ place: project }, ctx);
					return told(await sprites.readSetup({ place: project, wait: false }, ctx));
				}, context),
			),
	});
}
