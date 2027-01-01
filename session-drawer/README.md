# Session drawer

On a phone, Pi shows what is open in a session as a strip of tabs over the chat. This puts a drawer in its place, with
everything of the session in one list that fills the screen, under the session's name:

- **Open:** the files and other views left open, each with a button that closes it.
- **Documents and boards:** what was made in the session, open or not, and New….
- **Workspace:** the changes not committed yet (or the branch's commits), the files, the terminals, and the panes other
  plugins add.
- **Subagents:** each with its state.

A section shows only when it has something. A row opens Pi's own view of it, under a header with the way back.

- **To open it:** the button over the chat's top corner, or drag left across the chat, starting away from the screen's
  edge, which belongs to the phone's Back. Drag right across the chat for the sidebar, as before. A dot on the button
  says that the agent opened something new.
- **To come back:** Back goes from what you opened to the list, then to the chat, and so does a drag to the right over
  either. The cross goes straight to the chat.

A session made with [`terminal-sessions`](../terminal-sessions/README.md) starts from its terminal instead of its chat:
a drag to the left goes from the terminal to the chat, then to the list, and to the right all the way back, then to the
sidebar. The list has a row for the chat, and over the terminal the button is beside Pi's terminal switcher.

A desktop keeps its tabs and panes. With [`phone-bar`](../phone-bar/README.md), the list's views have the whole screen;
without it, Pi's top bar stays over them.

## Working on it

`drawer.tsx` replaces the coding app's `SessionStripView`, so another plugin replacing it too can't run beside this one.
`overview.tsx` is the list, `overview-step.tsx` its place in the phone's history. `npm run check`, `npm test` and
`npm run test:browser`.

`swipes.ts` has the swipes over a view and a terminal, `home.ts` the view a session starts from.

These aren't in Pi's API:

- The session is read from `data-coding-session`, a mark of Pi's page. Renamed, the list has neither the session's name,
  the changes nor the subagents.
- `address.ts` reads the shape of the page's addresses, which Pi documents but doesn't promise. Changed, the cross and
  Back may take other steps.
- Over a terminal, the sidebar opens by Pi's command `pi.coding.show-sidebar`. Renamed, that swipe does nothing.
- `data-terminals-switcher` leaves room for the button beside it. Renamed, a long terminal name goes under the button.
