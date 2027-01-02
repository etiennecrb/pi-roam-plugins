// Makes an icon of any image file the browser can show: scaled to fit a square, its transparency kept.

import { UPLOAD_MAX } from "./project-uploads.ts";

/** `file` as a small data URL; `undefined` where it is no image the browser reads. */
export async function shrinkImage(file: File): Promise<string | undefined> {
	const address = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = address;
		await image.decode();
		// An SVG may name no size of its own.
		const [width, height] = [image.naturalWidth || 1, image.naturalHeight || 1];
		// Icons show at 20 px at most: 96 is sharp on any screen, and a busy photo takes the next size down.
		for (const size of [96, 64, 48, 32]) {
			const canvas = document.createElement("canvas");
			canvas.width = size;
			canvas.height = size;
			const context = canvas.getContext("2d");
			if (context === null) return undefined;
			const scale = size / Math.max(width, height);
			const [w, h] = [width * scale, height * scale];
			context.imageSmoothingQuality = "high";
			context.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
			// A browser that writes no WebP answers a PNG.
			const data = canvas.toDataURL("image/webp", 0.9);
			if (data.length <= UPLOAD_MAX) return data;
		}
		return undefined;
	} catch {
		return undefined;
	} finally {
		URL.revokeObjectURL(address);
	}
}
