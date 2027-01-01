# Planner records

The [domain model](../src/model.ts) is authoritative for Entry, Row, Widget and validation. Each Entry has id, kind, title and day. Dates are calendar strings in yyyy-MM-dd form. Times use HH:mm. Optional properties can be absent in older data.

| Kind    | Rules and relationships                                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task    | An empty due day is allowed. blockDay can differ from day. source links to the previous occurrence and goalId identifies an optional goal. Steps, priority, pin, tags, list, estimate, repeat and completion timestamp are separate fields. |
| Event   | Requires a day. An empty start means all day. Recurrence projects occurrences from one series.                                                                                                                                              |
| Habit   | Logs map dates to nonnegative values. Period, target, unit, eligible weekdays, grace and pause control tracking.                                                                                                                            |
| Goal    | Manual progress or checklist plus one optional JPEG data URL. Calculate checklist progress when steps exist.                                                                                                                                |
| Journal | One personal entry per date in the local workflow. Mood ranges from 0 to 4, with -1 or absence treated as unrated.                                                                                                                          |
| Profile | Account-specific preferences and ordered Widget objects with a name, optional width and visibility. Never grant access to a profile.                                                                                                        |

## Local storage

Dexie opens dayvale-ACCOUNT with a rows table indexed by id and dirty. Row wraps Entry as data with version, optional ownership and sharing metadata, dirty operation ID, baseData, conflict and remote copy. Local Trash uses removed and deletedAt. Expiry retains a minimal marker. Drafts, last export time and alert choices live outside the rows table.

A global cloud item ID may collide across imports into different accounts. Cross-account copy handling remains Phase 4 work. Never assume a task-to-goal reference grants visibility.

## PostgreSQL

[Drizzle](../backend/schema.ts) defines the dayvale schema. [The migration](../drizzle/0000_dayvale.sql) creates these tables.

| Table    | Key and use                                                                             |
| -------- | --------------------------------------------------------------------------------------- |
| members  | Lowercase email allowlist matched to a verified managed identity.                       |
| items    | Global text id, account owner, JSON entry, version, removed flag and private photo key. |
| grants   | Item and recipient pair with view or edit permission.                                   |
| receipts | Actor and operation pair records the committed version for replay.                      |
| garbage  | Path of a replaced object awaiting post-commit deletion.                                |

Generate reviewed migrations with npm run db:generate only for schema changes. Keep migration SQL, journal and snapshots together. Exercise the migration sequence with PGlite before proposing an authorized hosted migration. Managed Auth tables are external.
