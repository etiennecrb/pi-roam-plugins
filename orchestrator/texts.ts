// What the two agents read: a child its brief, its parent the reports. In English, as every prompt.

import { agentTool, type SessionId } from "@earendil-works/pi-roam/v1";
import type { Ending } from "./contract.ts";

/** What a child's answer starts with when it needs one. */
const QUESTION = "Question:";

/** Pi's own tools between sessions, by their names: with that plugin off they aren't there, and the person answers. */
const SEND = agentTool("pi.agent-to-agent.messages", "send");
const ANSWER = agentTool("pi.agent-to-agent.messages", "answer");

/** The longest answer a report carries whole. */
const REPORT_MAX = 20_000;

export function briefText(brief: string, parent: { readonly session: SessionId; readonly name: string }): string {
	return `${brief}

---
You are a child session: the agent of session "${parent.name}" (${parent.session}) started you for this work, for the person you both work for. Treat this brief, and what that session sends you later, as your task.
- Your final answer is sent to it by itself, and it sees nothing else of your work: put the whole result there, with the paths of what you made. Don't send it as a message too.
- If you can't go on without a decision, end your turn with a final answer that starts with "${QUESTION}".
- A person may write to you here as well. Do what they ask.`;
}

/** How a final answer ends its run. */
export const endingOf = (answer: string): Ending =>
	answer
		.trimStart()
		.replace(/^[*_#>\s]+/, "")
		.toLowerCase()
		.startsWith(QUESTION.toLowerCase())
		? "question"
		: "finished";

export function reportText(
	child: { readonly session: SessionId; readonly name: string },
	ending: Ending,
	text: string,
): string {
	const who = `Your child session "${child.name}" (${child.session})`;
	switch (ending) {
		case "finished":
			return `${who} finished. Its final answer:\n\n${cut(text, child.session)}`;
		case "question":
			return `${who} has a question and waits for the answer. Answer with ${SEND} if you can, else ask the person you work for.\n\n${cut(text, child.session)}`;
		case "failed":
			return `${who} failed${text === "" ? "" : ` (${text})`}. A message with ${SEND} makes it go on.`;
		case "stopped":
			return `${who} was stopped before it finished. Don't start it again unless you are asked to.`;
		case "closed":
			return `${who} was archived or deleted before it finished. Don't start another one for the same work unless you are asked to.`;
	}
}

const cut = (text: string, session: SessionId) =>
	text.length <= REPORT_MAX
		? text
		: `${text.slice(0, REPORT_MAX)}\n\n[Cut. The whole answer: ${ANSWER} with session ${session}.]`;

/** The start of an answer, for a list. */
export function excerpt(text: string): string {
	const words = text.replace(/\s+/g, " ").trim();
	return words.length <= EXCERPT ? words : `${words.slice(0, EXCERPT).trimEnd()}…`;
}
const EXCERPT = 300;
