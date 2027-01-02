// What Pi's page runs in its head while signed out (`PageHeadScripts`), where no plugin's page code runs: it asks for a
// sign-in, keeps it where Pi keeps every sign-in, and loads the page again. Plain script, for whoever reaches the page.

import { SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";

/** Kept in the tab once it was signed in here. */
export const DONE = "etiennecrb.cloudflare-access.done";

/** The script, asking the provider's `path`. */
export function signedOutScript(path: string): string {
	return `(() => {
	// In a frame it is another's page, such as Radius's, which signs in its own way.
	if (window.top !== window) return;
	// Signed in by this once already and signed out again: by a press of Sign out, or a sign-in the server ended. Left so
	// until the next tab, or the app's next start, and never a loop.
	if (sessionStorage.getItem(${JSON.stringify(DONE)}) !== null) return;
	const page = document.documentElement;
	// Nothing flashes: "You're signed out" would show for the time of one request.
	page.style.visibility = "hidden";
	fetch(${JSON.stringify(path)}, { method: "POST", signal: AbortSignal.timeout(10000) })
		.then((response) => (response.ok ? response.json() : undefined))
		.then((answer) => {
			if (typeof answer?.token !== "string") throw new Error("not signed in");
			sessionStorage.setItem(${JSON.stringify(DONE)}, "");
			localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, answer.token);
			location.reload();
		})
		.catch(() => page.style.removeProperty("visibility"));
})();`;
}
