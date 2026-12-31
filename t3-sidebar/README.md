# T3 sidebar

Replaces the coding app's sidebar with one that looks and behaves like T3 Code's: one flat list of session cards
across projects, a project filter, and Working, Snoozed and Settled shelves.

## Workspaces

A project right below Global that holds other projects (Work, Personal) is a workspace, and the icon left of the
search switches between them; it shows once there are two. The one picked narrows everything below it: sessions, search, the project filter, Things, and
where **Add project** and a new session go. **Everything** shows them all, and is the only one with sessions right in
Global.

- Opening a session of another workspace (a link, the Inbox, Cmd+K) switches to it. Switching leaves the open session open.
- Its gear opens the workspace's Settings, where its own model providers, MCP servers and instructions go; a right click has
  the menu a project has.
- **Switch workspace** in Cmd+K opens the menu; it has no key until you give it one in Keyboard shortcuts.
- To make another: add a project below Global, then move projects into it. With fewer than two, the icon is hidden
  and everything shows.

## Terminals

With the **Terminal sessions** plugin on, the **terminal icon** starts one of its sessions: in the filtered project, else it
asks; Shift+click takes the project of the session shown. Such a session's card has a terminal icon and leads to its
terminal; a right click has **Show chat**.

## The list

- **Cards** show a session's name with its age or status (Working, Failed, Done while unread), then its project.
  Pinned ones come first, then the newest activity.
- **Shelves** at the bottom: Working, Snoozed, Settled. A folded one still shows the session open.
- **Settle** what is done for now: nothing stops, and the session comes back by itself once something happens in it. A
  snoozed one comes back at its time.
  A session settled for 7 days is archived by itself while the sidebar shows, unless a command runs in its terminals. How
  many days is your own to say in this plugin's item in Global's Settings; 0 never does.
- **Archive**, in the right click menu, is for what is out of the way: out of the sidebar for everyone, its work and terminals
  stopped. It asks first while a command runs there. This plugin's item in Settings (Global's, or a project's) lists what
  is archived, with Restore and Delete….
- **Hover** a card for Snooze and Settle; **right click** for Pin, Rename, Move, Share, Archive, Delete…; **double
  click** its name to rename it.
- **The filter icon** picks a project (Shift+click several). **The pen icon** starts a session: in the filtered
  project, else it asks; Shift+click takes the project of the session shown.
- **Search** filters names and projects of the workspace shown. Cmd+K searches messages.
- The foot's layers button shows a Things shelf: documents, boards and widgets of the filtered project, else Global's.

Pins, settles and snoozes are each person's own. Turning the plugin off on Pi's Plugins page brings Pi's own
sidebar back.

## Keys

| Key | What |
| --- | --- |
| Cmd+1 to 9 | the session with that number (hold Cmd to see them; a browser keeps these for its tabs) |
| Cmd+Shift+] and [ | next, previous session |
| Cmd+Shift+O | new session |
| Cmd+Shift+S | settle or un-settle |
| Cmd+Shift+P | pin or unpin |

All can be changed in Keyboard shortcuts.

## Projects

Right click a project in the filter, or in the menu a new session or terminal asks with (a long press on a phone):
Change icon, Rename, Move, Share, Settings, Archive, Delete…. Its gear opens its Settings (folder, model, instructions, people).
The **T3 sidebar** item in there changes the project's icon; in Global's Settings it lists every project's.

An icon is any [Lucide](https://lucide.dev) icon in a colour (search in English), an emoji, an image of your own (**Add an image**, shrunk
to 96 px), one of those in `project-look.ts`, or the project's initials. It is each
person's own, kept by their Pi with their other settings; until they pick one it is the initials.

## Working on it

`npm run check`, `npm test`, and `npm run test:browser` (the real app in Chromium, screenshots in
`/tmp/pi-roam-shots`). Apply on Pi's Plugins page loads an edit.
