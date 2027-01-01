// The swipes over a session's view, toward the end or the start, the view following the finger where it gives way to
// another.
//
// Pi's own swipe over a view opens the sidebar, and it listens before anything in the page can. But it leaves alone a
// touch on what handles its own drags, which it tells by `touch-action: none` as the touch starts: the area says so for
// that moment only (`pointerdown` comes right before `touchstart`), so the browser scrolls as ever. Without a swipe toward
// the end here, Pi's is left to work.

import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** Where the phone's own gestures start, as in Pi's swipes. */
const EDGE = 48;
/** How far a finger goes before its direction is told, and how steep a swipe may be. */
const DECIDE = 6;
const STEEPEST = Math.tan((35 * Math.PI) / 180);
/** A finger held this long (ms) before it moves selects text, as Pi's terminal has it too. */
const HELD = 350;
/** A release counts past this part of the width, or faster than this (px/ms) lately. */
const PART = 0.35;
const FLING = 0.3;
const LATELY = 100;

const OWN_DRAG = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

type Sample = { readonly x: number; readonly t: number };
type Toward = "end" | "start";
type Start = {
	readonly id: number;
	readonly x: number;
	readonly y: number;
	readonly t: number;
	readonly target: Element;
};

export type Swipes = {
	readonly area: RefObject<HTMLElement | null>;
	readonly enabled: boolean;
	/** Over Pi's terminal, which takes every touch for its scrolling, up and down only: a swipe is free there. */
	readonly terminal: boolean;
	/** Each only where there is something to do. */
	readonly onEnd?: (() => void) | undefined;
	readonly onStart?: (() => void) | undefined;
	/** Which way the view follows the finger. */
	readonly follows: Toward | undefined;
};

export function useSwipes({ area, enabled, terminal, ...rest }: Swipes): void {
	const latest = useRef(rest);
	useLayoutEffect(() => {
		latest.current = rest;
	});
	useEffect(() => {
		const element = area.current;
		if (!enabled || element === null) return;
		const sign = getComputedStyle(element).direction === "rtl" ? -1 : 1;
		let start: Start | undefined;
		let taken: { readonly toward: Toward; readonly samples: Sample[] } | undefined;

		const follow = (by: number | undefined) => {
			const view = element.firstElementChild;
			if (!(view instanceof HTMLElement)) return;
			if (by === undefined) {
				view.style.removeProperty("transform");
				element.style.removeProperty("overflow");
			} else {
				view.style.transform = `translateX(${by * sign}px)`;
				element.style.overflow = "clip";
			}
		};
		const forget = () => {
			element.style.removeProperty("touch-action");
			if (taken !== undefined) follow(undefined);
			start = undefined;
			taken = undefined;
		};
		/** Whether a touch that went `along` may be a swipe; it is the page's otherwise, for good. */
		const takes = (from: Start, event: TouchEvent, along: number, across: number): boolean => {
			const toward = along > 0 ? "end" : "start";
			const left = sign === 1 ? from.x : window.innerWidth - from.x;
			return (
				event.cancelable &&
				(toward === "end"
					? latest.current.onEnd !== undefined && left >= EDGE
					: latest.current.onStart !== undefined && window.innerWidth - left >= EDGE) &&
				across <= Math.abs(along) * STEEPEST &&
				event.timeStamp - from.t < HELD &&
				document.getSelection()?.isCollapsed !== false &&
				// A terminal puts its own field under the finger.
				(terminal || from.target.closest(OWN_DRAG) === null) &&
				!dragsItself(from.target, element, toward, terminal)
			);
		};
		const pressed = (event: PointerEvent) => {
			if (event.pointerType === "touch" && latest.current.onEnd !== undefined) element.style.touchAction = "none";
		};
		const started = (event: TouchEvent) => {
			forget();
			const touch = event.touches[0];
			if (event.touches.length > 1 || touch === undefined || !(event.target instanceof Element)) return;
			start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, t: event.timeStamp, target: event.target };
		};
		const moved = (event: TouchEvent) => {
			const touch = [...event.changedTouches].find((each) => each.identifier === start?.id);
			if (start === undefined || touch === undefined) return;
			const along = (touch.clientX - start.x) * sign;
			if (taken === undefined) {
				const across = Math.abs(touch.clientY - start.y);
				if (Math.hypot(along, across) < DECIDE) return;
				if (!takes(start, event, along, across)) return forget();
				taken = { toward: along > 0 ? "end" : "start", samples: [] };
			}
			event.preventDefault();
			const by = taken.toward === "end" ? along : -along;
			taken.samples.push({ x: by, t: event.timeStamp });
			if (latest.current.follows === taken.toward) follow(Math.max(0, by) * (taken.toward === "end" ? 1 : -1));
		};
		const ended = (event: TouchEvent) => {
			if (![...event.changedTouches].some((each) => each.identifier === start?.id)) return;
			const swipe = taken;
			forget();
			if (event.type !== "touchend" || swipe === undefined || !settles(swipe.samples, event.timeStamp)) return;
			if (swipe.toward === "end") latest.current.onEnd?.();
			else latest.current.onStart?.();
		};

		const passive = { capture: true, passive: true };
		const blocking = { capture: true, passive: false };
		element.addEventListener("pointerdown", pressed, passive);
		element.addEventListener("touchstart", started, passive);
		element.addEventListener("touchmove", moved, blocking);
		element.addEventListener("touchend", ended, passive);
		element.addEventListener("touchcancel", ended, passive);
		return () => {
			forget();
			element.removeEventListener("pointerdown", pressed, passive);
			element.removeEventListener("touchstart", started, passive);
			element.removeEventListener("touchmove", moved, blocking);
			element.removeEventListener("touchend", ended, passive);
			element.removeEventListener("touchcancel", ended, passive);
		};
	}, [area, enabled, terminal]);
}

/** Whether a drag that went through `samples` and was released at `now` is a swipe, rather than one taken back. */
export function settles(samples: readonly Sample[], now: number, width = window.innerWidth): boolean {
	const last = samples.at(-1);
	const first = samples.find((sample) => now - sample.t <= LATELY);
	if (last === undefined) return false;
	const speed = first === undefined || last.t <= first.t ? 0 : (last.x - first.x) / (last.t - first.t);
	return Math.abs(speed) > FLING ? speed > 0 : last.x > width * PART;
}

/** Whether something between `target` and `area` takes the drag, as a table that can still scroll that way. */
function dragsItself(target: Element, area: Element, toward: Toward, terminal: boolean): boolean {
	for (let each: Element | null = target; each !== null && each !== area; each = each.parentElement) {
		const { overflowX, touchAction } = getComputedStyle(each);
		if (touchAction === "none" && !terminal) return true;
		if (overflowX !== "auto" && overflowX !== "scroll") continue;
		const room = each.scrollWidth - each.clientWidth;
		const offset = Math.abs(each.scrollLeft);
		if (toward === "end" ? offset > 0.5 : offset < room - 0.5) return true;
	}
	return false;
}
