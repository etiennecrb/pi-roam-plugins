// Images a person adds for their projects: one personal preference holding them all, each shrunk to an icon first, so
// they follow the person to every device and weigh a few KB. A project's icon names one by its id (`upload:<id>`).

import { arr, obj, str } from "@earendil-works/pi-roam/v1";
import { t3sidebarPlugin } from "./plugin.ts";

/** The longest image kept, as its data URL's text. */
export const UPLOAD_MAX = 16_000;
/** How many a person keeps: all of them go in one message, which carries at most 1 MiB. */
export const UPLOADS_MAX = 40;

export const ProjectUploads = t3sidebarPlugin.preference<{ readonly id: string; readonly data: string }[]>(
	"project-images",
	{
		version: 1,
		schema: arr(
			obj({
				id: str({ min: 1, max: 40, pattern: "^[a-z0-9]+$" }),
				data: str({ max: UPLOAD_MAX, pattern: "^data:image/(webp|png);base64,[A-Za-z0-9+/=]+$" }),
			}),
			{ max: UPLOADS_MAX },
		),
		default: [],
	},
);
