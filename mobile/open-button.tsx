// The drawer's button, over the top corner of the chat on the side the drawer comes from. It takes no room of the chat's.

import { IconButton } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import styles from "./drawer.module.css";
import { messages } from "./messages.ts";
import { DrawerIcon } from "./overview-step.tsx";

export function OpenButton({
	unseen,
	inRow,
	onOpen,
}: {
	readonly unseen: boolean;
	/** In the row of Pi's terminal switcher, rather than over a terminal's output. */
	readonly inRow: boolean;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.corner} data-in-row={inRow ? "" : undefined}>
			<IconButton
				aria-haspopup="dialog"
				aria-label={t(unseen ? "openSessionNew" : "openSession")}
				className={styles.open}
				data-session-drawer-open=""
				hierarchy="tertiary"
				onClick={onOpen}
			>
				<DrawerIcon />
				{unseen ? <span aria-hidden="true" className={styles.unseen} data-session-drawer-unseen="" /> : null}
			</IconButton>
		</div>
	);
}
