# Pi Roam plugins

Plugins for Pi Roam, one npm workspace each:

- [`back-to-top`](back-to-top/README.md): an arrow under each answer, back to where the answer starts.
- [`cloudflare-access`](cloudflare-access/README.md): whom Cloudflare Access let in is signed in to Pi, without a link.
- [`config-backup`](config-backup/README.md): workspaces, projects and MCP servers as a file in git, which fills a new Pi and is kept current.
- [`exa`](exa/README.md): Exa's web search as an MCP server, with your own API key in Pi's vault.
- [`kbd`](kbd/README.md): Pi from the keyboard, in two modes as in vim: plain keys move, scroll and run commands until you write.
- [`nested-repos`](nested-repos/README.md): the changes of every repository below a folder, together in the Changes pane.
- [`orchestrator`](orchestrator/README.md): an agent hands work to child sessions of their own, and gets their results.
- [`phone-bar`](phone-bar/README.md): no top bar over the chat on a phone.
- [`session-drawer`](session-drawer/README.md): on a phone, a drawer with everything of the session, in place of its tabs.
- [`session-titles`](session-titles/README.md): sessions named by their topic, by their own model.
- [`t3-sidebar`](t3-sidebar/README.md): the coding app's sidebar in the way of [T3 Code](https://github.com/pingdotgg/t3code)'s, with a workspace switcher.
- [`terminal-sessions`](terminal-sessions/README.md): sessions used as terminals, the chat beside them.

Use any of them on your own Pi. They work with whatever projects it has: what you choose in them, such as a project's icon, is kept by your Pi with your settings, never in the code. They aren't affiliated with Pi Roam or T3 Code.

## Installing them

On Pi's Plugins page, **Add plugin** with `git:github.com/etiennecrb/pi-roam-plugins`, or:

```bash
pi-roam plugin install git:github.com/etiennecrb/pi-roam-plugins
```

They come as one source. Turn off the ones you don't want on the same page. A plugin's server code can read all of your Pi's data: read what you install. They need Pi Roam 1.12 or newer.

## Working on them

`npm install --ignore-scripts` here, then `npm run check`, `npm test` and `npm run test:browser`, here or in one plugin's folder. To run your copy, add its folder as a plugin source; **Apply** on the Plugins page loads an edit. [AGENTS.md](AGENTS.md) has the rest.

## Licence

[MIT](LICENSE). The icons in `t3-sidebar` are [Lucide](https://lucide.dev)'s, under [its own licence](t3-sidebar/LICENSE-lucide). Its colours and measures follow T3 Code's, which is MIT too.
