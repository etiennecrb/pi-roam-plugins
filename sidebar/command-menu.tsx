// A phone's search: Pi's command menu, which finds sessions, commands and messages, and which no key opens there. On a
// computer the sidebar's own search filters the list, and Cmd+K opens the menu.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { CommandMenuButton } from "@earendil-works/pi-roam/v1/web/commands";
import { messages } from "./messages.ts";
import styles from "./sidebar.module.css";

/** The head's search in a phone's drawer, Pi's own button; `close` closes the drawer first, as the menu would close along. */
export function PhoneSearch({ close }: { readonly close: () => void }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.phoneSearch} data-t3-command-menu="">
			<CommandMenuButton onPress={close}>{t("search")}</CommandMenuButton>
		</div>
	);
}
