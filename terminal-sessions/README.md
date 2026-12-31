# Terminal sessions

Sessions used as terminals: a shell in the project's folder without a message, the chat a panel beside it, its agent
told to help with the terminals.

## Starting one

**New terminal session**, below New in the coding app's sidebar and in Cmd+K, makes one in the project shown (else in
Global). It is named Terminal, Terminal 2 and on. The terminal is at the left and the chat at the right; move the panes as
you like, they stay. Archiving or deleting the session ends what runs in it.

## Its agent

Instructions made in the session (**Terminal assistant** in its Settings, yours to change or delete) tell its agent to
run what you ask for in your terminal, and to look at the screen before it answers. A command that is hard to undo is
typed without Enter. It is told so, not held to it. `agent-text.ts` has the text new sessions get.

## For other plugins

Those of this repository may import its contract files (each gets a copy):

- `contract.ts`: `isTerminal(row)`, whether a Selection's row is a session its reader made as a terminal (`TerminalMark`);
  `Commands`, whose `running` says whether a command runs in a session's terminals.
- `contract.web.ts`: `useStartTerminal()`, `{ start(place), error }`, or `undefined` while this plugin is off;
  `NewTerminalSession`, the command, to handle nearer the person (asking for the project first); `TERMINAL`, where a
  session's terminal is; `RAIL_BUTTON`, the part to leave out of a rail with a button of its own.

## Working on it

`npm run check`, `npm test` and `npm run test:browser`. The panes are arranged with Pi's own commands (`opener.ts`):
where one is gone, they stay where Pi puts them.
