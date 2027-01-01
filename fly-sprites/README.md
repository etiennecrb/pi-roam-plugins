# Fly Sprites

One machine for a project, and behind it a [Fly Sprite](https://docs.fly.io/sprites) of its own for each session: made when the session starts, asleep while nobody works in it, deleted with the session.

**Young,** so this source doesn't load it yet: it is no part of `chord.plugins`. Its parts were tried with the real Fly, and its tests run a real Pi against an imitation of Fly's API.

## Using it

1. If the organization never had a Sprite, make a first one, as Fly's dashboard says. Then make a token there for an organization on Sprites 2: `https://fly.io/dashboard/<org>/sprites/tokens`.
2. In a project's Settings, **+ New**, **Machines**, **Fly Sprites**, and paste it.
3. In a project's **Session defaults**, choose a scratch folder on that machine. New sessions then start there. One machine, and so one token, serves every project below it.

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

### Private repositories

Fly can keep a GitHub token and add it to what a Sprite sends, with a [connector](https://docs.fly.io/sprites/concepts/connectors). No Sprite ever has the token, and `git` clones and pushes as usual.

1. Make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the repositories your sessions may reach, with **Contents: Read and write**.
2. Put it in the form git needs: `read -rs t; printf 'x-access-token:%s' "$t" | base64 | tr -d '\n'`, then paste it and press Enter.
3. In Fly's dashboard, add a **Custom API** connector: `https://github.com` as its URL, the result as its token, **Header**, and the prefix `Basic`.
4. Give it access by the name prefix `pi-sandbox-`.
5. Start the setup scripts that need it with:

   ```bash
   gateway=$(sprite-env connectors list | jq -er '.connections[] | select(.base_api_url == "https://github.com") | .gateway_base_url')
   git config --global "url.$gateway/.insteadOf" https://github.com/
   ```

Every session's Sprite may then read and write all the token's repositories, whatever its project. One push takes 32 MB at most.

## What it costs

Fly bills a Sprite's CPU and memory while it is awake, and its disk always. That includes one per setup script, which sleeps once it ran. Nothing here limits what is spent: Fly lets only a token with full access set a [spend limit](https://docs.fly.io/sprites/sprites-2/spend-limits), and this one's has less. Set one, or an alert, in Fly's dashboard.

| It wakes a Sprite | It lets it sleep |
| --- | --- |
| A command or file tool of an agent | A terminal left open at its prompt, looked at or resized |
| A key typed in a terminal | The session's page left open |
| Opening a session's page: its agent's instructions are read again | Another session's work |
| A restart of Pi, if a terminal is open there | A restart of Pi, otherwise |

Pi disconnects after a minute without work, and Fly puts the Sprite to sleep 30 seconds later. A terminal that runs a program keeps it awake for 15 minutes after its last output. What an agent left running in the background sleeps with the Sprite.

`PI_FLY_SPRITES_IDLE` and `PI_FLY_SPRITES_PROGRAM_IDLE`, in the environment of Pi's server, change the two, in seconds.

## Where the token goes

- **Not kept:** Pi asks Fly for a narrower one at once, and keeps that in its vault. It reaches only Sprites whose names start with `pi-sandbox-`, to make, run, copy and delete them.
- **Sent to Fly alone,** by Pi's server. A session's agents reach their Sprite through it, and never have the token.
- **When it ends,** Sprites stay, out of reach until the machine's Settings get another one.

## Its limits

- Files and Changes show a session's own folder, not the rest of its Sprite. Its agents and its terminals see it all.
- Whoever may work on the machine may work in any of its Sprites, as on every machine of Pi: they keep sessions out of each other's way, not people.
- A duplicated session works in the first one's Sprite, which stays until both are deleted. Open the duplicate once before you delete the first, or the Sprite goes.
- Deleting the machine leaves its Sprites at Fly.
- Sprites 2 runs in Virginia only.

## Working on it

| File | What it does |
| --- | --- |
| `routing.ts` | Many Sprites as one machine: Pi asks for paths, and the path says which |
| `parking.ts` | Lets a machine sleep: ends its connection, and keeps open terminals and watched folders for the next one |
| `boxes.ts`, `store.ts`, `places.ts` | Each session's Sprite, its project's setup script, and what is deleted when |
| `agent-tools.ts` | The agents' tools over the setup script |
| `sprites.ts`, `flow.ts` | The calls to Fly, and asking for the token |
| `server.ts`, `worker.ts`, `web.tsx` | The three sides of the plugin |

`npm run check`, `npm test` and `npm run test:browser`. The tests need Linux and a user who may make namespaces: `test/fly.ts` is the imitation of Fly, and `test/stand-in.ts` a Sprite's disk and its sleep. `SPRITES_API_URL` names another Fly.

Starting pi-env in a Sprite, and reaching it from a worker, follow Fly's [pi-roam-sprites](https://github.com/superfly/pi-roam-sprites) (MIT).
