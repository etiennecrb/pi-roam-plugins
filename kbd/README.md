# Keyboard

Improvements to keyboard navigation in Pi Roam.

## Composer focus

Focusing a chat's pane with a key puts the caret in its composer, so you can type at once.

Pi focuses the pane itself, whose keys scroll it. This passes that focus on to the composer, at the caret's last place,
as Pi's terminals already do. A click on the conversation doesn't, so its text selects and scrolls; on a touch screen
nothing changes, as the keyboard would come up.

It reads two of Pi's DOM markers (`data-pane-body`, `data-composer`), which an update of Pi may rename: focusing the
pane would then act as without the plugin.

## Keys

The rest are commands, and none comes with a key: which key does what is yours to choose. Give them keys in Keyboard
shortcuts, or in your Pi's `keybindings.json` (in `~/.config/pi/server/default/`). For example, as in vim and tmux:

```jsonc
{
	// Between panes: Pi's own commands, and the sidebar's on the same keys
	"pi.layout.focus-left": { "add": ["ctrl+h"] },
	"pi.layout.focus-down": { "add": ["ctrl+j"] },
	"pi.layout.focus-up": { "add": ["ctrl+k"] },
	"pi.layout.focus-right": { "add": ["ctrl+l"] },
	"etienne.kbd.focus-sidebar": { "add": ["ctrl+h"] },
	"etienne.kbd.next-row": { "add": ["ctrl+j"] },
	"etienne.kbd.previous-row": { "add": ["ctrl+k"] },
	"etienne.kbd.leave-sidebar": { "add": ["ctrl+l"] },
	// In an open menu
	"etienne.kbd.next-choice": { "add": ["ctrl+n"] },
	"etienne.kbd.previous-choice": { "add": ["ctrl+p"] },
	// Scrolling
	"etienne.kbd.scroll-half-down": { "add": ["ctrl+shift+d"] },
	"etienne.kbd.scroll-half-up": { "add": ["ctrl+shift+u"] },
	// A prefix, and a key after it
	"etienne.kbd.prefix": { "add": ["ctrl+b"] },
	"etienne.kbd.scroll-top": { "add": ["ctrl+b g"] },
	"pi.terminals.new": { "add": ["ctrl+b enter"] }
}
```

## Panes and the sidebar

The sidebar is as the leftmost pane.

| Command | What |
| --- | --- |
| `etienne.kbd.focus-sidebar` | from a pane, focuses the sidebar |
| `etienne.kbd.leave-sidebar` | from the sidebar, back to the pane in use |
| `etienne.kbd.next-row`, `previous-row` | in the sidebar, opens the session below, above; the focus stays |

Give them the keys of Pi's own `pi.layout.focus-left`, `-right`, `-down` and `-up`: Pi asks the pane's first, so the sidebar
comes where there is no pane left of it.

A Ctrl+letter given to any of these eight works from a terminal too, whose program no longer gets it, but for Ctrl+L (clear)
where it moves nowhere. Elsewhere one that moves nowhere does nothing: Ctrl+K deletes no text, Ctrl+J runs no command. A dialog
or a menu keeps its own keys. A collapsed sidebar takes no focus.

Where it moves nowhere, another command with the same key runs: off a Mac, Ctrl+K is also Pi's key for the command menu.

It reads Pi's DOM markers (`data-coding-sidebar`, `data-coding-row`, `data-pane-group`, `data-command-scope`), so it works in
Pi's own sidebar and in the T3 one.

With several panes, the one in use is framed; while the sidebar has the focus, its row is instead.

## A prefix

As tmux's: press it, let go, then a key. Pi has two-step keys by itself (`"ctrl+b n"`), but a terminal's program gets the
Ctrl+letter that starts one. The key of `etienne.kbd.prefix` starts them from anywhere, terminals included, and gets the
second press before a composer or a terminal does.

A second key bound to nothing, or Escape, does nothing; the prefix twice gives a terminal's program its own. A new
terminal takes the focus, also from the sidebar.

## Open menus

`etienne.kbd.next-choice` and `previous-choice` go to the next and previous choice of an open menu or list: the command menu,
the project a new session asks for, dropdowns, the suggestions in a composer. Elsewhere their keys stay a shell's or a text's.

Off a Mac, a browser may keep Ctrl+N for its new window, and the page never gets it.

## Scrolling

These scroll the pane in use without moving the focus: from the composer, mid-sentence, or from the sidebar.

| Command | Scrolls |
| --- | --- |
| `etienne.kbd.scroll-half-down`, `scroll-half-up` | half a page down, up |
| `etienne.kbd.scroll-down`, `scroll-up` | a few lines down, up |
| `etienne.kbd.scroll-top`, `scroll-bottom` | to the top, to the bottom |

With the focus in a terminal, a Ctrl+letter given to one stays its program's (Ctrl+D ends the input): Ctrl+Shift with a letter,
or a key after the prefix, works everywhere.

A chat's top is that of what is loaded: older messages then come in, and the same key goes on. A full-screen program in a
terminal (vim, less) gets them as the wheel's, ten lines at most a press. Commands of this plugin, not a mode: nothing to
leave before typing.

## Working on it

Each improvement has a file of its own, added in `web.tsx`. `npm run check` and `npm run test:browser` (the real app in
Chromium). Apply on Pi's Plugins page loads an edit.
