// The way to Pi's command menu on a phone, where no key opens it: the sidebar's own search only filters sessions. A
// computer has Cmd+K.

import { Drawer } from "@earendil-works/elanor-react";
import { useMessages, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { CommandMenuButton } from "@earendil-works/pi-roam/v1/web/commands";
import { useRef } from "react";
import { messages } from "./messages.ts";
import styles from "./sidebar.module.css";

/** The row below the head, in a phone's drawer alone. Pi's button draws nothing while its commands plugin is off. */
export function CommandMenuRow() {
	const { t } = useMessages(messages);
	const close = useRef<HTMLButtonElement>(null);
	if (!useNarrowViewport()) return null;
	return (
		<div className={styles.commandMenu} data-t3-command-menu="">
			{/* A view in the rail isn't given the drawer's close: the drawer's own button, unseen, is pressed for it. The
			    drawer has to close first, as the menu would close along with it. */}
			<Drawer.Close hidden ref={close} />
			<CommandMenuButton onPress={() => close.current?.click()}>{t("commandMenu")}</CommandMenuButton>
		</div>
	);
}
