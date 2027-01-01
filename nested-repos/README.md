# Nested repositories

Pi's Changes pane shows the repository a session's folder is in. This makes it work for a folder that is in none but has
some below it, such as a product's `web` and `api`: their changes show together, as if they were one repository.

- **Found by themselves,** up to two levels below the session's folder: `web` and `services/api`, not `a/b/c`. Hidden
  folders, `node_modules` and symbolic links are never looked into, nor is a repository for others inside it.
- **Uncommitted** has the changes of every repository in one tree, each file under its repository's folder.
- **Branch** has the commits of every repository in one list, newest first, each starting with its repository's name.
  Each repository is compared with its own default branch. A span of commits takes what each repository has in it.
- **The head** says the branch of each repository that has changes.
- **Comments,** yours and the agent's, work on any file, by its path from the session's folder (`web/src/index.ts`).

A session inside a repository sees what it always did: this one only answers where no other version control does.

## Limits

- Comments belong to the folder they were made from: those made here don't show in a session opened in `web` itself.
- At most 200 commits in all, the newest, as Pi shows for one repository, and at most 500 folders are looked into.
- A repository whose work tree is set to be elsewhere (`core.worktree`) is left out.

## Working on it

`find.ts` finds the repositories, `combined.ts` makes one stack of theirs, and `backend.ts` answers Pi's reviews with it,
each repository read by Pi's own git backend. That one is found by its name, `git`: if Pi renames it, these folders show
no changes, as without the plugin. `npm run check`, `npm test` and `npm run test:browser`.
