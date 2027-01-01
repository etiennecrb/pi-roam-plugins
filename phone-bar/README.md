# No bar on a phone

On a phone, the bar over the coding app takes a line of the chat to hold the sidebar's button, the session's name and the
account. This hides it.

- **The sidebar** opens by Pi's own swipe: drag right across the chat, starting away from the screen's edge, which belongs
  to the phone's Back.
- **What goes wrong still shows,** in a small mark over the chat: a connection lost or coming back, plugins that failed, a
  problem with the device policy. An update, a plugin change to apply or a restart needed shows on the other pages' bar.
- **Home and your account** are in the command menu (Home, Open your settings), and on the home page.
- **A screen reader or a keyboard** still finds the session's name and the sidebar's button; the button shows once focused.

The bar stays where something would be lost with it: on a page without the coding app's sidebar, on a desktop, when another
plugin puts a control in it, and in the Radius shell or a desktop app, whose own controls lie over its room. So it does
nothing for a Pi opened through Radius, only for one opened at an address of its own.

## Working on it

`hidden.ts` decides, `web.tsx` replaces the chrome's `TitleBarView`, so another plugin replacing it too can't run beside
this one. `npm run check`, `npm test` and `npm run test:browser`. `web.module.css` tells what to show by Pi's
`data-connection` and `data-plugins-chip`, which aren't in its API: if they are renamed, the mark over the chat is gone.
