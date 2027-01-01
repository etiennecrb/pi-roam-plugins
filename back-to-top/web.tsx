// The arrow under each finished answer, in Pi's own row there, before Copy.

import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ArrowUpwardIcon,
	Components,
	componentOf,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { AnswerFoot, type AnswerFootProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { glideToTop } from "./glide.ts";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(Components, [componentOf(AnswerFoot, FootWithArrow, { replaces: true })]);
});

/** Pi's row, the arrow beside Copy, where the row gives it the size and the look of its buttons. */
function FootWithArrow(props: AnswerFootProps) {
	const { BuiltIn, copy } = props;
	return (
		<BuiltIn
			{...props}
			copy={
				<>
					<BackToTop />
					{copy}
				</>
			}
		/>
	);
}

/** As Pi's own buttons there, a press leaves the focus in the composer: on a phone, the keyboard stays as it is. */
const keepFocus = (event: { preventDefault(): void }): void => event.preventDefault();

function BackToTop() {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	return (
		<Tooltip.Root disabled={narrow}>
			<Tooltip.Trigger
				render={
					<IconButton
						aria-label={t("backToTop")}
						className={styles.arrow}
						data-back-to-top=""
						onClick={(event) => glideToTop(event.currentTarget)}
						onMouseDown={keepFocus}
						onPointerDown={keepFocus}
					>
						<ArrowUpwardIcon />
					</IconButton>
				}
			/>
			<Tooltip.Portal>
				<Tooltip.Positioner>
					<Tooltip.Popup>{t("backToTop")}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
