# Dayvale · Phase 4

Dayvale is a personal planner built with React, TypeScript, Vite, Tailwind, Radix Dialog, Lucide, Motion and Dexie. The optional pilot backend targets Neon Auth, Lakebase Postgres, Drizzle, Neon Object Storage and a Cloudflare Pages Worker. The original Planner.html stays independent. The new app never reads its browser data directly.

## Try it locally

Use Node 24 with npm. Install Google Chrome for browser tests. Run these commands from this directory.

```sh
npm ci
npm run setup:lint
npm run build:local
npm run preview -- --host 127.0.0.1 --port 4173
```

Open [the local planner](http://127.0.0.1:4173). The preview runs until you stop it. For editing code use npm run dev with no configured Auth URL. Ordinary dev and build commands can load local environment files. The production build includes the offline service worker. Load it once online and allow caching to finish before testing airplane mode.

- The initial planner is blank. Choose Settings to personalize the name, time zone and first weekday. Load example week creates editable sample records in an empty planner. Use a separate browser profile to keep examples apart from real records.
- Quick add opens a form with five entry types. Click a title to edit. Each task can include a shared checklist. A task's list name is a category, not a shared container.
- Use the date arrows or week strip to change dates. Click the date to return to today. Use Edit layout to reorder, hide and resize widgets.
- Settings → Planner data shows estimated site storage and when this browser last started an export. Back up before clearing storage or changing browser, origin, port, account or deployment.
- Export backup downloads a private, unencrypted Dayvale v2 JSON file. Check the saved file in Downloads. It contains active personal entries, compressed goal photos, habit history, preferences and dashboard layout. Save drafts and resolve conflicts first. Trash, drafts, grants, credentials and entries owned by others are excluded.
- Import a Dayvale v2, v1 or original Planner.html JSON file to review each proposed change. By default existing IDs and deletions are skipped. Select preferences explicitly. In local mode you can replace changed entries and recover deleted IDs. Private copies receive stable IDs and linked recurring tasks are copied together. Review the entire list before applying. An edited Planner.html file has different IDs, so review it for duplicates. A conflicting journal day or fourth pinned priority blocks the import. Reopen the file if another tab changed the planner.
- To verify a backup, restore into an empty browser profile, check the totals and settings, then import it again. The second preview should show no new entries. Keep the original browser data until verification succeeds.
- Local mode offers 12 seconds to undo the latest completion, reopening, rescheduling or deletion. Completing a repeat and creating its next occurrence undo together. If another edit changed the record, Undo stops to protect the newer version.
- Local Trash restores the last saved version for 30 days. Older undated deletions receive 30 days from the first upgraded launch. On startup and hourly while running, expired records lose their contents. A deleted ID marker prevents accidental re-import. Private backups made earlier remain unchanged. Cloud Trash and cloud Undo are not enabled.
- Without cloud configuration the app uses local storage only. Local mode has no account lock. Only use a trusted browser profile.

## Phase 3 · Daily planning

- **Today** shows how many tasks due on the displayed date are complete. Pinned tasks lead the three priority slots, followed by open tasks in priority order. Scroll past the widgets for overdue work, a preview of the next day and upcoming deadlines.
- **Plan day** lets you pick open commitments and pin up to three. **Evening review** compares completed work, habits and tasks to carry forward, with a shortcut to the journal. **Weekly review** follows the selected date and configured first weekday. Choose work for next week or create a task for a goal with no open action. Completion counts use actual timestamps in the planner time zone. Older completions with no timestamp are labeled separately by due date.
- **Tasks** includes Overdue, Inbox for unscheduled work, text search, list/tag/priority filters, five sort orders and duplication. Use the square selection controls for group actions and the round button to complete an individual task. Select one or more tasks to move, pin, complete or delete as one undoable change. Moving a due date keeps separately scheduled blocks unless you choose to move them as well.
- In the task editor, enter comma-separated tags, estimated minutes, a list color, priority and an optional goal. P5 ranks highest. Change priority names under Settings → Priority labels. A list color change updates the other active tasks in that list. Use Cmd/Ctrl + K from a main screen to capture a task, or Add to inbox to leave it unscheduled.
- **Calendar** shows workload in minutes for the selected week. It adds event and open task durations, including overlapping commitments. An end time overrides an estimate. Timed entries default to 30 minutes. All-day events have no estimated duration. Overlap warnings allow intentional conflicts. Drag a row below the month or week grid onto a date to move an event, untimed task deadline or timed task block. On touch devices and keyboards, edit the date fields directly.
- Events repeat as a single series. Editing or deleting affects every occurrence. Tasks generate the next occurrence on completion. Both offer daily, weekday, weekly, fortnightly, monthly and annual schedules with an optional inclusive end date. Calendar export creates a one-way .ics snapshot of the selected period with individual occurrences, titles and times. Timed tasks use their scheduled block date.
- Reminders appear while the planner is open and update every 30 seconds or on focus. All due reminders are shown. Dismiss or snooze each occurrence for five minutes on this browser. For daylight-saving changes, ambiguous hours use their first occurrence and missing hours advance across the gap. Reminder dismissals and snoozes are device-specific and excluded from backups.
- Local bulk actions, review routines and undo require local mode. Hosted behavior remains unverified. Run `npm run check:local` to exercise the offline Sunday-to-Monday planning scenario, calendar file export, keyboard editing, browser widths, timezone handling and prior recovery checks.

## Phase 4 · Recovering from sync failures

In an account workspace, open **Settings** to see the last successful refresh and pending count. **Sync now** retries network failures. For a blocked change, edit the entry or retry it individually. If another device filled the last priority slot, choose **Keep without pin** or move the task. If two reflections share a date, copy the text before combining them or change the blocked reflection's date.

Review conflicting fields before choosing **Use device**, **Use cloud** or **Keep private copy**. The cloud choice discards the device edit after refreshing. A private copy receives a new ID and drops its pin and predecessor link. Device choices persist through retries. A copied reflection may still need a new date.

**Sign in again** resumes the current account after expiry. Ordinary sign-out and account switching leave copies and pending work on the device. On a shared computer, save drafts, finish syncing and choose **Clear device and sign out** for each account you used. Offline shared copies may remain readable until the next complete refresh. Never rely on offline revocation.

Run `npm run test:sync` to exercise these paths without provider credentials. The default local-only workspace has no account controls.

## Development and documentation

Start with [contributing](CONTRIBUTING.md) or [agent instructions](AGENTS.md). Run `npm run check:local` for the local suite and `npm run check:pages` for the isolated HTTP router. See [the test matrix](docs/TESTING.md) for focused commands. Neither command deploys the app.

- [Product requirements](SPEC.md), [roadmap](ROADMAP.md) and [changes](CHANGELOG.md)
- [Architecture](ARCHITECTURE.md) and [decisions](DECISIONS.md)
- [Data model](docs/DATA_MODEL.md), [backup compatibility](docs/BACKUP_FORMAT.md) and [API contract](docs/API.md)
- [Environment setup](docs/ENVIRONMENT.md), [security](SECURITY.md) and [private pilot runbook](docs/DEPLOYMENT.md)

## Boundaries before expanding

- This release implements the six daily modules. Later modules remain in the planning brief.
- The pilot still checks all accessible record versions. Monitor compute and transfer usage, especially with multiple active devices. Add pagination and a change feed before scaling. No automated off-site backups are configured.
- Share a checklist as one task with subtasks. Sharing an entire category with future tasks, automatic goal progress from tasks, and private board galleries are pending. Goal images currently support one compressed image per goal.
- Reminders appear while the app is active. Habit grace allowances count missed periods. Rule changes currently recalculate history. Recurring tasks generate their next occurrence when completed privately. Shared tasks do not generate recurring copies.
- Before real-world use, test account removal, backups and restores, expired sessions, offline conflicts and mobile devices. Full production security review, live authentication and hosted deployment remain outstanding.
