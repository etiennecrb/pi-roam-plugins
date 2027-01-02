# Orchestrator

An agent hands work to child sessions, without an approval each time, and gets each one's result. A child is a session like any other: you see it in the sidebar, follow it and write to it.

Ask for it ("hand the three migrations to a session each"), or let the agent decide. For short work that only it needs the result of, it still has subagents, which stay inside its own session.

## What happens

- **A child starts** in the project of its parent, with that project's default model and folder; its parent's model where the project has none. It knows only the brief its parent wrote.
- **When it ends its turn,** its final answer comes to the parent's conversation as a message, once. So does a failure, a stop, or that it was archived with its work unfinished. The parent never sees the rest of its conversation.
- **When it has a question,** its parent is told so, and answers or asks you. You can also answer in the child: its parent still gets the result.
- **What you talk about with a child** that has given its result stays between you: its parent isn't told.
- The parent writes to a child, reads its answers or stops it with Pi's own **Agent to agent** tools.

Under the composer, a chip counts a session's children and opens their list: how each one is, and its latest answer. In a child, a chip leads back to its parent. In Pi's own sidebar a child is a session of the project like the others; the [Sidebar plugin](../sidebar/README.md), if you use it, shows children under their parent.

## Limits

The **Child sessions** item in Settings, Global's or a project's (Override here), has them:

- **Start child sessions** on or off, and **Working at once**: 15 for one session at first. Over that, the agent waits for one to end.
- A child starts no children.
- An agent starts them in its own session's project, nowhere else, and they work on no machine its own agents may not.

## Who sees a child

Whoever sees the project's sessions, as for any session. Those with a role in the parent itself get the same one in the child as it is made; a later change in one isn't followed by the other. The child of a Private session is Private.

A Private session takes only replies from other sessions, so a parent can't answer a Private child's question: you do, in the child.

## Working on it

`start.ts` makes a child, `reports.ts` tells its parent how it ended, `ending.ts` has the rules, `texts.ts` what the two agents read, `store.ts` who is whose child. Other plugins read that from `contract.ts` (`Parents`, `Family`).

The item in Settings comes with the plugin and can't be deleted, as Pi's own tools: switch it off, or disable it at a place.

`npm run check`, `npm test` and `npm run test:browser`.
