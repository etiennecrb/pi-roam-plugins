# Keyboard

Improvements to keyboard navigation in Pi Roam.

## Composer focus

Focusing a chat's pane with a key puts the caret in its composer, so you can type at once.

Pi focuses the pane itself, whose keys scroll it. This passes that focus on to the composer, at the caret's last place,
as Pi's terminals already do. A click on the conversation doesn't, so its text selects and scrolls; on a touch screen
nothing changes, as the keyboard would come up.

It reads two of Pi's DOM markers (`data-pane-body`, `data-composer`), which an update of Pi may rename: focusing the
pane would then act as without the plugin.

## Working on it

Each improvement has a file of its own, added in `web.tsx`. `npm run check` and `npm run test:browser` (the real app in
Chromium). Apply on Pi's Plugins page loads an edit.
