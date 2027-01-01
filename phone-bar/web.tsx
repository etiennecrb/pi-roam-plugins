// The window's top bar (`TitleBarView`): Pi's own, but for a phone in the coding app, where it is hidden. The page's
// title and the sidebar's button stay for a screen reader and a keyboard, and what goes wrong shows over the page.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { HostKeepsSignIn, TitleBarView, type TitleBarViewProps } from "@earendil-works/pi-roam/v1/web/chrome";
import { isHidden } from "./hidden.ts";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	self.contribute(Components, [componentOf(TitleBarView, PhoneBar, { replaces: true })]);
});

function PhoneBar(model: TitleBarViewProps) {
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
