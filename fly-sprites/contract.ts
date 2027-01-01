// The Fly Sprites machine: one for a project, and a sandbox of its own for each session that starts there. People give it
// access to Fly: a make hands over a finished sign-in, never a token, and nothing answers one.

import {
	arr,
	bool,
	bytes,
	editor,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	Server,
	type Static,
	str,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import { Machine, MachineId } from "@earendil-works/pi-roam/v1/environments";
import { messages } from "./messages.ts";
import { flySpritesPlugin } from "./plugin.ts";

/** A session's id, as its sandbox's name. */
const BoxName = str({ pattern: "^[A-Za-z0-9_-]{1,64}$" });

/**
 * A sandbox as Settings lists it: its session, and why it is there: for that session, or, that one gone, for another
 * that works in it (`shared`).
 */
export const SpriteRow = obj({ box: BoxName, why: oneOf("session", "shared") });
export type SpriteRow = Static<typeof SpriteRow>;

/** As Claude Code takes one from a file. */
const Script = str({ max: 64 * 1024 });

/**
 * How a setup script stands: no run yet to speak of (`none`), being run, or how its last run ended. `older`: until it
 * works, new sessions start with what an earlier version made.
 */
export const SetupRun = obj({
	status: oneOf("none", "building", "ready", "failed"),
	startedAt: int(),
	seconds: int(),
	older: bool(),
});
export type SetupRun = Static<typeof SetupRun>;

/** That place `place` has a setup script: what it says is for those who may see the place (`readSetup`). */
export const SetupRow = obj({ place: str(), run: SetupRun });
export type SetupRow = Static<typeof SetupRow>;

/** `expires`: when its access to Fly ends (`0`: never). */
export const SpritesSetup = obj({ expires: int(), setups: arr(SetupRow), sprites: arr(SpriteRow) });
export type SpritesSetup = Static<typeof SpritesSetup>;

/**
 * The script new sessions in a place start with: that place, by id and name, and the place whose script it is, its own or
 * the nearest above it (`""`: none has one). `log`: the end of what it printed last.
 */
export const PlaceSetup = obj({
	place: str(),
	name: str(),
	from: str(),
	fromName: str(),
	script: str(),
	log: str(),
	run: SetupRun,
});
export type PlaceSetup = Static<typeof PlaceSetup>;

/**
 * A place, by id; `""`: the one the caller looks from, which for an agent is the one its session is in. Reading needs a
 * role there, but for that one; writing what a person needs Editor for there, and an agent Admin, as for everything
 * that changes what comes down to other sessions.
 */
const In = { place: str({ max: 200 }) };

export const FlySprites = flySpritesPlugin.thing("machine", {
	implements: Machine,
	// 2: a template per place. 3: setup scripts in place of templates, for agents to write too.
	version: 3,
	make: { atLeast: editor, for: "people" },
	state: { setup: SpritesSetup },
	methods: {
		renew: method(obj({ attempt: AttemptId }), nul()),
		/** Answers once no run is under way, or after a minute and a half, with `wait`. */
		readSetup: method(obj({ ...In, wait: bool() }), PlaceSetup),
		/** Runs it too, unless it is the same and works. `""`: the place has none of its own. */
		writeSetup: method(obj({ ...In, script: Script }), nul()),
		/** Runs the place's own script again, as for newer packages. */
		rebuildSetup: method(obj(In), nul()),
	},
	ticks: {
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: ["setup", "renew", "readSetup", "writeSetup", "rebuildSetup"],
			atLeast: editor,
		},
		// The machine may be far above the agents' project: what counts is their role there, which each call checks (`In`).
		prepare: {
			label: messages.message("tickPrepare"),
			for: "agents",
			gives: ["readSetup", "writeSetup", "rebuildSetup"],
			atLeast: viewer,
		},
	},
	input: obj({ attempt: AttemptId }),
});

export type FlySpritesId = IdOf<typeof FlySprites>;
export const FlySpritesId = str<FlySpritesId>({ min: 1, max: 200 });

/** The sign-in flow that asks for the token. */
export const SPRITES_FLOW = flowOf(FlySprites);

const At = { workspace: WorkspaceId, machine: MachineId };

/** Which sandbox a session's agents reach by a folder, and where the machine keeps uploads: what their worker can't know. */
export const Where = flySpritesPlugin.remote("where", {
	version: 1,
	params: At,
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** The sandbox that has `folder` (`""`: none), and when a connection to it may end (`ParkingOptions`). */
		box: method(obj({ folder: str() }), obj({ box: str(), idleMs: int({ min: 1 }), programIdleMs: int({ min: 1 }) })),
		uploads: method(undefined, str()),
	},
});

/** One connection of a session's worker to a sandbox: bytes both ways, so that no worker holds what opens one. */
export const Channel = flySpritesPlugin.remote("channel", {
	version: 1,
	params: { ...At, box: BoxName, token: str({ pattern: "^[a-f0-9]{32}$" }) },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** The daemon's next bytes; none once it ended. */
		read: method(undefined, bytes()),
		write: method(obj({ chunk: bytes({ max: 262_144 }) })),
	},
});
