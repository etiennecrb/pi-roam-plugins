// The plugin's texts, in English and French.

import { sessiondrawerPlugin } from "./plugin.ts";

export const messages = sessiondrawerPlugin.messages({
	en: {
		session: "Session",
		openSession: "What this session has",
		openSessionNew: "What this session has: something new",
		back: "Back to the list",
		close: "Close",
		chat: "Chat",
		openViews: "Open",
		closeView: (name: string) => `Close ${name}`,
		new: "New",
		things: "Documents and boards",
		thingsFailed: "Couldn't list them.",
		add: "New…",
		workspace: "Workspace",
		changedFiles: (count: number) => (count === 1 ? "1 file" : `${count} files`),
		commits: (count: number) => (count === 1 ? "1 commit" : `${count} commits`),
		subagents: "Subagents",
	},
	fr: {
		session: "Session",
		openSession: "Contenu de la session",
		openSessionNew: "Contenu de la session : du nouveau",
		back: "Revenir à la liste",
		close: "Fermer",
		chat: "Discussion",
		openViews: "Ouvert",
		closeView: (name: string) => `Fermer ${name}`,
		new: "Nouveau",
		things: "Documents et tableaux",
		thingsFailed: "Impossible de les lister.",
		add: "Nouveau…",
		workspace: "Espace de travail",
		changedFiles: (count: number) => (count < 2 ? `${count} fichier` : `${count} fichiers`),
		commits: (count: number) => (count < 2 ? `${count} commit` : `${count} commits`),
		subagents: "Sous-agents",
	},
});
