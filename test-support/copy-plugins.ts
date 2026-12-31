// A copy of this repository that loads `plugins` alone, for a test server: without what npm installed, as a build takes no
// file of Pi Roam's from inside the plugins' own root. The other plugins' files come along, as one may import their
// contracts.

import { cp, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import manifest from "../package.json" with { type: "json" };

const ROOT = join(import.meta.dirname, "..");
const PLUGINS: readonly string[] = manifest.workspaces;

/** The folder to give `openPage({ plugins: [folder] })`. */
export async function copyPlugins(plugins: readonly string[]): Promise<string> {
	const root = join(await mkdtemp(join(tmpdir(), "pi-plugins-")), "plugins");
	const copy = (plugin: string, to: string) => {
		const from = join(ROOT, plugin);
		return cp(from, to, {
			recursive: true,
			filter: (path) => !/^(node_modules|test)$/.test(path.slice(from.length + 1).split(sep)[0] ?? ""),
		});
	};
	await mkdir(root);
	await writeFile(join(root, "package.json"), JSON.stringify({ type: "module", chord: { plugins } }));
	for (const plugin of PLUGINS) await copy(plugin, join(root, plugin));
	return root;
}
