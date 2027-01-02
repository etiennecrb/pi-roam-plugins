// What a project's icon is, as one short text: `bot:violet` (a glyph and its colour), `emoji:🚀`, `image:pi`,
// `upload:<id>` (the person's own image, `project-uploads.ts`), or `monogram:blue` (its initials). Each person picks
// theirs, and their Pi keeps it (`ProjectIconMark`); unset, it is the initials in a colour made from the name.

/** Tailwind's 600 (light) and 400 (dark) of the colours T3 Code offers for a project. */
export const COLORS: ReadonlyMap<string, string> = new Map([
	["gray", "light-dark(#4a5565, #99a1af)"],
	["red", "light-dark(#e7000b, #ff6467)"],
	["orange", "light-dark(#f54900, #ff8904)"],
	["amber", "light-dark(#e17100, #ffb900)"],
	["lime", "light-dark(#5ea500, #9ae600)"],
	["emerald", "light-dark(#009966, #00d492)"],
	["cyan", "light-dark(#0092b8, #00d3f2)"],
	["blue", "light-dark(#155dfc, #51a2ff)"],
	["violet", "light-dark(#7f22fe, #a684ff)"],
	["fuchsia", "light-dark(#c800de, #ed6aff)"],
	["rose", "light-dark(#ec003f, #ff637e)"],
]);

const PI_LOGO = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="120 120 560 560"><path fill="#F09082" d="M165.29 165.29H517.36V400H400V282.65H165.29Z"/><path fill="#4D9ABF" d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z"/><path fill="#F1BE58" d="M517.36 400H634.72V634.72H517.36Z"/></svg>',
)}`;

export const IMAGES: ReadonlyMap<string, string> = new Map([["pi", PI_LOGO]]);

export type Look =
	| { readonly kind: "glyph"; readonly glyph: string; readonly color: string }
	| { readonly kind: "emoji"; readonly emoji: string }
	| { readonly kind: "image"; readonly image: string }
	| { readonly kind: "upload"; readonly id: string }
	| { readonly kind: "monogram"; readonly color: string };

/** The look `icon` names; its name's initials where it names none that is known. */
export function lookOf(icon: string, name: string): Look {
	return parse(icon) ?? { kind: "monogram", color: colorOf(name) };
}

function parse(icon: string): Look | undefined {
	const cut = icon.indexOf(":");
	const [what, value] = [icon.slice(0, cut), icon.slice(cut + 1)];
	if (cut < 1 || value === "") return undefined;
	if (what === "emoji") return { kind: "emoji", emoji: value };
	// Lucide has an "image" and an "upload" of its own: with a colour, it is that one.
	if (!COLORS.has(value)) {
		if (what === "image") return IMAGES.has(value) ? { kind: "image", image: value } : undefined;
		return what === "upload" ? { kind: "upload", id: value } : undefined;
	}
	if (what === "monogram") return { kind: "monogram", color: value };
	return /^[a-z0-9-]+$/.test(what) ? { kind: "glyph", glyph: what, color: value } : undefined;
}

/** `look` as it is stored. */
export function iconOf(look: Look): string {
	switch (look.kind) {
		case "glyph":
			return `${look.glyph}:${look.color}`;
		case "emoji":
			return `emoji:${look.emoji}`;
		case "image":
			return `image:${look.image}`;
		case "upload":
			return `upload:${look.id}`;
		case "monogram":
			return `monogram:${look.color}`;
	}
}

/** The first emoji in `text`, whole; none where it has none. */
export function emojiIn(text: string): string | undefined {
	for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text))
		if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment) && segment.length <= 32) return segment;
	return undefined;
}

/** Two letters of a name: its first word's first and its last word's first, or one word's first and last. */
export function monogramOf(name: string): string {
	const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
	const first = words[0];
	if (first === undefined) return "PR";
	const second = words.length > 1 ? words.at(-1)?.at(0) : first.at(-1);
	return `${first.at(0) ?? ""}${second ?? ""}`.toUpperCase();
}

export function colorOf(name: string): string {
	const colors = [...COLORS.keys()];
	let index = 0;
	for (const glyph of name.trim().toLowerCase()) index = (index * 31 + (glyph.codePointAt(0) ?? 0)) % colors.length;
	return colors[index] ?? "blue";
}
