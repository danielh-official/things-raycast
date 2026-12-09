# Filters that need the Things database

AppleScript/JXA can list Today and Anytime and read `activationDate` (When), but it cannot tell **This Evening** from daytime Today, and it cannot read **reminder times**. Those live only in Things’ SQLite database (the same path as the extension preference “Use unofficial API” / Full Disk Access).

Gate any of the commands below on that preference (or equivalent). When it is off, show a clear empty/error state that asks the user to enable database access.

## Show Today (Now) / Show Today (This Evening) — done in `personal/`

Split the Today list using the DB column `startBucket`:

| Command                          | Filter                               |
| -------------------------------- | ------------------------------------ |
| Show Today (Now) List            | Today, `startBucket ≠ 1` (0 or null) |
| Show Today (This Evening) List   | Today, `startBucket = 1`             |

Commands are always registered; if **Read directly from Things database** is off, they show `DatabaseRequiredView` with **Open Extension Preferences**. There is no “Evening” list in AppleScript; setting evening still works via `when=evening`. Community CLIs document the same `startBucket` split.

## Show Today with / without reminder times — done in `personal/`

| Command                                  | Filter / sections                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| Show Today (W/o Reminder Times) List     | Today, no `reminderTime`; sections **Now** / **This Evening** (`startBucket`)     |
| Show Today (W/ Reminder Times) List      | Today, `reminderTime` set; sections Morning / Afternoon / Evening / Night by hour |

`reminderTime` is packed as `hour<<26 | minute<<20` (things.py). Periods: Morning 12 am–11:59 am, Afternoon 12 pm–3:59 pm, Evening 4:00 pm–7:59 pm, Night 8:00 pm–11:59 pm. Same DB gate as the Now/Evening commands.

## Related

**Show Undated List** (`personal/`, AppleScript path): Anytime where `activationDate` is empty — that is “no When date,” which still allows a deadline. Implemented without database access.

**Progress circles** (`personal/` enrichment on list rows): project and checklist rings need the DB for completed/total counts. When **Read directly from Things database** is off, rings are omitted and lists still work. With a deadline, a pace accessory (tasks/days ahead or behind) uses When or creation → due.

**Show Projects List / Show Checklists** (`personal/`): open projects, or open to-dos that have checklist items. Gated with `DatabaseRequiredView` (same preference). **View Items** drills into project to-dos (Things headers → list sections) or checklist lines; same DB preference.

**Show Repeating List** (`personal/`): open repeating **templates** (masters: `rt1_recurrenceRule` set, `rt1_repeatingTemplate` null), including paused templates (still masters). JXA cannot distinguish templates from instances, so this command uses `DatabaseRequiredView` when DB is off. Personal `TodoList` and project **View Items** hide masters when DB is on (instances stay); without DB, `TodoList` only drops the year-4001 due-date heuristic (same as Show Deadlines).
