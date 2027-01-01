# Dayvale product behavior

The following requirements describe the current local planner and the implemented pilot contract. Live hosting and provider integration remain unverified.

| Area      | Acceptance example                                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today     | Selecting another date updates priorities, schedule and reflection. Three pinned tasks fill the priority slots. Reject a fourth for that date without a partial write.                                              |
| Tasks     | Inbox shows unfinished undated tasks. Overdue shows unfinished tasks due before today in the planner zone. Rescheduling preserves separate blocks unless the user moves them.                                       |
| Repeats   | Completing a private repeat creates at most one local successor. Reset its checklist, completion timestamp and pin. Undo restores the predecessor and removes the generated copy together.                          |
| Calendar  | Show month, week and day. All-day events have no timed duration. Timed items default to 30 minutes unless an end or estimate applies. Warn on overlaps and allow saving. Recurring event edits apply to the series. |
| Reminders | Show all current alerts while open. A 00:10 event with 30 minutes of notice appears the previous evening. Snooze for five minutes or dismiss one occurrence.                                                        |
| Habits    | Sum eligible log dates for daily, weekly and monthly targets. Respect pause, grace and selected weekdays. Historical results currently use the current rule.                                                        |
| Goals     | Checklist progress takes precedence over manual progress. One compressed photo is supported. A linked task can supply a next action without changing the progress formula.                                          |
| Journal   | Allow one personal reflection per date with an optional mood. Restore an unsaved private draft after reload.                                                                                                        |
| Review    | Use actual completion timestamps in the selected zone. Show older unknown dates separately. Honor the preferred first weekday when planning next week.                                                              |
| Recovery  | Reject invalid imports and stale previews before writing. Re-import the same backup without duplicates. Offer local Undo for 12 seconds and Trash for 30 days.                                                      |
| Sharing   | Approved members may view or edit an individual grant. Only the owner can delete, grant or revoke. Profiles cannot be shared.                                                                                       |

## Synchronization

- A rejected entry must remain editable without holding up unrelated writes. Offline changes survive authentication failure and account switches. Refuse to clear an account with pending changes or drafts.
- Review both sides of conflicting edits after reload. Keep unsynced work until the service confirms a write or the user explicitly discards it. Recheck grants even for unchanged versions.
- Completing one private occurrence on two devices creates one successor. A fourth pin and a second journal for one date remain recoverable locally. Accept only three pins and one journal per owner and date on the service.
- Preserve identity on a tagged same-account restore. Across accounts remap linked IDs consistently so repeating an import creates no duplicates.

## Release checks

Use [the testing guide](docs/TESTING.md) to reproduce Sunday planning, restore into a blank profile and simulate two devices. Keep older backup versions readable. Verify keyboard navigation, visible focus, narrow layouts and offline reopening for UI changes.

See the [roadmap](ROADMAP.md) for outstanding work, including cloud recovery and background notifications.
