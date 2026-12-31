# Session titles

Pi calls a session by its first message. Once the agent answered, this asks the session's own model for a title of a few
words and renames the session, with nothing to set up and nothing shown in the conversation.

- **A name someone chose stays**, yours or an agent's: only a session still called by its first message is renamed. That
  goes for sessions from before the plugin too, at their next answer.
- **No topic yet** (a "hey"), or a failed request: it tries again after the next answer, three times in all.
- **It costs** one small request of the session's model, counted in the session's spend. It carries the start of the
  conversation's first messages, without tools and thoughts.
- Subagents' conversations are never titled.

A session made by hand with exactly its first message as its name counts as called by it.

## Working on it

`titling.ts` has the hook, `title.ts` the prompt and the reading of its answer. `npm run check` and `npm test`. Pi's own
rule for the first name (`sessions/naming.ts`) isn't in its API, so `firstMessageName` repeats it: if Pi changes the rule,
long first messages are no longer recognised, and those sessions keep their names.
