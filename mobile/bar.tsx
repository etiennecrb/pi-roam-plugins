// The window's top bar (`TitleBarView`): Pi's own, but for a phone in the coding app, where it is hidden. The page's
// title and the sidebar's button stay for a screen reader and a keyboard, and what goes wrong shows over the page.

import { useRegistry } from "@earendil-works/pi-roam/v1/web";
import { HostKeepsSignIn, type TitleBarViewProps } from "@earendil-works/pi-roam/v1/web/chrome";
import styles from "./bar.module.css";
import { isHidden } from "./hidden.ts";

export function PhoneBar(model: TitleBarViewProps) {
	const { BuiltIn, connection, items, plugins, title } = model;
	// Every host contributes it, and a browser's tab has none.
	const hosted = useRegistry(HostKeepsSignIn) === true;
	if (!isHidden(model, hosted)) return <BuiltIn {...model} />;
	return (
		<>
			<div className={styles.bar} data-phone-bar="">
				{items.map(({ id, node }) => (
					<span key={id}>{node}</span>
				))}
				{title}
			</div>
			{/* Always there, as Pi's live regions say a change only if they were there before it. */}
			<div className={styles.trouble} data-phone-trouble="">
				{connection}
				{plugins}
			</div>
		</>
	);
}
