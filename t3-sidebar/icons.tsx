// The Lucide icons T3 Code draws (ISC, lucide.dev), and its filled status glyphs.

import type { ReactNode } from "react";

type IconProps = { readonly className?: string | undefined };

function stroked(children: ReactNode) {
	return function Icon({ className }: IconProps) {
		return (
			<svg
				aria-hidden="true"
				className={className}
				fill="none"
				focusable="false"
				height="16"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2"
				viewBox="0 0 24 24"
				width="16"
			>
				{children}
			</svg>
		);
	};
}

/** A filled shape with its glyph cut in the sidebar's own colour. */
function filled(glyph: string) {
	return function Icon({ className }: IconProps) {
		return (
			<svg aria-hidden="true" className={className} focusable="false" height="14" viewBox="0 0 24 24" width="14">
				<circle cx="12" cy="12" fill="currentColor" r="10" />
				<path
					d={glyph}
					fill="none"
					stroke="var(--t3-sidebar)"
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeWidth="2.5"
				/>
			</svg>
		);
	};
}

export const DoneIcon = filled("m7.5 12 3 3 6-6");
export const FailedIcon = filled("M12 7v5.5M12 16.5h.01");
export const InputIcon = filled("M9.1 9a3 3 0 0 1 5.82 1c0 2-2.91 3-2.91 3M12 17h.01");

const FOLDER =
	"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z";
export const FolderIcon = stroked(<path d={FOLDER} />);
export const FolderPlusIcon = stroked(<path d={`M12 10v6M9 13h6${FOLDER}`} />);
/** Every workspace at once: four tiles. */
export const EverythingIcon = stroked(
	<>
		<rect height="7" rx="1" width="7" x="3" y="3" />
		<rect height="7" rx="1" width="7" x="14" y="3" />
		<rect height="7" rx="1" width="7" x="14" y="14" />
		<rect height="7" rx="1" width="7" x="3" y="14" />
	</>,
);
export const SearchIcon = stroked(
	<>
		<path d="m21 21-4.34-4.34" />
		<circle cx="11" cy="11" r="8" />
	</>,
);
export const SquarePenIcon = stroked(
	<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />,
);
export const ListFilterIcon = stroked(<path d="M2 5h20M6 12h12M9 19h6" />);
export const ChevronDownIcon = stroked(<path d="m6 9 6 6 6-6" />);
export const CheckIcon = stroked(<path d="M20 6 9 17l-5-5" />);
export const XIcon = stroked(<path d="M18 6 6 18M6 6l12 12" />);
export const PinIcon = stroked(
	<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />,
);
export const PinOffIcon = stroked(
	<path d="M12 17v5M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89M2 2l20 20M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" />,
);
export const AlarmClockIcon = stroked(
	<>
		<circle cx="12" cy="13" r="8" />
		<path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3M6.38 18.7 4 21M17.64 18.67 20 21" />
	</>,
);
export const AlarmClockOffIcon = stroked(
	<path d="M6.87 6.87a8 8 0 1 0 11.26 11.26M19.9 14.25a8 8 0 0 0-9.15-9.15M22 6l-3-3M6.26 18.67 4 21M2 2l20 20M4 4 2 6" />,
);
export const UndoIcon = stroked(<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />);
export const SettingsIcon = stroked(
	<>
		<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
		<circle cx="12" cy="12" r="3" />
	</>,
);
export const WorkingIcon = stroked(<circle cx="12" cy="12" r="10" strokeDasharray="3.9 3.95" />);
export const ScratchIcon = stroked(
	<path d="M14 3h2M16 19h-2M2 12v-2M2 16v5.286a.71.71 0 0 0 1.212.502l1.149-1.149M20 19a2 2 0 0 0 2-2v-1M22 10v2M22 6V5a2 2 0 0 0-2-2M4 3a2 2 0 0 0-2 2v1M8 19h2M8 3h2" />,
);
export const ImagePlusIcon = stroked(
	<>
		<path d="M16 5h6M19 2v6M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
		<circle cx="9" cy="9" r="2" />
	</>,
);
