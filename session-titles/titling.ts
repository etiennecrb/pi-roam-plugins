// Titling a session: when a run of its main conversation answered and the session is still called by its first message,
// the conversation's own model is asked for a title, and the session renamed as its agents (their Rename decides).
//
// A name anyone chose differs from the first message, so it stays; it is compared again right before the rename. The hook
// observes the run's end: nothing waits for it, and the conversation shows nothing of it but its spend. A failed
// request, or a conversation without a topic yet, is tried again at the next answer, `TRIES` times in all.

import { type Context, type SessionId, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	defineDoc,
	defineExtension,
	type EntryRecord,
	type Extension,
	GenerationTask,
	type Harness,
	hook,
	type RunEndApi,
	recordUsage,
} from "@earendil-works/pi-roam/v1/worker";
import { sessionTitlesPlugin } from "./plugin.ts";
import { firstMessageName, type Said, TITLE_PROMPT, titleFrom, titleRequest } from "./title.ts";

/** What titling reads and tells outside itself. */
export type TitlingHost = {
	session(): SessionId;
	/** The session's main conversation, once known. */
	main(): ConversationKey | undefined;
	/** The session's Durable harness (`undefined`: not open, or closing). */
	harness(): Harness | undefined;
	/** Whether a title is being asked for. */
	busy(now: boolean): void;
};

/** How many times a session's title is asked for. */
export const TRIES = 3;

/** How long one request may take. */
const TIMEOUT_MS = 60_000;

/** Room for the title, and for the thoughts of a model that always thinks. */
const MAX_TOKENS = 2048;

/** How many of the conversation's first entries are read. */
const ENTRIES = 40;

/** How many times the conversation's title was asked for. */
const TriesDoc = defineDoc<{ tries: number }>({
	kind: sessionTitlesPlugin.id("tries"),
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "initial",
	initial: () => ({ tries: 0 }),
	checkpointWhen: () => true,
});

/** The extension titling the session `host` tells of. */
export function titlingExtension(host: TitlingHost): Extension {
	let asking = false;
	return defineExtension({
		name: sessionTitlesPlugin.id("titling"),
		hooks: [
			hook(GenerationTask, {
				onRunEnd: async (end, api, context) => {
					const main = host.main();
					if (asking || end.kind !== "answered" || main === undefined) return;
					if (conversationId(main) !== api.conversationId) return;
					asking = true;
					host.busy(true);
					try {
						await titleSession(host, api, context);
					} finally {
						asking = false;
						host.busy(false);
					}
				},
			}),
		],
	});
}

/** Titles the session if it is still called by its first message (see the file's head). */
async function titleSession(host: TitlingHost, api: RunEndApi, context: Context): Promise<void> {
	const tried = (await api.snapshot(TriesDoc, api.conversationId, context))?.tries ?? 0;
	const harness = host.harness();
	if (tried >= TRIES || harness === undefined) return;
	const { items } = await api.entries({ order: "ascending" }, ENTRIES, undefined, context);
	const first = items.find((entry) => inputAuthor(entry) !== undefined);
	const name = first === undefined ? "" : firstMessageName(textOf(first));
	if (name === "" || !(await renameFrom(host.session(), name, undefined, context))) return;

	const { model: chosen } = await (await harness.conversation(api.conversationId, context))!.agent(context);
	const model = chosen && api.models.getModel(chosen.provider, chosen.modelId);
	if (model === undefined) return;
	// Counted before it is sent: a request that ends the worker counts too.
	await harness.commit(async (tx) => {
		(await tx.doc(TriesDoc, api.conversationId)).tries = tried + 1;
	}, context);
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	const closing = context.abortSignal;
	const answer = await api.models.completeSimple(
		model,
		{
			systemPrompt: TITLE_PROMPT,
			messages: [{ role: "user", content: titleRequest(conversationOf(items)), timestamp: api.now() }],
		},
		{
			cacheRetention: "none",
			maxTokens: Math.min(MAX_TOKENS, model.maxTokens),
			signal: closing === undefined ? timeout : AbortSignal.any([closing, timeout]),
		},
	);
	// Charged whatever came of it.
	const key = `${answer.provider}/${answer.model}`;
	await harness.commit((tx) => recordUsage(tx, api.conversationId, "models", key, answer.usage), context);
	if (answer.stopReason !== "stop") return;
	const title = titleFrom(answer.content.map((part) => (part.type === "text" ? part.text : "")).join(""));
	if (title !== undefined) await renameFrom(host.session(), name, title, context);
}

/**
 * Renames `session` from `name` to `title` as its agents (`undefined`: only looks); whether it was called `name` and they
 * may rename it.
 */
function renameFrom(session: SessionId, name: string, title: string | undefined, context: Context): Promise<boolean> {
	return chord(async (ctx) => {
		const place = await ctx.get(Workspace, { workspace: session });
		const rename = withTicks(place, "rename");
		if (rename === undefined || place.info.value.name !== name) return false;
		if (title !== undefined) await rename.setName({ name: title }, ctx);
		return true;
	}, context);
}

/** What people and the agent said in `entries`, tools and thoughts left out. */
function conversationOf(entries: readonly EntryRecord[]): readonly Said[] {
	return entries.flatMap((entry): readonly Said[] => {
		const by =
			inputAuthor(entry) !== undefined ? "person" : entry.model?.[0]?.role === "assistant" ? "agent" : undefined;
		const text = by === undefined ? "" : textOf(entry);
		return by === undefined || text === "" ? [] : [{ by, text }];
	});
}

/** The text of `entry`'s message: of an input what its sender said alone, without the blocks Pi puts around it. */
function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content;
	if (content === undefined || typeof content === "string") return content ?? "";
	const parts: readonly { readonly type: string; readonly text?: string }[] = content;
	// Pi names a session by the first part said (an image has no text).
	if (inputAuthor(entry) !== undefined) return saidParts(parts, entry)[0]?.text ?? "";
	return parts.map((part) => (part.type === "text" ? (part.text ?? "") : "")).join("");
}
