// Presses taken before the element focused and before Pi.

import { useEffect, useRef } from "react";

/**
 * Asks `take` about each press before anything else sees it; one it takes goes no further. The listener stays the same
 * while the keys change, so what was mounted first is asked first.
 */
export function useKeysFirst(take: (event: KeyboardEvent) => boolean): void {
	const latest = useRef(take);
	useEffect(() => {
		latest.current = take;
	});
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			// One the plugin makes (a menu's arrow, a terminal's Ctrl+B) isn't trusted.
			if (!event.isTrusted || event.isComposing || !latest.current(event)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		window.addEventListener("keydown", pressed, { capture: true });
		return () => window.removeEventListener("keydown", pressed, { capture: true });
	}, []);
}
