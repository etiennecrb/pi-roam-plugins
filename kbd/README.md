# Keyboard

Improvements to keyboard navigation in Pi Roam.

## Composer focus

Focusing a chat's pane with a key puts the caret in its composer, so you can type at once.

Pi focuses the pane itself, whose keys scroll it. This passes that focus on to the composer, at the caret's last place,
as Pi's terminals already do. A click on the conversation doesn't, so its text selects and scrolls; on a touch screen
nothing changes, as the keyboard would come up.

It reads two of Pi's DOM markers (`data-pane-body`, `data-composer`), which an update of Pi may rename: focusing the
pane would then act as without the plugin.

## Ctrl+H, J, K and L

They move the focus as in i3, the sidebar being the leftmost pane.

| Key | In a pane | In the sidebar |
| --- | --- | --- |
| Ctrl+H | the pane at the left, else the sidebar | |
| Ctrl+L | the pane at the right | back to the pane in use |
| Ctrl+K, Ctrl+J | the pane above, below | opens the session above, below; the focus stays |

They work from a terminal too, whose program no longer gets them, but for Ctrl+L (clear) where no pane is at its right. Where
they move nowhere they do nothing: Ctrl+K deletes no text, Ctrl+J runs no command. A dialog or a menu keeps its own keys. A
collapsed sidebar takes no focus. Off a Mac, Ctrl+K no longer opens the command menu: Ctrl+Shift+K does.

They stand for Ctrl+arrows, which do the same where macOS doesn't take them for its Spaces. The sidebar's four are commands of
this plugin. Those between panes are Pi's own commands (`pi.layout.focus-*`), given Ctrl+arrows by [`keybindings.jsonc`](keybindings.jsonc); Pi asks
the pane's first, so the sidebar comes where there is no pane left of it.

It reads Pi's DOM markers (`data-coding-sidebar`, `data-coding-row`, `data-pane-group`, `data-command-scope`), so it works in
Pi's own sidebar and in the T3 one.

With several panes, the one in use is framed; while the sidebar has the focus, its row is instead.

## Ctrl+B

The prefix, as tmux's: press it, let go, then a key.

| Key | What |
| --- | --- |
| n | a new session; asks for the project |
| t | a new terminal session; asks for the project |
| Enter | a new terminal in the session shown, also from the sidebar |
| g | scrolls to the top, also in a terminal |

With one project picked in the sidebar's filter, n and t start in it without asking. Any other key, or Escape, does nothing;
Ctrl+B twice gives a terminal's program its Ctrl+B.

But for g, the commands are Pi's, the T3 sidebar's and Terminal sessions', given these keys by [`keybindings.jsonc`](keybindings.jsonc),
whose copy is `~/.config/pi/server/default/keybindings.json`: another command gets a key by a line there (`"ctrl+b x"`).

## Ctrl+N and Ctrl+P

In an open menu or list they go to the next and previous choice, as in vim: the command menu, the project a new session or
terminal session asks for, dropdowns, the suggestions in a composer. Elsewhere they stay a shell's or a text's.

Off a Mac, a browser may keep Ctrl+N for its new window, and the page never gets it.

## Scrolling

These scroll the pane in use without moving the focus: from the composer, mid-sentence, or from the sidebar.

| Key | Scrolls |
| --- | --- |
| Ctrl+D, Ctrl+U | half a page down, up |
| Ctrl+Shift+J, Ctrl+Shift+K | a few lines down, up |
| Ctrl+G, Ctrl+Shift+G | to the top, to the bottom |

With the focus in a terminal, Ctrl+D, U and G are its program's (end of input, clear the line): use Ctrl+Shift+D, Ctrl+Shift+U
and Ctrl+B g, which work everywhere. Off a Mac, Ctrl+Shift+K opens the command menu, so scrolling a few lines up has no
key until you give it one in Keyboard shortcuts.

A chat's top is that of what is loaded: older messages then come in, and Ctrl+G goes on. A full-screen program in a terminal
(vim, less) gets them as the wheel's, ten lines at most a press. Commands of this plugin, not a mode: nothing to leave
before typing.

## Working on it

Each improvement has a file of its own, added in `web.tsx`. `npm run check` and `npm run test:browser` (the real app in
Chromium). Apply on Pi's Plugins page loads an edit.
