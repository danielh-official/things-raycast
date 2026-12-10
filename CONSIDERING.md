# Considering

## Features

- [x] Key-value pairs in item notes — Show K/V Pair List + Bulk Apply K/V Pair + Add/Edit form fields when `enableKv` is on; project notes inherited for filtering; configurable prefix/equator
- [ ] Journaling and/or date recognition in notes
- [ ] Habit tracking with todos
- [x] Show Last Created List — in `personal/` (grouped by creation day, oldest first; excludes future When)
- [x] Show Logbook List — in `personal/` (grouped by logged day, newest first; SQL pagination, Requires DB)
- [x] Show Anytime (W/ No Start Date) List — in `personal/`
- [x] Show Deadlines List — merged upstream (removed from `modification/`)
- [x] Show Links List — in `personal/` (group by URL path; detail: sublinks + tasks by list)
- [x] Show Today (Now) List / Show Today (This Evening) List — in `personal/` (`startBucket`; gated on DB preference)
- [x] Show Today (W/ / W/o Reminder Times) List — in `personal/` (`reminderTime` + sections; gated on DB preference)
- [x] Show progress circle for projects and checklists — in `personal/` (DB when preference on; omitted when off); pace vs deadline when due
- [x] Show Projects List / Show Checklists — in `personal/` (Requires DB; progress + pace; View Items index, project headings as sections)
- [x] Show Repeating List — in `personal/` (Requires DB; templates only); other views hide templates (DB ids; JXA fallback = year-4001 due)

## Meta

- [x] Streamline scripts by using `--` (e.g., npm run build -- --vanilla)
- [x] Add a personal folder and script for using features that have not been released to the official Things Raycast extension
