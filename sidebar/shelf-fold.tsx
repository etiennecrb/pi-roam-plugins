// A shelf at the list's bottom: its name, how many it holds, and the rows its caller shows, folded or not.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import styles from "./sidebar.module.css";
import type { OpenShelves } from "./web-plugin.ts";

export function ShelfFold({
	name,
	count,
	open,
	onToggle,
	children,
}: {
	readonly name: keyof OpenShelves;
	readonly count: number | string;
	readonly open: boolean;
	readonly onToggle: () => void;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	return (
		<section data-t3-fold={name}>
			<button aria-expanded={open} className={styles.shelf} onClick={onToggle} type="button">
				<span className={styles.truncate}>{t(name)}</span>
				<span className={styles.count}>{count}</span>
				<ChevronDownIcon />
			</button>
			{children}
		</section>
	);
}
