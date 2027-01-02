# Config

Pi's workspaces as a file in git: a new Pi is filled from it, and once a day a Pi writes itself back to it.

## The two files

Both are in the Pi's config folder, beside `pi.json` (`~/.config/pi/server/default/`).

**`etiennecrb.cfg.workspaces.json`** is the content. The plugin writes it; you may too.

```json
{
	"workspaces": {
		"Home": {
			"folder": "~/Workspace",
			"mcpServers": { "notes": { "url": "https://mcp.example.com" } },
			"projects": {
				"Garden": { "folder": "~/Workspace/garden", "repository": "git@github.com:someone/garden.git" }
			}
		}
	}
}
```

- A project is in `workspaces`, or in another's `projects`. `~/` is the home of the Pi's user, so one file fits several machines.
- A project without a `folder` starts its sessions in scratch folders.
- `sandbox` is there for a project that works in sandboxes of the [Sprites plugin](../sprites/README.md): `"sandbox": { "setup": "git clone https://github.com/someone/shop\n" }`. Its `setup` is the project's own setup script, which says what repository it works on. Without one it is `{}`. The machine isn't in the file, as only a person gives one its access to Fly: on a new Pi, such projects use scratch folders on this device until you make the machine, and have their scripts and their place on it within five minutes of that.
- An MCP server is written as in `mcp.json`: a `url`, or a `command` with `args` and `cwd`; `alias` if it has one. `mcpServers` at the top are Global's.
- `settings` holds Global's switches: coding tools, subagents, skills, prompt templates and `AGENTS.md` files.

**`etiennecrb.cfg.json`** says where the backup goes. Without it there is none, and the first file still fills a Pi.

```jsonc
{
	"repository": "someone/setup",
	"path": "pi/etiennecrb.cfg.workspaces.json", // the file in that repository
	"at": "04:00" // the hour, in the machine's time zone; 04:00 when left out
}
```

## Filling a Pi

At each start, and when the file changes, what it names and the Pi lacks is made, and each repository is cloned while its folder is empty. A repository on GitHub uses `gh`'s sign-in, for the clone and for later pulls and pushes; any other needs a git sign-in of its own.

- **It only adds.** What is there already, by its name, is left as it is. Taking an entry out of the file removes nothing.
- **Once.** What you delete or rename in Pi doesn't come back, even from an older file.
- `pi-roam config check` says which entry couldn't be made, and why. A repository that can't be cloned is in the server's log instead, and tried again at the next start or backup.

## Backing up

It needs GitHub's `gh`, signed in as the Pi's user. With a fine-grained token, give it that repository with **Contents** and **Pull requests** to write and **Actions** to read. The first backup comes within five minutes of the sign-in, then one a day.

When something changed, it opens a pull request from the branch `config-backup`, waits for its workflows, and merges it when all pass. Otherwise it leaves it open, and brings it up to date the next day. It merges by rebase, else as the repository allows.

The merge is a push like any other. If a push deploys this Pi, leave the file out of what starts that workflow (`paths: ["!pi/etiennecrb.cfg.workspaces.json"]`, after the others): a deploy would stop the agents for what this Pi has already.

It stops, and says why in `pi-roam config`, when:

- the file was changed in the repository and this Pi doesn't have that yet, since a backup would undo it;
- something in the workspaces file couldn't be made here, since a backup would lose it;
- something looks like a secret. That is a guess at what tokens look like: never write one in an MCP server's arguments.

One Pi alone should back up to a file.

## What isn't in it

Sessions, documents and everything people make; sign-ins, which each new Pi asks for again; roles, and whether a project is private; models and instructions; what is archived; plugins, which `pi.json` lists.

## Working on it

`npm run check` and `npm test`, which fills a real Pi and stands in for GitHub.
