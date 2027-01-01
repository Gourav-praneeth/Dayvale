# Dayvale architecture

Dayvale runs in one browser without credentials. A configured build can also sync a member's workspace. The user-facing rules live in [SPEC.md](SPEC.md). See [DECISIONS.md](DECISIONS.md) for tradeoffs.

```mermaid
flowchart TD
    UI[React screens and editor] --> Rules[model.ts and planning.ts]
    UI --> Store[store.ts]
    Recovery[Recovery.tsx and backup.ts] --> Store
    Store <--> Local[(Dexie / IndexedDB)]
    Store -->|configured only| API[Pages Function]
    API --> Worker[worker.ts]
    Worker --> Auth[Verify token and account]
    Auth --> Service[planner.ts]
    Service --> SQL[(Drizzle / PostgreSQL)]
    Service --> Photos[(Private goal photos)]
```

## Where to make a change

| Responsibility                                                     | Files                                                                                              |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Startup, session, selected date, dashboard, batch changes and undo | [main](src/main.tsx)                                                                               |
| Entry editor and draft recovery                                    | [Editor](src/Editor.tsx), [dialog](src/ui.tsx)                                                     |
| Search, workload, review and reminders                             | [Tasks](src/Tasks.tsx), [Schedule](src/Schedule.tsx), [planning rules](src/planning.ts)            |
| Field allowlists, recurrence, habits and conflict merge            | [model](src/model.ts)                                                                              |
| Backup parsing and preview                                         | [backup](src/backup.ts), [Recovery](src/Recovery.tsx)                                              |
| Browser transactions and sync                                      | [store](src/store.ts)                                                                              |
| HTTP boundary and service                                          | [route](functions/api/%5Baction%5D.ts), [Worker](backend/worker.ts), [planner](backend/planner.ts) |
| Storage schema and migrations                                      | [schema](backend/schema.ts), [migration journal](drizzle/meta/_journal.json)                       |

## Trace a task

1. The editor restores an account-specific draft and checks its original version before saving. App rules check priority and reflection limits. Local transactions compare expected rows, validate the resulting schedule and commit changes together.
2. A live Dexie query updates the UI. Local Undo uses the previous and resulting rows, so stale reversals cannot overwrite newer edits. The production service worker caches the app shell independently of planner records.
3. In a configured account, private changes enter a dirty queue. Sync writes versions before reading the complete visible set. Reads may omit unchanged content. Restore it only when the cached version matches. A partial response must never masquerade as a complete set.
4. The Worker verifies the bearer token and account header. The service checks verified membership, ownership and grants. Operation receipts protect retries. The database stores a private object key for a goal image. Replacement cleanup follows commit.

## Failure boundaries

- Offline personal edits persist locally. Shared edits require connectivity. The next successful read reconciles lost access. Disconnected copies can remain visible.
- Concurrent independent fields may merge. Same-field conflicts remain available in Settings. The queue isolates rejected entries and keeps transient failures pending. Each browser uses a Web Lock per account to serialize refreshes across tabs. An acknowledgement only clears the operation it confirms. See [Phase 4](ROADMAP.md).
- Object writes and SQL commits are separate. Interrupted uploads can leave orphaned files. Database recovery must account for the corresponding bucket.
- The original Planner.html owns separate browser data. Only an explicit JSON import crosses that boundary.

See [data model](docs/DATA_MODEL.md), [API](docs/API.md) and [backup formats](docs/BACKUP_FORMAT.md).
