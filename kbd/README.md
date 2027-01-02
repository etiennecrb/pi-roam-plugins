# Keyboard

Pi Roam from the keyboard, with two modes as in vim. **Normal** is the default: plain keys move, scroll and run commands.
**Insert** is for writing in a composer or a terminal, whose keys are then all their own, Escape included.

## Setting it up

The plugin brings commands, and none comes with a key: which key does what is yours to choose. Until `etiennecrb.kbd.insert` has
one, there are no modes. Below is a whole configuration to start from, as in vim, tmux and i3. Save it as `keybindings.json` in
your Pi's config folder (`~/.config/pi/server/default/`), or add its lines to the one you have. It is read as it is saved, and
Keyboard shortcuts in your settings lists every command, to change a key for yourself alone.

```jsonc
{
	// The modes: normal, from anywhere; insert, to write
	"etiennecrb.kbd.normal": { "add": ["ctrl+b"] },
	"etiennecrb.kbd.insert": { "add": ["i"] },
	// Ctrl: from pane to pane, the sidebar being the leftmost one
	"etiennecrb.kbd.left": { "add": ["ctrl+h"] },
	"etiennecrb.kbd.down": { "add": ["ctrl+j"] },
	"etiennecrb.kbd.up": { "add": ["ctrl+k"] },
	"etiennecrb.kbd.right": { "add": ["ctrl+l"] },
	// Ctrl+Shift: inside a pane, its tabs, and its terminals or its changed files
	"pi.layout.previous-tab": { "add": ["ctrl+shift+h"] },
	"pi.layout.next-tab": { "add": ["ctrl+shift+l"] },
	"etiennecrb.kbd.next-item": { "add": ["ctrl+shift+j"] },
	"etiennecrb.kbd.previous-item": { "add": ["ctrl+shift+k"] },
	// Shift: move the tab to the pane at that side, or to a new one
	"etiennecrb.kbd.move-left": { "add": ["shift+h"] },
	"etiennecrb.kbd.move-down": { "add": ["shift+j"] },
	"etiennecrb.kbd.move-up": { "add": ["shift+k"] },
	"etiennecrb.kbd.move-right": { "add": ["shift+l"] },
	// Add a view to the pane, browse the files, close the tab, zoom the pane
	"etiennecrb.kbd.add-view": { "add": ["a"] },
	"pi.files.browse": { "add": ["e"] },
	"pi.layout.close": { "add": ["x"] },
	"pi.layout.zoom": { "add": ["z"] },
	// In the sidebar
	"etiennecrb.kbd.next-row": { "add": ["j"] },
	"etiennecrb.kbd.previous-row": { "add": ["k"] },
	"etiennecrb.kbd.leave-sidebar": { "add": ["l"] },
	// In a pane: scroll, or go through the files and the lines
	"etiennecrb.kbd.scroll-down": { "add": ["j"] },
	"etiennecrb.kbd.scroll-up": { "add": ["k"] },
	"etiennecrb.kbd.scroll-left": { "add": ["h"] },
	"etiennecrb.kbd.scroll-right": { "add": ["l"] },
	"etiennecrb.kbd.scroll-half-down": { "add": ["d"] },
	"etiennecrb.kbd.scroll-half-up": { "add": ["u"] },
	"etiennecrb.kbd.scroll-top": { "add": ["g g"] },
	"etiennecrb.kbd.scroll-bottom": { "add": ["shift+g"] },
	// Sessions: a new one, the one shown before, search them or their messages, stop the run, go to one by its number
	"etiennecrb.kbd.new-session": { "add": ["n"] },
	"etiennecrb.kbd.previous-session": { "add": ["ctrl+tab"] },
	"pi.sessions.switch": { "add": ["s"] },
	"pi.search.messages": { "add": ["/"] },
	"pi.transcript.stop-run": { "add": ["shift+s"] },
	"etiennecrb.kbd.jump": {
		"add": [
			{ "key": "1", "args": 1 },
			{ "key": "2", "args": 2 },
			{ "key": "3", "args": 3 },
			{ "key": "4", "args": 4 },
			{ "key": "5", "args": 5 },
			{ "key": "6", "args": 6 },
			{ "key": "7", "args": 7 },
			{ "key": "8", "args": 8 },
			{ "key": "9", "args": 9 }
		]
	},
	// Terminals: a new one, the end of the one shown
	"etiennecrb.kbd.new-terminal": { "add": ["ctrl+enter"] },
	"etiennecrb.kbd.end-terminal": { "add": ["shift+x"] },
	// Changes: comment on a line or on those selected, send the comments, mark a file as viewed, open it
	"etiennecrb.kbd.comment": { "add": ["c"] },
	"etiennecrb.kbd.select-lines": { "add": ["v"] },
	"etiennecrb.kbd.send-comments": { "add": ["shift+c"] },
	"etiennecrb.kbd.mark-viewed": { "add": ["m"] },
	"etiennecrb.kbd.open-file": { "add": ["o"] },
	// In an open menu
	"etiennecrb.kbd.next-choice": { "add": ["ctrl+n"] },
	"etiennecrb.kbd.previous-choice": { "add": ["ctrl+p"] }
}
```

In normal mode, a plain key runs any command it is given, those of Pi and of other plugins too. Pi names a symbol or a number by
its key's place: on a French keyboard, `&` `é` `"` are 1, 2 and 3, and `/` is `"shift+."`.

Beside it, `etiennecrb.kbd.json` says what a composer shows for each mode. Without the file, it is this; an empty text shows nothing:

```jsonc
{
	"modeText": { "normal": "NORMAL", "insert": "INSERT" }
}
```

The keys named below are those of this configuration.

## The modes

| Press | What |
| --- | --- |
| `i`, or a click in a composer or a terminal | insert |
| Ctrl+B | normal, from anywhere |
| Ctrl+B again | in a terminal's pane: insert, its program getting the Ctrl+B |

Sending a message scrolls the chat to its end, which it then follows, and goes back to normal mode. A message to people (chat
mode) stays in insert mode, as Enter in a terminal does. A new session or a new terminal opens in insert mode, if a key or a
click made it; one made from the command menu by the keyboard opens in normal mode.

The mode is where the focus is: insert in any text field, normal elsewhere. The composer says it beside its Attach button; a
terminal says it by its cursor, hollow while it isn't typed in. Pi gives the focus to a composer or a terminal by itself, as a
session opens: in normal mode it goes back to the pane, and the composer shows no caret. A menu or a dialog has no mode, and a
touch screen has none at all.

In insert mode, the keys that move between panes, tabs and items are the text's or the terminal's: Ctrl+K deletes the line's
rest, and Ctrl+L clears a screen.

## Panes, tabs and the sidebar

Ctrl+`h` `j` `k` `l` focus the pane at that side; the sidebar is as the leftmost one. In it, `j` and `k` open the session below or
above and the focus stays, and `l` goes back to the pane. With several panes, the one in use is framed; while the sidebar has the
focus, its row is instead.

Shift+`h` `j` `k` `l` move the tab shown to the pane at that side, or to a new one split off there. Splitting at the left or above
writes the panes where Pi keeps them, as no command of Pi does it; should Pi keep them another way, only that stops.

`a` opens the pane's "+" menu: a letter goes to a view by its name, and Enter opens it.

## Scrolling

`j`, `k`, `d`, `u`, `g g` and Shift+`g` scroll the pane in use: a chat, a terminal, a document. `h` and `l` scroll sideways the largest
table or code in view that is too wide. A chat's top is that of what is loaded: older messages then come in, and the same key
goes on. A full-screen program in a terminal gets them as the wheel's, ten lines at most a press.

## Files

`j` and `k` go from row to row, `l` opens the folder or the file, `h` closes the folder or goes to the one above, and `g g` and
Shift+`g` go to the first and last row. Enter opens a file, or opens and closes a folder. Letters no longer go to a file by its
name there, as they are commands.

## Changes

Ctrl+Shift+`j` and `k` go to the next and previous file, `m` marks the one at the top as viewed, and `o` opens it. `c` focuses a
line, which `j` and `k` then move: `c` again comments on it, `v` before moving selects several, and Escape gives up. In the
comment, the key of Pi's Send other (Cmd+Enter, or Ctrl+Enter off a Mac) saves it. Shift+`c` sends the comments to the agent.

## Sessions

Ctrl+Tab goes back to the session shown before. While Ctrl is down, each Tab chooses one further back, with Shift the other way,
and marks it in the sidebar, whose folded shelf or project opens meanwhile; letting Ctrl go opens it, and Escape gives up. Only
where Pi is installed as an app: a browser keeps Ctrl+Tab for its tabs. The order is that of the sessions shown since the page
was loaded.

`1` to `9` open the session with that number in the Sidebar plugin, or that row of Pi's own. `n` asks the Sidebar plugin for a session, which
asks for the project, else Pi.

## Terminals

Ctrl+Enter opens one in the session shown, from normal mode alone. Ctrl+Shift+`j` and `k` go through those of the Terminals pane.
Shift+`x` ends the one shown; Pi asks first where a program runs in it.

## Open menus

Ctrl+N and Ctrl+P go to the next and previous choice of an open menu or list: the command menu, the project a new session asks
for, dropdowns, the suggestions in a composer. Elsewhere their keys stay a shell's or a text's.

## What it relies on

Pi's DOM markers and the ids of some of its commands, which an update of Pi may rename: the file using one says what then goes.
It works in Pi's own sidebar and in the T3 one.

## Working on it

Each improvement has a file of its own, added in `web.tsx`. `npm run check` and `npm run test:browser` (the real app in
Chromium). Apply on Pi's Plugins page loads an edit.
