# Dayvale roadmap

## Current milestone

Phase 4 is complete in local simulations. Keep Neon and Cloudflare disconnected until a separate decision authorizes Phase 5. See [verification](docs/TESTING.md) and [change history](CHANGELOG.md).

## Phase 1 · Core planner

The original baseline at 4f77605 captured the local planner, optional pilot service and legacy HTML. The historical seven-test result predates recovery, scheduling and contract checks. Current tests are listed in the verification guide.

## Phase 2 · Local data protection

- [x] **Baseline.** Review ignored files, commit source and migrations without credentials or personal exports, and add a repeatable check for tests, production build, Worker compilation and browser suites.
- [x] **Backup v2.** Keep v1 and Planner.html readers. Include version, export date, counts, personal records, embedded goal images and optional layout/preferences. Map preferences to the destination account. Exclude credentials, grants and other people's entries. Warn about unsaved drafts and unresolved changes.
- [x] **Import preview.** Show new, identical, changed, invalid and deleted-ID matches before writing. Check the array before iterating. Validate field ranges, time order, supported recurrence values and journal dates. Offer skip or restore as a new copy where safe. Remap linked IDs together. Keep import atomic and show actual results.
- [x] **Undo and Trash.** Start with immediate undo and recoverable personal deletions. Define a retention period, for example 30 days. Current server deletion removes content and queues image removal. Preserve recoverable content separately before enabling cloud Trash. Never silently restore sharing rights.

**Exit test** — Create all five types, including a photo, a recurring checklist, habit logs and a reflection. Export, restore to a blank profile, compare values and settings, then repeat the import with zero duplicates. Delete and recover one record. A malformed file must leave existing data untouched.

## Phase 3 · Daily planning

- [x] **Overdue and inbox.** Use the existing unscheduled filter as the inbox. Add unfinished tasks due before today, sorted oldest first. Offer Today, Tomorrow, Pick date and Leave overdue. When moving a due date, ask whether to move a separate time block. Provide bulk undo.
- [x] **Weekly review.** Show completed work, open commitments, habit results and goals without a next action. Let the user choose next week's work and pin up to three priorities per day. Add completion timestamps for accurate reporting. Label older completion dates unknown.
- [x] **Calendar and reminders.** Warn on overlaps without blocking intentional ones. Show every due alert, support dismiss and snooze, and compare full dates in the chosen zone. Test a 00:10 event with a 30-minute reminder on the prior evening.
- [x] **Usability.** Check keyboard-only editing, focus after closing dialogs, large text, touch targets and small-screen navigation. Show the current workspace and most recent export date in Settings.

**Exit test** — Plan Monday from a busy Sunday, move three overdue tasks, leave one overdue, undo a move and reopen offline. Dates, blocks and priorities must still agree across Today, Tasks and Calendar.

## Phase 3.5 · Developer workflow

- [x] Add repository instructions, specialized skills, privacy exclusions and project references.
- [x] Share API contracts and validate environment templates.
- [x] Add strict local checks, coverage, CI configuration and dependency review.
- [ ] Confirm a hosted CI run when the repository owner authorizes publishing the workflow.

## Phase 4 · Make sync failures recoverable locally

- [x] Compare device and remote fields, preserve both through failed resolution, and show pending work and the last successful refresh.
- [x] Isolate rejected rows, replay lost acknowledgements, retry interrupted uploads and preserve edits made during a request.
- [x] Commit private repeat completion and its deterministic successor together. Serialize schedule checks by owner. Retain conflicting journals and excess pins for explicit review.
- [x] Distinguish same-workspace restores from destination-specific copies. Remap recurrence and goal links.
- [x] Support reauthentication, switching, protected clearing, permission changes and offline revocation on reconnect.

**Local exit test** — The [two-profile suite](tests/sync.mjs) exercises both reconnect orders against PGlite. [Database tests](tests/db.test.mjs) check upload rollback, receipts and access. [Backup tests](tests/backup.test.mjs) verify stable account mappings. Hosted execution remains a separate milestone.

## Phase 5 · Isolated staging and private pilot

1. **Prepare staging.** Use an isolated Neon environment with synthetic records, reviewed migrations and private image storage. Keep staging separate from production. Check the actual Auth issuer, token claims, verified-email lookup and permitted origins against the Worker implementation.
2. **Exercise the integration locally.** Follow the [pilot runbook](docs/DEPLOYMENT.md). Run the non-publishing cloud check and local Pages Worker. Test an owner, a second invited member and an unapproved account. Verify view, edit, revoke, removal and direct image access through the application.
3. **Deploy staging only.** Confirm the project, branch, origins and server-only settings first. The existing publish script uploads secrets and targets main. Add an explicit staging target or use an isolated staging project. Check that no private configuration reaches the browser bundle.
4. **Practice recovery.** Restore a database snapshot and corresponding images to an isolated environment. Check counts, permissions and photos. Rehearse reverting the app with a compatible schema. Document who can restore, the tolerated data loss and expected recovery time.
5. **Pilot for one week.** Use two real devices, including a phone. Test offline restart, expired login, simultaneous edits, interrupted uploads and a service-worker update. Track failures, oldest pending write, sync latency, transfer and storage use without logging journal text or tokens.

**Go live only when** access tests pass, no edits disappear, backups restore, the previous release can be recovered and unresolved writes are visible. Start with one account. Export the original local workspace from its original browser and origin, import once into the intended account, compare all five record types on a second device, then invite others. Keep the original backup and local copy through verification. If counts differ, stop imports and reconcile before retrying.

## Phase 6 · Analytics and insights

Use completion timestamps and historical habit rules for daily, weekly and monthly summaries. Label unknown dates and avoid counting postponed work as completed.

## Phase 7 · Advanced planning

| Order | Feature                    | Scope and decision point                                                                                                                                                                                         |
| ----- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Goals linked to tasks      | Task references and next actions are available locally. Add optional calculated progress. Prevent private task details appearing on a shared goal.                                                               |
| 2     | Search and review          | Search tasks, events, goals, habits and journal text locally. Respect account boundaries, revocation and journal privacy. Add date and mood filters.                                                             |
| 3     | Historical accuracy        | Version habit schedules by effective date, track breaks and support editing one occurrence or future repeats. Test month-end and daylight-saving changes.                                                        |
| 4     | Calendar interoperability  | One-way calendar file export and recurring events are available locally. Add background reminders only after defining delivery, permission and duplicate-alert behavior.                                         |
| 5     | Shared lists and galleries | Introduce a real list entity with explicit rules for future items, removal and ownership. Add multiple photos only after measuring storage, cleanup and restore costs.                                           |
| 6     | Scale when measured        | Benchmark 100, 1,000 and 10,000 records. If reads become expensive, add paged changes with deletion and revocation markers, lazy image loading and retry backoff. Never treat absence from one page as deletion. |

## Phase 8 · Personalization

Evaluate themes, reusable routines and accessible customization against pilot feedback. Preserve older layout and preference imports.

## Implementation map

- [App and workflows](src/main.tsx) — extract backup, reminders, review and conflict handling as they change.
- [Editor](src/Editor.tsx) and [domain rules](src/model.ts) — align editor, import and API validation.
- [Local sync](src/store.ts) and [planner service](backend/planner.ts) — retries, reconciliation, access and image lifecycle.
- [Schema](backend/schema.ts), [Worker](backend/worker.ts) and [deployment](scripts/deploy.mjs) — migrations, integration checks and environment separation.
- [Model](tests/model.test.mjs), [database](tests/db.test.mjs), [browser](tests/browser.mjs) and [sync](tests/sync.mjs) tests — regression coverage for each milestone.
