// The plugin's texts, in English and French.

import { kbdPlugin } from "./plugin.ts";

export const messages = kbdPlugin.messages({
	en: {
		focusSidebar: "Focus the sidebar",
		leaveSidebar: "Leave the sidebar",
		nextRow: "Next session, from the sidebar",
		previousRow: "Previous session, from the sidebar",
		scrollHalfDown: "Scroll down half a page",
		scrollHalfUp: "Scroll up half a page",
		scrollDown: "Scroll down a few lines",
		scrollUp: "Scroll up a few lines",
		scrollTop: "Scroll to the top",
		scrollBottom: "Scroll to the bottom",
		nextChoice: "Next choice in an open menu",
		previousChoice: "Previous choice in an open menu",
		prefix: "Prefix of two-step shortcuts, also from a terminal",
	},
	fr: {
		focusSidebar: "Aller à la barre latérale",
		leaveSidebar: "Quitter la barre latérale",
		nextRow: "Session suivante, depuis la barre latérale",
		previousRow: "Session précédente, depuis la barre latérale",
		scrollHalfDown: "Défiler d’une demi-page vers le bas",
		scrollHalfUp: "Défiler d’une demi-page vers le haut",
		scrollDown: "Défiler de quelques lignes vers le bas",
		scrollUp: "Défiler de quelques lignes vers le haut",
		scrollTop: "Aller tout en haut",
		scrollBottom: "Aller tout en bas",
		nextChoice: "Choix suivant dans un menu ouvert",
		previousChoice: "Choix précédent dans un menu ouvert",
		prefix: "Préfixe des raccourcis en deux temps, aussi depuis un terminal",
	},
});
