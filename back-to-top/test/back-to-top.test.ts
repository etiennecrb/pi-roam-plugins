// The whole app in Chromium: the arrow under an answer, on a desktop and a phone. `npm run test:browser`.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import { copyPlugins } from "../../test-support/copy-plugins.ts";

const LINES = 120;
const long = (answer: number) =>
	Array.from({ length: LINES }, (_, at) => `Line ${at + 1} of answer ${answer}.`).join("\n\n");
const COMPOSER = "[data-composer] [contenteditable]";
/** The last answer's arrow: a second answer has one above it to go too far to. */
const ARROW = ":nth-last-child(1 of [data-row-key]:has([data-back-to-top])) [data-back-to-top]";
const SCROLLER = `document.querySelector("[data-transcript-scroller]")`;
/** Pixels from the top of what the chat shows to the last answer's. */
const TOP = `(document.querySelector('${ARROW}').closest("article").getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top)`;
/** At its place, clear of what Pi fades out at the top (2rem). */
const AT_TOP = `Math.abs(${TOP} - 32) < 2`;
const AT_END = `(() => { const s = ${SCROLLER}; return s.scrollHeight - s.clientHeight - s.scrollTop < 3; })()`;
const TO_END = `(() => { const s = ${SCROLLER}; s.scrollTop = s.scrollHeight; })()`;

it("goes back to the top of an answer, and stays there", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [await copyPlugins(["back-to-top"]), TEST_MODEL_PROVIDER],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
		},
		ctx,
	);
	const { browser, server } = page;
	try {
		const store = await thingsStore(server.host, ctx);
		const provider = await testModelProvider(
			server,
			{ workspace: store.pi, by: page.as, script: [long(1), long(2)] },
			ctx,
		);
		const session = await store.makeWorkspace(
			{
				workspace: store.pi,
				kind: SessionWorkspace.name,
				name: "Chat",
				input: { model: { provider, model: ids.model("faux-1"), thinking: "off" } },
				by: { kind: "person", person: page.as.person },
			},
			ctx,
		);
		await page.open(`/w/${store.pi}/${session}?app=pi.coding.app`);
		for (const answer of [1, 2]) {
			await browser.wait(`document.querySelector("${COMPOSER}") !== null`);
			await browser.type(COMPOSER, `Question ${answer}`);
			await browser.enter();
			await browser.wait(`document.querySelectorAll("[data-back-to-top]").length === ${answer}`);
			await browser.wait(AT_END);
		}

		// In Pi's row, as one of its buttons.
		const [arrow, copy] = await browser.evaluate<{ x: number; y: number; width: number; height: number }[]>(
			`(() => { const arrow = document.querySelector('${ARROW}'); return [arrow, arrow.nextElementSibling].map((e) => e.getBoundingClientRect().toJSON()); })()`,
		);
		assert.ok(arrow && copy);
		assert.deepEqual([arrow.y, arrow.width, arrow.height], [copy.y, copy.width, copy.height]);
		assert.ok(arrow.x + arrow.width <= copy.x, "before Copy");
		await browser.screenshot(`${SHOTS}/back-to-top-desktop.png`);

		await browser.click(ARROW);
		await browser.wait(AT_TOP);
		// Pi's list doesn't take the reader back to its end, and the text being written keeps the focus.
		await delay(500);
		assert.equal(await browser.evaluate(AT_TOP), true);
		assert.equal(await browser.evaluate(`document.activeElement.closest("[data-composer]") !== null`), true);

		// The reader scrolling on the way stays where they took over.
		const moved = await browser.evaluate<number>(`(async () => {
			const frame = () => new Promise((done) => requestAnimationFrame(done));
			${TO_END};
			await new Promise((done) => setTimeout(done, 400));
			document.querySelector('${ARROW}').click();
			await frame();
			await frame();
			const scroller = ${SCROLLER};
			scroller.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 1 }));
			const left = scroller.scrollTop;
			await new Promise((done) => setTimeout(done, 500));
			return Math.abs(scroller.scrollTop - left);
		})()`);
		assert.ok(moved < 1, `went on for ${moved} px`);

		// Without motion, there at once.
		await browser.call("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-reduced-motion", value: "reduce" }],
		});
		await browser.evaluate(TO_END);
		await delay(400);
		assert.equal(
			await browser.evaluate(`(() => { document.querySelector('${ARROW}').click(); return ${AT_TOP}; })()`),
			true,
		);

		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(`document.querySelector('${ARROW}') !== null`);
		await browser.evaluate(TO_END);
		await delay(400);
		await browser.screenshot(`${SHOTS}/back-to-top-phone.png`);
		await browser.click(ARROW);
		await browser.wait(AT_TOP);
	} finally {
		await page.close(ctx);
	}
});
