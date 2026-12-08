# personal/

Local-only overlay for Things features that are not ready (or not intended) for the official Raycast extension.

Same overlay rules as `modification/` (`package.json` merge, `CHANGELOG.md` insert, `patches/`, plain file copy). Applied after `modification/` when you pass `--personal`.

```sh
npm run personal              # build with personal/, then live reload
npm run build -- --personal   # assemble + compile once
npm run build -- --personal --latest
```

`npm run publish` never includes this folder.

## Commands

| Command                              | What it shows                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Show Anytime (w/ No Start Date) List | AppleScript Anytime list, open to-dos with no When date (always JXA, not the SQL anytime query).         |
| Show Deadlines List                   | Open to-dos with a real deadline, via JXA (skips Trash and recurring placeholders), grouped by due date. |
| Show Links List                       | Domains with linked open to-dos; drill into path/URL for sublinks and tasks by list. |

Ideas that need the Things SQLite database (evening split, reminder filters) are noted in `CONSIDERING/database-access.md`.
