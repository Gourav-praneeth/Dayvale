# Dayvale roadmap
**1 January 2027 · Local planner to private pilot**

The first milestone is a planner you can recover and trust on one device. The second is a private pilot where two devices agree after going offline. Keep the original Planner.html and its exports intact throughout. This is a proposed backlog, not a record of completed changes.

## Phase 3 local delivery

The daily planning milestone below corresponds to Phase 3 of the product plan. See the [local workflow guide](README.md#phase-3--daily-planning) for task batches, daily and weekly review, recurring events, calendar export and reminders. Verification uses offline Chrome profiles and simulated services. Live integrations remain separate.

## Phase 2 local delivery

The local data protection milestone below corresponds to Phase 2 of the product plan. Implemented features and operating instructions are in [README](README.md). Run `npm run check:local` for the current verification suite. The inventory and estimates below record the starting point. Hosted recovery, cross-account migration and live integration remain future work.

## What existed at baseline

| Area | Implemented in this workspace | What remains |
|---|---|---|
| Today | Date navigation, week strip, three priority slots, schedule, habits, goals and reflection. Widgets can be hidden, reordered and resized. | Surface missed work and explain which priorities were selected automatically. |
| Tasks | Quick add, notes, list labels, checklists, pinning, completion, title/list search and five filters. Daily, weekly and monthly repeats generate on private completion. | Overdue queue, bulk rescheduling, series controls and duplicate prevention across devices. |
| Calendar | Month, week and day views, events, timed work blocks separate from due dates, start/end times and active-app reminders. | Overlap warnings, multiple simultaneous reminders, midnight handling, recurring events and external calendar export. |
| Habits | Daily, weekly and monthly targets, units, selected weekdays, logs, streaks, grace periods, pause and achievements. | Preserve historical rules, distinguish intentional breaks from missed days and show trends. |
| Goals | Manual or checklist progress, milestones and one compressed goal image. | Link actual tasks, identify the next action and define what happens when linked tasks are archived. |
| Journal | Daily reflections, five moods, yearly mood grid, entry history and personal draft recovery. | Search text, filter by mood and reconcile duplicate dates. |
| Personalization | Display name, time zone, week start, quiet setting, editable example week and responsive navigation. | First-run guidance, clearer local/account workspace identity, keyboard and real-device checks. |
| Local storage | IndexedDB via Dexie, personal drafts in browser storage, production offline app shell, JSON export and Dayvale/legacy import with ID skipping. | Recovery after deletion, settings portability, restore verification and clear handling of invalid records. Local mode has no account lock. |
| Cloud foundation | Pages API routes, token checks, verified-email member list, Drizzle migration, invite and deployment scripts, private image storage adapter and cleanup queue. | Live Auth, database, storage and hosting compatibility still need a staging test. |
| Sync and sharing | Account-specific databases, queued personal changes, retries using operation IDs, version checks, field merging, review UI and single-entry view/edit/revoke. Shared edits require connectivity. | Durable error recovery, full conflict comparisons, safe account removal and eventual shared-list support. Offline copies may persist until sync. |

## Verification before Phase 2

- Passed locally on Node 26.13.1 — seven model, database and Worker tests, TypeScript/Vite production build and Worker compilation. Wrangler could not write its normal diagnostic log in the sandbox but compiled successfully.
- Chrome preview passed at 1440, 820 and 390 pixels for overflow, with offline reload, entry creation, layout persistence, mobile navigation and journal draft recovery. Simulated two-profile sync passed offline creation, reconnect, second-device visibility and sign-out.
- Database checks used PGlite and a fake bucket. Sync used mocked Auth and API responses. The browser suite ran against Vite preview. No hosted Worker, live credentials, physical phones or production restore were tested.
- The local Git repository has no initial commit. A source snapshot and a planner-data backup protect different things. Create both before migration.

## Recommended sequence

Effort ranges assume one developer, the current React and TypeScript app, a small invite-only pilot and no redesign. These are working days, excluding waiting for provider access and the pilot observation period. A staging connection can begin after phase 1 with synthetic data. Phase 2 is the recommended local product work and can run separately. Complete phases 1 through 4 before moving private records.

### 1. Protect local records and make changes reversible · 3–5 days

- [x] **Baseline.** Review ignored files, commit source and migrations without credentials or personal exports, and add a repeatable check for tests, production build, Worker compilation and browser suites.
- [x] **Backup v2.** Keep v1 and Planner.html readers. Include version, export date, counts, personal records, embedded goal images and optional layout/preferences. Map preferences to the destination account. Exclude credentials, grants and other people's entries. Warn about unsaved drafts and unresolved changes.
- [x] **Import preview.** Show new, identical, changed, invalid and deleted-ID matches before writing. Check the array before iterating. Validate field ranges, time order, supported recurrence values and journal dates. Offer skip or restore as a new copy where safe. Remap linked IDs together. Keep import atomic and show actual results.
- [x] **Undo and Trash.** Start with immediate undo and recoverable personal deletions. Define a retention period, for example 30 days. Current server deletion removes content and queues image removal. Preserve recoverable content separately before enabling cloud Trash. Never silently restore sharing rights.

**Exit test** — Create all five types, including a photo, a recurring checklist, habit logs and a reflection. Export, restore to a blank profile, compare values and settings, then repeat the import with zero duplicates. Delete and recover one record. A malformed file must leave existing data untouched.

### 2. Improve the daily planning experience · 4–6 days

- [x] **Overdue and inbox.** Use the existing unscheduled filter as the inbox. Add unfinished tasks due before today, sorted oldest first. Offer Today, Tomorrow, Pick date and Leave overdue. When moving a due date, ask whether to move a separate time block. Provide bulk undo.
- [x] **Weekly review.** Show completed work, open commitments, habit results and goals without a next action. Let the user choose next week's work and pin up to three priorities per day. Add completion timestamps for accurate reporting. Label older completion dates unknown.
- [x] **Calendar and reminders.** Warn on overlaps without blocking intentional ones. Show every due alert, support dismiss and snooze, and compare full dates in the chosen zone. Test a 00:10 event with a 30-minute reminder on the prior evening.
- [x] **Usability.** Check keyboard-only editing, focus after closing dialogs, large text, touch targets and small-screen navigation. Show the current workspace and most recent export date in Settings.

**Exit test** — Plan Monday from a busy Sunday, move three overdue tasks, leave one overdue, undo a move and reopen offline. Dates, blocks and priorities must still agree across Today, Tasks and Calendar.

### 3. Make sync failures recoverable locally · 4–7 days

| Risk found in code | Proposed work | Acceptance test |
|---|---|---|
| A later refresh can say Synced while older conflicts remain. Review currently emphasizes title and notes. | Derive status from remaining conflicts, pending writes and last successful refresh. Compare dates, steps, logs, settings, images and deletion state. Preserve both versions until resolution succeeds. | Edit the same checklist offline twice. Review survives reload and a failed retry. |
| The write loop stops on the first non-version error. | Separate temporary network and session failures from individual invalid records. Show blocked items, retry controls and the last successful sync. | One rejected entry stays recoverable while an unrelated valid edit uploads. |
| Recurring copies get random IDs. Journal uniqueness and the three-pin cap are checked in the UI. | Give each series occurrence a stable identity. Make completion and successor creation recoverable together. Enforce cross-device rules in the service and reconcile imports. | Two offline devices complete one task, write on the same journal date and pin a fourth item. Reconnect in either order with one successor, both texts recoverable and no silent priority loss. |
| Entry IDs are global while imports preserve source IDs. | Distinguish restoring the same account from copying into another. Map imported IDs per destination and update recurrence references. | Import one backup into two isolated accounts. Each can edit independently and re-import without duplicates. |
| Revocation, expired sessions and cached data can interact with pending edits. | Add explicit reauthentication, account-switch and local-clear flows. Explain offline visibility and preserve unsynced personal work. | Simulate expiry during save, revoke a grant while offline, reconnect and switch accounts. No prior account content appears in the next workspace. |

**Exit test** — Automate these cases in the existing model, PGlite and two-browser suites. Include replay after a lost response and a failed image upload. Retain the existing successful offline path.

### 4. Connect isolated staging, then run a private pilot · 3–5 days plus observation

1. **Prepare staging.** Use an isolated Neon environment with synthetic records, reviewed migrations and private image storage. Keep staging separate from production. Check the actual Auth issuer, token claims, verified-email lookup and permitted origins against the Worker implementation.
2. **Exercise the integration locally.** Follow the setup in [README](README.md). Run the non-publishing cloud check and local Pages Worker. Test an owner, a second invited member and an unapproved account. Verify view, edit, revoke, removal and direct image access through the application.
3. **Deploy staging only.** Confirm the project, branch, origins and server-only settings first. The existing publish script uploads secrets and targets main. Add an explicit staging target or use an isolated staging project. Check that no private configuration reaches the browser bundle.
4. **Practice recovery.** Restore a database snapshot and corresponding images to an isolated environment. Check counts, permissions and photos. Rehearse reverting the app with a compatible schema. Document who can restore, the tolerated data loss and expected recovery time.
5. **Pilot for one week.** Use two real devices, including a phone. Test offline restart, expired login, simultaneous edits, interrupted uploads and a service-worker update. Track failures, oldest pending write, sync latency, transfer and storage use without logging journal text or tokens.

**Go live only when** access tests pass, no edits disappear, backups restore, the previous release can be recovered and unresolved writes are visible. Start with one account. Export the original local workspace from its original browser and origin, import once into the intended account, compare all five record types on a second device, then invite others. Keep the original backup and local copy through verification. If counts differ, stop imports and reconcile before retrying.

### 5. Expand based on pilot feedback · separate releases

| Order | Feature | Scope and decision point |
|---|---|---|
| 1 | Goals linked to tasks | Task references and next actions are available locally. Add optional calculated progress. Prevent private task details appearing on a shared goal. |
| 2 | Search and review | Search tasks, events, goals, habits and journal text locally. Respect account boundaries, revocation and journal privacy. Add date and mood filters. |
| 3 | Historical accuracy | Version habit schedules by effective date, track breaks and support editing one occurrence or future repeats. Test month-end and daylight-saving changes. |
| 4 | Calendar interoperability | One-way calendar file export and recurring events are available locally. Add background reminders only after defining delivery, permission and duplicate-alert behavior. |
| 5 | Shared lists and galleries | Introduce a real list entity with explicit rules for future items, removal and ownership. Add multiple photos only after measuring storage, cleanup and restore costs. |
| 6 | Scale when measured | Benchmark 100, 1,000 and 10,000 records. If reads become expensive, add paged changes with deletion and revocation markers, lazy image loading and retry backoff. Never treat absence from one page as deletion. |

## Implementation map

- [App and workflows](src/main.tsx) — extract backup, reminders, review and conflict handling as they change.
- [Editor](src/Editor.tsx) and [domain rules](src/model.ts) — align editor, import and API validation.
- [Local sync](src/store.ts) and [planner service](backend/planner.ts) — retries, reconciliation, access and image lifecycle.
- [Schema](backend/schema.ts), [Worker](backend/worker.ts) and [deployment](scripts/deploy.mjs) — migrations, integration checks and environment separation.
- [Model](tests/model.test.mjs), [database](tests/db.test.mjs), [browser](tests/browser.mjs) and [sync](tests/sync.mjs) tests — regression coverage for each milestone.
