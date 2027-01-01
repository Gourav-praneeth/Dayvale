# Dayvale · Phase 3

Dayvale is a personal planner built with React, TypeScript, Vite, Tailwind, Radix Dialog, Lucide, Motion and Dexie. The cloud backend uses Neon Auth, Lakebase Postgres, Drizzle, Neon Object Storage and a Cloudflare Pages Worker. The original Planner.html stays independent. The new app never reads its browser data directly.

## Try it locally

Use Node 24 or later with npm. Run these commands from this directory.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open [the local planner](http://127.0.0.1:4173). The preview runs until you stop it. For editing code use npm run dev. The production build includes the offline service worker. Load it once online and allow caching to finish before testing airplane mode.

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

## Neon private pilot

The static application runs on Cloudflare Pages. [The Pages Function](functions/api/[action].ts) handles same-origin Worker calls under /api. [The Worker](backend/worker.ts) verifies Neon Auth tokens against the branch JWKS and checks the active account. [The planner service](backend/planner.ts) uses Drizzle transactions through the Neon serverless driver. A verified email must match an approved member before the API will return or change any planner data. Google OAuth registration itself may still create a Neon Auth identity.

### Connect a new pilot

1. Authenticate with `neon login --profile DEFAULT` and `npx wrangler login`. Confirm the intended free organization with `neon orgs list` and check for an existing Dayvale project before creating one. Choose a supported AWS region for both managed Auth and Object Storage. The checked-in configuration expects a private bucket named dayvale-goals. Leave existing network restrictions in place.
2. In a fresh project, link with `neon link --project-name dayvale --region-id aws-us-east-2 --org-id YOUR_ORG_ID`. For an existing project link its ID and create an isolated branch first. Review `neon config plan` before `neon deploy`. The [Neon config](neon.ts) declares Auth and the private bucket. Confirm the active branch and run `neon env pull --file .env.local`. Do not commit this file.
3. Check [.env.example](.env.example). Verify the pooled DATABASE_URL, direct DATABASE_URL_UNPOOLED, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL and four branch-specific S3 settings. Keep credentials on the server. Only VITE_NEON_AUTH_URL is public. Set it to the branch Auth base URL for local cloud builds. Do not reuse unrelated AWS credentials.
4. Run `npm run db:migrate` and `npm run invite -- your-email@example.com` on that branch. The [initial migration](drizzle/0000_dayvale.sql) creates the dayvale schema. The invite command authorizes one email and sends no messages. Repeat for each approved Google account. No old cloud database is required. Browser-only records stay in their separate local workspace until exported and imported.
5. Configure [Google OAuth](https://neon.com/docs/auth/guides/setup-oauth) with your own production credentials. The callback is the full Neon Auth base URL followed by /callback/google. Configure only the intended [trusted origins](https://neon.com/docs/auth/guides/configure-domains). Disable unused sign-in providers. Use the same Neon branch for Auth, database and storage.
6. For local integration testing copy the seven private Worker settings marked in .env.example into .dev.vars. Run `npm run cloud:check` then `npm run worker:dev -- --ip 127.0.0.1 --port 4173`. Cloud checks build the frontend and Worker without publishing. Verify using an approved account, another invited member and an unapproved account.
7. For live hosting create a new private-pilot Pages project with `npx wrangler pages project create dayvale --production-branch main`. If the name is taken, set DAYVALE_PAGES_PROJECT in .env.local to a new project name. Register its actual HTTPS origin with `neon neon-auth domain add https://YOUR-PROJECT.pages.dev`. Run `npm run deploy` only when ready to upload the seven Worker secrets and publish dist and functions. Never publish an unconfigured local build. The application shell is public, while planner records require authorization.

### Sync and storage

- Personal changes use IndexedDB first. Background polling runs every 30 seconds while visible and stops after two minutes without interaction. Saves, manual sync, focus and reconnection also trigger sync. Some browsers require reopening a closed app.
- Each write uses an operation ID and base version. Duplicate requests reuse their receipt. Independent fields can merge. Conflicting changes stay available for review. Reads return current access metadata and send content only for changed versions.
- Share a single saved entry with another approved member after their first sign-in. Shared edits require a connection. An owner can revoke access. Offline copies can remain readable until the next successful sync.
- A compressed goal image goes to the private dayvale-goals bucket. Postgres keeps a server-generated key. The API checks item access before returning images. Replaced images are queued for deletion after commit. An interrupted upload before commit can leave an orphan, so review unused files periodically.
- To remove pilot access delete the email from dayvale.members and revoke outstanding grants. No remote action can erase a disconnected device’s local copies. Use trusted devices and keep personal exports private.

## Verification

Run `npm run check:local` with Node 24+, installed Chrome and free loopback ports 4173 and 4184. It builds in local mode, compiles the Worker, runs unit and local database tests, and uses temporary Chrome profiles for offline recovery, layout checks and simulated sync. It never publishes or migrates a live database. Rebuild with the intended configuration before any future deployment.

For an additional local Pages runtime check use the following commands.

```sh
npm test
npm run build
npm run worker:build
npm run worker:dev -- --ip 127.0.0.1 --port 4173
```

In another terminal run `TEST_WORKER=1 node tests/browser.mjs` against a local-only build and `node tests/sync.mjs`. Both use isolated Chrome profiles. The latter starts a temporary server on port 4184 with simulated Neon Auth and Worker endpoints. Database tests use the real migration, a PGlite test database and a simulated private bucket. These tests do not verify live Google OAuth, Neon or Cloudflare credentials.

## Boundaries before expanding

- This release implements the six daily modules. Later modules remain in the planning brief.
- The pilot still checks all accessible record versions. Monitor compute and transfer usage, especially with multiple active devices. Add pagination and a change feed before scaling. No automated off-site backups are configured.
- Share a checklist as one task with subtasks. Sharing an entire category with future tasks, automatic goal progress from tasks, and private board galleries are pending. Goal images currently support one compressed image per goal.
- Reminders appear while the app is active. Habit grace allowances count missed periods. Rule changes currently recalculate history. Recurring tasks generate their next occurrence when completed privately. Shared tasks do not generate recurring copies.
- Before real-world use, test account removal, backups and restores, expired sessions, offline conflicts and mobile devices. Full production security review, live authentication and hosted deployment remain outstanding.
