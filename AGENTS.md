# AGENTS.md

Instructions for coding agents working in this repository. This is the only agent instructions file.

## What this is

Plugins for Pi Roam, one npm workspace each, and together one plugin source: `chord.plugins` in `package.json` lists what Pi loads. A new plugin goes there and in `workspaces`; `fly-sprites`, still young, is in `workspaces` alone. Read a plugin's `README.md` for what it does, and Pi Roam's own docs (`node_modules/@earendil-works/pi-roam/docs/`, `writing-plugins.md` first) before using its API: it is newer than your training.

| Path | Contents |
| --- | --- |
| `back-to-top/`, `cloudflare-access/`, `config-backup/`, `exa/`, `fly-sprites/`, `kbd/`, `nested-repos/`, `orchestrator/`, `phone-bar/`, `session-drawer/`, `session-titles/`, `t3-sidebar/`, `terminal-sessions/` | The plugins, each with its `README.md`, `CHANGELOG.md` and `test/` |
| `test-support/` | What the plugins' tests share |
| `scripts/commit-msg.mjs` | The commit message check |
| `scripts/warm-browser.mjs` | Starts the browser once before a browser test file |

## Commands

```bash
npm install --ignore-scripts   # Node 26.15.1+ (.node-version)
npm run format                 # Biome
npm run check                  # types, Biome and Pi Roam's plugin check
npm test
npm run test:browser           # a real Pi in Chromium; screenshots in PI_ROAM_SHOTS, else /tmp/pi-roam-shots
npm run test:browser:file -- kbd/test/scroll.test.ts   # one file of them: seconds, not minutes
```

Each also runs in one plugin's folder.

**A checkout can be a running Pi's plugin source.** An Apply loads the edits of every plugin there, also those another session hasn't finished: look at `git status` first, and work in a clone or a worktree when someone else is at it.

## Conventions

- Strict TypeScript, Biome only, with Pi Roam's own rules. A disabled rule says why, on its line.
- A plugin imports another's contract files by their path (`../terminal-sessions/contract.ts`) and nothing else of it. It must still work with the other one off.
- What isn't in Pi Roam's API (a command's id, an attribute of its pages, a registry by name) breaks without warning: say so where it is used, and fall back to what Pi does by itself.
- Texts are in `messages.ts`, in English and French.
- Tests are `node:test`, named as a sentence about behaviour. What a person sees is tested in the browser, in any language: match an attribute, not a label. Wait for a state, never forever.
- What is stored (a mark, a preference, a page slot) changes only by a new version. Avoid a thing with a `seed`: Pi can never delete it.
- The plugins are for anyone's Pi. Nothing of one person's is in the code, the tests or the docs: no project, client, logo, account or path. What a person chooses is a preference or a mark, which their Pi keeps. Tests use invented names.
- A plugin brings behaviour, never a choice of keys: a command declares no `keys`, and no code looks for a given key to run one. Keys belong to each Pi's `keybindings.json` or a person's Keyboard shortcuts. Code that must see a press before Pi does asks `useKeyMatch` whether it is a command's. What a widget's own keys do (arrows, Enter and Escape in a menu) stays in the widget. The README names the commands, with keys as an example only; a test gives the keys it presses with `test-support/give-keys.ts`.

## Commits

`<type>(<scope>): <summary>`, then a blank line and a body saying why.

- **Type:** `feat`, `fix`, `docs`, `test`, `refactor` or `chore`.
- **Scope:** the plugin: `back-to-top`, `cloudflare-access`, `config-backup`, `exa`, `fly-sprites`, `kbd`, `nested-repos`, `orchestrator`, `phone-bar`, `session-drawer`, `session-titles`, `t3-sidebar` or `terminal-sessions`. None for the rest. Each is also an `area:<scope>` label on issues.
- **Summary:** lower case, no final period, at most 72 characters with the type.
- One logical change per commit, with its tests, its README and a line in the plugin's `CHANGELOG.md`.

`main` takes pull requests only, rebased, once `check` passes.

## Definition of done

`npm run check`, `npm test` and `npm run test:browser` pass, and CI's `check` with them.
