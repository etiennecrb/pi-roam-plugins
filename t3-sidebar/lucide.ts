// Lucide's icons (lucide.dev; its licence: LICENSE-lucide). A few come with the page (`project-glyphs.ts`); all of them
// are in `lucide.json`, near 1 MB, which the page fetches once somebody searches it or a project has one of the others.

import { useEffect, useSyncExternalStore } from "react";
import address from "./lucide.json?url";
import { GLYPHS, type Glyph } from "./project-glyphs.ts";

/** Every icon by name, with the words Lucide finds it by. */
export type Lucide = ReadonlyMap<string, { readonly glyph: Glyph; readonly words: string }>;

export type LucideState =
	| { readonly kind: "none" | "loading" | "failed" }
	| { readonly kind: "ready"; readonly icons: Lucide };

let state: LucideState = { kind: "none" };
const listeners = new Set<() => void>();

function become(next: LucideState): void {
	state = next;
	for (const changed of listeners) changed();
}

async function load(): Promise<void> {
	if (state.kind === "loading" || state.kind === "ready") return;
	become({ kind: "loading" });
	try {
		const answer = await fetch(address);
		if (!answer.ok) throw new Error(`lucide.json: ${answer.status}`);
		// The plugin's own file, built with it.
		const icons = (await answer.json()) as Record<string, readonly [Glyph, string]>;
		become({
			kind: "ready",
			icons: new Map(Object.entries(icons).map(([name, [glyph, words]]) => [name, { glyph, words }])),
		});
	} catch {
		// The next use asks again.
		become({ kind: "failed" });
	}
}

const subscribe = (changed: () => void) => {
	listeners.add(changed);
	return () => listeners.delete(changed);
};

/** The full set, loaded while `wanted`. */
export function useLucide(wanted: boolean): LucideState {
	useEffect(() => {
		if (wanted) void load();
	}, [wanted]);
	return useSyncExternalStore(subscribe, () => state);
}

/** Icon `name`'s drawing; `undefined` while it loads, `null` where there is none. */
export function useGlyph(name: string): Glyph | null | undefined {
	const own = GLYPHS.get(name);
	const lucide = useLucide(own === undefined);
	if (own !== undefined) return own;
	if (lucide.kind === "ready") return lucide.icons.get(name)?.glyph ?? null;
	return lucide.kind === "failed" ? null : undefined;
}

/** The names of the icons `query` finds: by name first (its start, then anywhere), then by Lucide's words. */
export function findIcons(icons: Lucide, query: string): readonly string[] {
	const words = query
		.toLowerCase()
		.split(/[\s-]+/)
		.filter((word) => word !== "");
	if (words.length === 0) return [];
	const ranked: [string, number][] = [];
	for (const [name, icon] of icons) {
		const rank = name.startsWith(words.join("-"))
			? 0
			: words.every((word) => name.includes(word))
				? 1
				: words.every((word) => name.includes(word) || icon.words.includes(word))
					? 2
					: undefined;
		if (rank !== undefined) ranked.push([name, rank]);
	}
	return ranked.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([name]) => name);
}
