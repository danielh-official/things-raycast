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

## Show Today with / without reminder times

| Command                       | Filter                             |
| ----------------------------- | ---------------------------------- |
| Show Today w/ Reminder Times  | Today, `reminderTime` set          |
| Show Today w/o Reminder Times | Today, `reminderTime` null / unset |

No reminder property in AppleScript; private experimental JSON does not expose it either. things.py documents `reminderTime` as a packed integer time on `TMTask`.

## Related (done without the DB)

**Show Undated List** (`personal/`, AppleScript path): Anytime where `activationDate` is empty — that is “no When date,” which still allows a deadline. Implemented without database access.
