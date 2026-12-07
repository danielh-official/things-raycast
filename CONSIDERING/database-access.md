# Filters that need the Things database

AppleScript/JXA can list Today and Anytime and read `activationDate` (When), but it cannot tell **This Evening** from daytime Today, and it cannot read **reminder times**. Those live only in Things’ SQLite database (the same path as the extension preference “Use unofficial API” / Full Disk Access).

Gate any of the commands below on that preference (or equivalent). When it is off, show a clear empty/error state that asks the user to enable database access.

## Show Now / Show This Evening

Split the Today list using the DB column `startBucket`:

| Command           | Filter                   |
| ----------------- | ------------------------ |
| Show Now          | Today, `startBucket = 0` |
| Show This Evening | Today, `startBucket = 1` |

There is no “Evening” list and no `evening` property in the scripting dictionary. Setting evening still works via the URL scheme (`when=evening`); only reading it back needs the DB. Community CLIs (things-cli, things.py) document the same `startBucket` split. Sorting in the app is roughly `startBucket`, then `todayIndexReferenceDate`, then `todayIndex` — the Raycast extension’s schema today does not require `startBucket` or `todayIndexReferenceDate`, so personal code would read those columns itself.

## Show Today with / without reminder times

| Command                       | Filter                             |
| ----------------------------- | ---------------------------------- |
| Show Today w/ Reminder Times  | Today, `reminderTime` set          |
| Show Today w/o Reminder Times | Today, `reminderTime` null / unset |

No reminder property in AppleScript; private experimental JSON does not expose it either. things.py documents `reminderTime` as a packed integer time on `TMTask`.

## Related (done without the DB)

**Show Undated List** (`personal/`, AppleScript path): Anytime where `activationDate` is empty — that is “no When date,” which still allows a deadline. Implemented without database access.
