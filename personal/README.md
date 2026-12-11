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

| Command                              | What it shows                                                                                                                                                                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Show K/V Pair List                   | Fields from open to-do notes (`@key=value`); status filter (All / Inbox / Today / …; empty fields hidden); drill into values then tasks by list (tag filter). Project notes inherited. Subtitle: Requires K/V (off by default). When enabled, Add/Edit To-Do gain K/V field+value controls. |
| Bulk Apply K/V Pair                  | Pick multiple open to-dos and one field + values; merges markers into each note without wiping other text. Subtitle: Requires K/V.                                                                                                                                                          |
| Show Last Created List               | Open to-dos except future When dates; grouped by creation day, oldest first (JXA).                                                                                                                                                                                                          |
| Show Logbook List                    | Logbook to-dos; grouped by logged day, newest first; SQL pages as you scroll. Subtitle: Requires DB.                                                                                                                                                                                        |
| Show Anytime (W/ No Start Date) List | AppleScript Anytime list, open to-dos with no When date (always JXA, not the SQL anytime query).                                                                                                                                                                                            |
| Show Links List                      | Domains (and app URL schemes like `things:///`) with linked open to-dos, Upcoming excluded; status filter (All / Inbox / Today / Anytime / Someday); drill into path/URL for sublinks and tasks by list.                                                                                    |
| Show Today (Now) List                | Today to-dos that are not This Evening (`startBucket ≠ 1`). Subtitle: Requires DB.                                                                                                                                                                                                          |
| Show Today (This Evening) List       | Today to-dos marked This Evening (`startBucket = 1`). Subtitle: Requires DB.                                                                                                                                                                                                                |
| Show Today (W/o Reminder Times) List | Today without `reminderTime`, sectioned Now / This Evening. Subtitle: Requires DB.                                                                                                                                                                                                          |
| Show Today (W/ Reminder Times) List  | Today with `reminderTime`, sectioned Morning / Afternoon / Evening / Night. Subtitle: Requires DB.                                                                                                                                                                                          |

Commands that need the database or K/V markers always appear (root search subtitle `Things (Requires DB)` / `Things (Requires K/V)`); with the preference off they open a screen that links to extension preferences. Raycast cannot hide commands at runtime from a preference (`disabledByDefault` only applies on install), so this is labeled via subtitle.
