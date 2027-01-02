// A Sprite of the tests' own, on this computer: a disk of its own, seen at the same paths as a real one's, and programs
// that carry its name in `BOX`. One nothing is connected to is frozen, memory and all, as a real one that sleeps; a
// connection thaws it. It needs Linux, and a user who may make namespaces.

import { type ChildProcessByStdio, spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";

/** The program after it sees `$0` as its home, and a `/tmp` of its own. */
const INSIDE = `
mount -t tmpfs none /home
mkdir /home/sprite
mount --bind "$0/home" /home/sprite
mount --bind "$0/tmp" /tmp
cd /home/sprite
exec "$@"`;

/** A program that waits before it does what the real one does. */
export const SLOW = (program: string) => `#!/bin/sh\nsleep 0.2\nexec /usr/bin/${program} "$@"\n`;

export class StandIn {
	/** How often something ran in it, each of which wakes a real one. */
	woken = 0;
	#running = 0;
	#asleep = false;
	readonly name: string;
	readonly #disk: string;

	private constructor(name: string, disk: string) {
		this.name = name;
		this.#disk = disk;
	}

	/** One with an empty disk below `root`, or with a copy of the disk saved at `from`. */
	static async make(root: string, name: string, from?: string): Promise<StandIn> {
		const disk = join(root, name);
		await mkdir(join(disk, "tmp"), { recursive: true });
		if (from === undefined) await mkdir(join(disk, "home"));
		else await cp(from, join(disk, "home"), { recursive: true, verbatimSymlinks: true });
		return new StandIn(name, disk);
	}

	get asleep(): boolean {
		return this.#asleep;
	}

	/** Runs `command` as its user, with `programs` by name before this computer's, and keeps it awake until that ends. */
	run(
		command: readonly string[],
		programs: Readonly<Record<string, string>> = {},
	): ChildProcessByStdio<Writable, Readable, Readable> {
		const bin = join(this.#disk, "home", ".programs");
		mkdirSync(bin, { recursive: true });
		for (const [name, text] of Object.entries(programs)) {
			// At once: another command may be starting the one that is there.
			writeFileSync(join(bin, `${name}.new`), text, { mode: 0o755 });
			renameSync(join(bin, `${name}.new`), join(bin, name));
		}
		const path = `/home/sprite/.local/bin:/home/sprite/.programs:${process.env.PATH}`;
		this.woken++;
		this.#running++;
		this.#asleep = false;
		this.#signal("SIGCONT");
		const child = spawn(
			"unshare",
			["-Urm", "--propagation", "private", "sh", "-ec", INSIDE, this.#disk, ...command],
			{
				// This computer's own git settings are no Sprite's.
				env: { PATH: path, HOME: "/home/sprite", BOX: this.name, GIT_CONFIG_NOSYSTEM: "1" },
				stdio: ["pipe", "pipe", "pipe"],
			},
		);
		child.stdin.on("error", () => {});
		child.once("close", () => {
			this.#running--;
			if (this.#running > 0) return;
			this.#asleep = true;
			this.#signal("SIGSTOP");
		});
		return child;
	}

	/** Keeps its disk as it is now, at `to`. */
	async save(to: string): Promise<void> {
		await cp(join(this.#disk, "home"), to, { recursive: true, verbatimSymlinks: true });
	}

	/** A file of its disk, as its user sees it. */
	path(inside: string): string {
		return join(this.#disk, "home", inside.replace(/^\/home\/sprite\//, ""));
	}

	/** Ends all that runs in it, and its disk. */
	async remove(): Promise<void> {
		this.#signal("SIGKILL");
		await rm(this.#disk, { recursive: true, force: true, maxRetries: 5 });
	}

	#signal(signal: NodeJS.Signals): void {
		for (const pid of this.pids())
			try {
				process.kill(pid, signal);
			} catch {
				// It ended meanwhile.
			}
	}

	/** Every process started in it, by the variable they all carry. */
	pids(): number[] {
		return readdirSync("/proc")
			.filter((entry) => /^\d+$/.test(entry))
			.filter((pid) => {
				try {
					return readFileSync(join("/proc", pid, "environ"), "utf8")
						.split("\0")
						.includes(`BOX=${this.name}`);
				} catch {
					return false;
				}
			})
			.map(Number);
	}
}

export async function eventually(what: string, test: () => boolean | Promise<boolean>, ms = 15_000): Promise<void> {
	for (const end = Date.now() + ms; !(await test()); await new Promise((next) => setTimeout(next, 25)))
		if (Date.now() > end) throw new Error(`never: ${what}`);
}
