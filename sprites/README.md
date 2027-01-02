# Fly Sprites

One machine for a project, and behind it a [Fly Sprite](https://docs.fly.io/sprites) of its own for each session: made when the session starts, asleep while nobody works in it, deleted with the session.

**Young,** so this source doesn't load it yet: it is no part of `chord.plugins`. Its parts were tried with the real Fly, and its tests run a real Pi against an imitation of Fly's API.

## Setting it up

Steps 1 to 5 are done once, 6 and 7 once if sessions use private repositories or push, and 8 to 10 for each project.

### On Fly

1. **An organization on Sprites 2, for these Sprites alone**, with a way to pay. Every Sprite in it will reach your GitHub, if you do steps 6 and 7. One that never used Sprites is on it already; for an older one, an admin presses **Turn on Sprites 2** in its settings.
2. **A first Sprite** there, if it never had one: when this was tried, Fly's API refused every call until then. Make one in the dashboard, and delete it again if you like.
3. **A token:** on `https://fly.io/dashboard/<org>/sprites/tokens`, choose **Create Token** without an expiry. Keep the page open for step 5.

### In Pi

4. **The plugin.** Your Pi doesn't get it with this repository's others yet. On the computer Pi runs on:

   ```bash
   git clone https://github.com/etiennecrb/pi-roam-plugins ~/pi-roam-plugins
   cd ~/pi-roam-plugins && npm install --ignore-scripts
   ```

   Then on Pi's Plugins page, **Add plugin** with `~/pi-roam-plugins/sprites`.
5. **The machine.** In the Settings of the workspace that holds your projects, **+ New**, **Machines**, **Fly Sprites**, and paste the token of step 3. It serves every project below that place, so you need one only.

### GitHub

Fly keeps the sign-ins and adds them to what a Sprite sends, with its [connectors](https://docs.fly.io/sprites/concepts/connectors). No Sprite has a token. It takes two, as GitHub's API can't clone. Both are made on `https://fly.io/dashboard/<org>/sprites/connectors`, and **neither lets any Sprite in until you give it access**.

**Give each access to all Sprites (Allow all sprites), and never by a Name Prefix.** Fly refuses a limited token, as Pi keeps, a new Sprite whose name opens a connector: no session could start.

6. **For `gh`** (pull requests, issues, checks): add the **GitHub** connector and approve it on GitHub. Then open it, and turn on **Allow all sprites**.
7. **For `git`** (clone, pull, push):
   1. On GitHub, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the repositories your sessions may reach, with **Contents: Read and write**. Add **Workflows: Read and write** only if agents may change `.github/workflows`.
   2. Put it in the form git needs. This asks for it without showing it, and prints what to paste:

      ```bash
      read -rs t; printf 'x-access-token:%s' "$t" | base64 | tr -d '\n'
      ```
   3. At Fly, add a **Custom API** connector:

      | Field | Value |
      | --- | --- |
      | Base API URL | `https://github.com` |
      | Access token | what the command printed |
      | Authentication method | **Header** |
      | Header prefix | `Basic`, in place of `Bearer` |
   4. Open it, and turn on **Allow all sprites**.

Nothing is left to do in the Sprites: the plugin finds both connectors by itself. A session that is open already has them once its Sprite slept and woke.

### Each project

8. **Its setup script.** In a session of the project, ask the agent to "set this project up on Fly Sprites", and approve when it asks for Admin. Or write the script yourself, as [below](#setup-scripts).
9. **Where its sessions start.** In the project's **Session defaults**, choose a scratch folder on the machine, or have the agent do it with step 8. A project's own defaults win over its workspace's, so each project that has some needs this.
10. **A check.** Start a new session there and ask its agent to run this, with a private repository of yours:

    ```bash
    gh auth status && gh pr list -R you/shop && git ls-remote https://github.com/you/shop HEAD
    ```

### When it doesn't work

| What you see | What to do |
| --- | --- |
| New sessions still start on Pi's own computer | The project's own **Session defaults** name another place: step 9 |
| A new session's folder is empty | The project has no setup script, or none that worked yet: its output is in the machine's Settings |
| `this token cannot choose a sprite name covered by a grant or access policy` | A connector gives access by a **Name Prefix**: turn on **Allow all sprites** in its place, in both |
| `could not read Username for 'https://github.com'` | The Custom API connector isn't there, or lets no Sprite in: step 7 |
| `could not read Username for 'http://sprite.internal'` | GitHub refused the connector's token: it was pasted without step 7's command, its prefix isn't `Basic`, or it ended |
| `Write access to repository not granted`, or `Repository not found` | The token doesn't cover that repository: add it to the token on GitHub, which changes nothing at Fly |
| `gh` asks for `gh auth login` | The GitHub connector isn't there, or lets no Sprite in: step 6 |
| `a session shows one site at a time` | Another port is shown already: have the agent close it first |
| "Nothing to see yet" at a site's address | No site runs on that port any more: ask the agent to start it, then reload |
| Fly refuses you at a site's address | You are signed in to Fly as someone who is no admin of the organization of step 1 |
| An agent's run ends with "No model is configured" | The project's own **Session defaults** have no model: choose one there |
| Sessions can't reach their Sprites | The access to Fly ended: **Use another token**, in the machine's Settings |

In a session, `sprite-env connectors list` shows the connectors its Sprite may use under `connections`, and those that keep it out under `restricted`.

### What to renew

- **The GitHub token of step 7** ends on the date you gave it. Make a new one, put it in the same form, and replace it in the connector.
- **The access to Fly** has its end in the machine's Settings.

## Setup scripts

A project's setup script says what its sessions start with. It runs once, in a Sprite apart, and each new session starts with a copy of the disk it left, a few seconds later.

```bash
mise use -g node@26
git clone https://github.com/you/shop repo
cd repo
npm ci
```

- **Ask an agent for it:** "set this project up on Fly Sprites". It writes the script, reads what it printed and corrects it until it works. It needs Admin in the project for that, which it asks you for once.
- **Or write it yourself,** in the machine's Settings, under **Setup scripts**. Its last output is there too.
- **It runs again** when it changes, when you press **Run it again**, and, behind a session that starts, once it is two days old.
- **When it fails,** new sessions start with what the last version that worked made.
- **A session that starts while a new script runs** waits for it. Sessions already open stay as they are.
- **A project without one** uses that of the nearest place above it, such as its workspace. With none above either, sessions start with an empty folder.

It is run with `bash -eo pipefail` in the empty folder that becomes each session's own, as a user with `sudo`, for 15 minutes at most. What it writes stays, what it starts doesn't.

**Write no secret in it, nor to the disk:** whoever may see the project can read the script and its output, and every session gets a copy.

### GitHub in a Sprite

With the connectors of steps 6 and 7, agents, terminals and setup scripts use `git` and `gh` as anywhere, and a script needs no line for it.

- **Commits** are in the name of the GitHub account of step 6, unless the Sprite's git settings name someone.
- **Any session** may read and write all the repositories of the two sign-ins, whatever its project. Protect the branches that deploy something: a rule of GitHub's holds for sessions too.
- **A sign-in by hand** in a Sprite (`gh auth login`, `GH_TOKEN`) is what `gh` uses there instead. `git` keeps to its connector.
- **What doesn't work:** attaching files to a release, Git LFS, and a push of more than 32 MB.

## Seeing a site

1. Ask the session's agent to run the site and give you its address ("start the site and forward its port").
2. Open the address, on a computer or a phone. The first time, sign in to Fly with an account that is an **admin** of the organization of step 1. Nobody else gets in.
3. Ask the agent to close it when you are done, or close it in the **Port forwards** of Pi's Settings.

The agent uses Pi's own port forwards, so there is nothing to set up. A site that listens only to its own machine works, as development servers do, with the updates they send to an open page.

- **One site at a time in a session.** Fly gives a Sprite one address that is short enough to exist. Two sessions may show the same port, each at its own.
- **After a sleep,** opening the address wakes the Sprite, and the site goes on where it was. When Fly had to stop the Sprite, or its disk was copied, the page says that no site answers: ask the agent to start it again.
- **Pi can't make it public.** Its access to Fly doesn't allow it. In Fly's dashboard you can, and Pi doesn't show that.
- **Only an agent opens one.** In Settings, Pi can't know which session's port you mean.
- **The Sprite's `http` service** is what has the address. A project that runs something of its own in it keeps it, and its port can't be shown.

## What it costs

Fly bills a Sprite's CPU and memory while it is awake, and its disk always. That includes one per setup script, which sleeps once it ran. Nothing here limits what is spent: Fly lets only a token with full access set a [spend limit](https://docs.fly.io/sprites/sprites-2/spend-limits), and this one's has less. Set one on a Sprite's page in Fly's dashboard; each Sprite has its own.

| It wakes a Sprite | It lets it sleep |
| --- | --- |
| A command or file tool of an agent | A terminal left open at its prompt, looked at or resized |
| A key typed in a terminal | The session's page left open |
| Opening a session's page: its agent's instructions are read again | Another session's work |
| Opening a site's address, signed in | A visit to a site's address by someone who isn't signed in |
| A restart of Pi, if a terminal is open there | A restart of Pi, otherwise |

Pi disconnects after a minute without work, and Fly puts the Sprite to sleep 30 seconds later. A terminal that runs a program keeps it awake for 15 minutes after its last output. What an agent left running in the background sleeps with the Sprite.

**Close a site's page when you are done with it.** Fly keeps a Sprite awake while a connection to it is open, and development servers hold one to each page they update. Awake with a small site and nobody looking, a Sprite used 0.3 to 0.4 GB of memory and next to no CPU: about $0.01 an hour at Fly's prices, and $0.02 for each GB a larger one uses. How long a forgotten tab keeps one awake wasn't measured.

`PI_FLY_SPRITES_IDLE` and `PI_FLY_SPRITES_PROGRAM_IDLE`, in the environment of Pi's server, change the two, in seconds.

## Where the token goes

- **Not kept:** Pi asks Fly for a narrower one at once, and keeps that in its vault. It reaches only Sprites whose names start with `pi-sandbox-`, to make, run, copy and delete them.
- **Sent to Fly alone,** by Pi's server. A session's agents reach their Sprite through it, and never have the token.
- **When it ends,** Sprites stay, out of reach until the machine's Settings get another one.

## Its limits

- Files and Changes show a session's own folder, not the rest of its Sprite. Its agents and its terminals see it all.
- Whoever may work on the machine may work in any of its Sprites, as on every machine of Pi: they keep sessions out of each other's way, not people.
- A duplicated session works in the first one's Sprite, which stays until both are deleted. Open the duplicate once before you delete the first, or the Sprite goes.
- A session's folder isn't the one its setup script ran in, which leads to it. What compares full paths may notice: for a Python package installed in place, `uv sync --reinstall-package <name>` in the session mends it.
- Deleting the machine leaves its Sprites at Fly.
- Sprites 2 runs in Virginia only, and Fly's SOC 2 report and EU data processing terms don't cover it yet.
- `git` has one GitHub token, and a fine-grained one is for one account or organization.

## Working on it

| File | What it does |
| --- | --- |
| `routing.ts` | Many Sprites as one machine: Pi asks for paths, and the path says which |
| `parking.ts` | Lets a machine sleep: ends its connection, and keeps open terminals and watched folders for the next one |
| `boxes.ts`, `store.ts`, `places.ts` | Each session's Sprite, its project's setup script, and what is deleted when |
| `agent-tools.ts` | The agents' tools over the setup script |
| `sprites.ts`, `flow.ts` | The calls to Fly, and asking for the token |
| `forwards.ts`, `preview.ts` | Pi's port forwards: what a Sprite's address shows, and the program in front of the site |
| `github.ts` | The program in each Sprite that has `git` and `gh` go through Fly's connectors |
| `server.ts`, `worker.ts`, `web.tsx` | The three sides of the plugin |

`npm run check`, `npm test` and `npm run test:browser`. The tests need Linux and a user who may make namespaces: `test/fly.ts` is the imitation of Fly, and `test/stand-in.ts` a Sprite's disk and its sleep. `SPRITES_API_URL` names another Fly.

Starting pi-env in a Sprite, and reaching it from a worker, follow Fly's [pi-roam-sprites](https://github.com/superfly/pi-roam-sprites) (MIT).
