// Whether the top bar is hidden: only where nothing is lost with it.

import type { TitleBarViewProps } from "@earendil-works/pi-roam/v1/web/chrome";
import { RailOpenItem } from "@earendil-works/pi-roam/v1/web/coding";

/**
 * Whether to hide the bar `model` describes: on a phone, while the one thing in it is the button of the coding app's
 * sidebar, which a swipe opens too, and which leads everywhere else. Without that button the bar is the page's one way
 * Home, and with more in it, another plugin's. `hosted`: in the Radius shell or a desktop app, whose own controls lie over
 * the bar's room and would cover the page.
 */
export function isHidden({ form, items }: Pick<TitleBarViewProps, "form" | "items">, hosted: boolean): boolean {
	return form === "phone" && !hosted && items.length > 0 && items.every((item) => item.id === RailOpenItem);
}
