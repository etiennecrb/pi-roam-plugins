# Changelog

## [0.1.0]

- Renamed `etiennecrb.cfg`, from `etienne.config-backup`: Pi keeps nothing it had under the old name.
- A new Pi is filled from a file: its workspaces, their projects, repositories and MCP servers, and Global's switches.
- Once a day the Pi is written back to that file in a GitHub repository, by a pull request merged once its checks pass.
- The merge is by rebase, else as the repository allows. It no longer says `[skip ci]`: leave the file out of what starts a deploy.
- At a Pi's first start, Global's switches wait for Pi to have made what holds them, instead of failing until the next start.
- A project whose sessions start in scratch folders, as in a sandbox, is in the file with all that is in it. It was left out, with its projects.
- The file has the setup script of a project that works in sandboxes of the Sprites plugin, and so its repository. A new Pi gives each its script once there is a machine.
