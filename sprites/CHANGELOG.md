# Changelog

## [0.5.1]

- Comes with the repository's other plugins, as one source.

## [0.5.0]

- Sites open from a session: an agent's port forwards work on this machine, at the private address Fly gives each Sprite. Two sessions may show the same port. Nothing of a site goes through Pi, and Fly needs no new token.

## [0.4.0]

- Renamed `etiennecrb.sprites`, from `etienne.fly-sprites`: Pi keeps nothing it had under the old name.
- `git` and `gh` reach GitHub from every Sprite through Fly's connectors, without a token in it. Commits are in the name of their account.
- The README says every step from an empty Fly organization to a session that opens a pull request, and what to do when one doesn't work.

## [0.3.0]

- Setup scripts in place of templates: a project's script runs once in a Sprite apart, and its new sessions start with a copy of what it made. It runs again when it changes and when it is two days old. A template is forgotten: write a script for what it had.
- Tools for agents to read a project's setup script, write it and hear how it ran. Writing needs Admin in the project.

## [0.2.0]

- A template for each project or workspace, in place of one for the whole machine. A project without one uses that of the nearest place above it. The one a machine had is forgotten: set it again.
- A session that Pi refuses to make leaves no Sprite behind.
- A new Sprite's folder is set up once when Pi and the session's agent connect at the same moment: one of the two failed.

## [0.1.0]

- One machine with a Fly Sprite per session behind it, which sleeps while nobody works in it and goes with its session.
- A session's sandbox as the template new ones start with.
