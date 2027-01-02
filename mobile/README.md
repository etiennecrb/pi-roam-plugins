# Mobile

Pi on a phone, with the whole screen for the chat: no bar over it, and a drawer with everything of the session. A desktop
keeps its bar, tabs and panes.

## The drawer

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

## No top bar

The bar over the coding app takes a line of the chat to hold the sidebar's button, the session's name and the account.
This hides it.

- **The sidebar** opens by Pi's own swipe: drag right across the chat, starting away from the screen's edge.
- **What goes wrong still shows,** in a small mark over the chat: a connection lost or coming back, plugins that failed, a
  problem with the device policy. An update, a plugin change to apply or a restart needed shows on the other pages' bar.
- **Home and your account** are in the command menu (Home, Open your settings), and on the home page.
- **A screen reader or a keyboard** still finds the session's name and the sidebar's button; the button shows once focused.

The bar stays where something would be lost with it: on a page without the coding app's sidebar, when another plugin puts
a control in it, and in the Radius shell or a desktop app, whose own controls lie over its room. So a Pi opened through
Radius keeps it, over the drawer's views too; one opened at an address of its own doesn't.

## Working on it

`drawer.tsx` replaces the coding app's `SessionStripView` and `bar.tsx` the chrome's `TitleBarView`, so another plugin
replacing either can't run beside this one. `hidden.ts` decides when the bar is hidden.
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
- `bar.module.css` tells what to show by `data-connection` and `data-plugins-chip`. Renamed, the mark over the chat is
  gone.
