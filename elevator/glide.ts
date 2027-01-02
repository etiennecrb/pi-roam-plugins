// The way back to an answer's top: a glide as Pi's own to the end, as long and, however long the answer, over one screen
// at most. It asks where the top is at each frame, as what is above may change height on the way (older rows drawn, in a
// browser that doesn't make up for it), and gives way to the reader.

/** What a reader does to scroll by themselves. */
const TAKING_OVER = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** Glides to the top of the answer `button` is under; nothing where it shows already. */
export function glideToTop(button: HTMLElement): void {
	const answer = button.closest("article");
	// Neither the article nor this attribute is in Pi's API. Without the attribute, the browser goes there by itself.
	const scroller = button.closest("[data-transcript-scroller]");
	if (answer === null || scroller === null) {
		answer?.scrollIntoView();
		return;
	}
	const room = Number.parseFloat(getComputedStyle(button).scrollMarginTop) || 0;
	/** How far down the answer's top is from its place: negative above it. */
	const off = () => answer.getBoundingClientRect().top - scroller.getBoundingClientRect().top - room;
	if (off() > -1) return;

	// As a wheel turned up: Pi's list then knows that the reader leaves its end, which it otherwise goes back to as an
	// answer is written, and writes no position of its own meanwhile.
	scroller.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: -1 }));

	const taken = new AbortController();
	for (const type of TAKING_OVER)
		window.addEventListener(type, () => taken.abort(), { capture: true, passive: true, signal: taken.signal });

	const from = Math.max(off(), -scroller.clientHeight);
	const duration = scrollMs(scroller);
	const began = performance.now();
	const step = () => {
		if (taken.signal.aborted || !answer.isConnected) return;
		const done = duration === 0 ? 1 : Math.min(1, (performance.now() - began) / duration);
		scroller.scrollTop += off() - from * (1 - done) ** 3;
		if (done < 1) requestAnimationFrame(step);
		else taken.abort();
	};
	step();
}

/** How long Pi's theme has a scroll take, in milliseconds: 0 for a reader who asks for less motion. */
function scrollMs(element: Element): number {
	const value = getComputedStyle(element).getPropertyValue("--semantic-transition-movement-scroll-duration").trim();
	return (Number.parseFloat(value) || 0) * (value.endsWith("ms") ? 1 : 1000);
}
