// The keyboard improvements on the page, each in a file of its own.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { ComposerFocus } from "./composer-focus.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, ComposerFocus);
});
