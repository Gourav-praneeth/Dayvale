# Backup compatibility

Use [backup.ts](../src/backup.ts) and [Recovery.tsx](../src/Recovery.tsx) for implementation details. Files are private plaintext. Use synthetic examples in reviews.

| Format       | Input and behavior                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planner.html | No dayvale key. Convert habits, goals and days including checks, plans, tasks, mood and journal. IDs depend on the original file bytes and entry position. Even reformatting JSON can change IDs. |
| Dayvale v1   | dayvale is 1. entries contains personal records with UUIDs. No preference restore.                                                                                                                |
| Dayvale v2   | dayvale is 2. exportedAt is a timestamp. counts must match all five entry kinds. Preferences are optional on import and mapped to the receiving profile when selected.                            |

A minimal valid v2 archive is shown below.

```json
{
  "dayvale": 2,
  "exportedAt": "2027-01-04T12:00:00.000Z",
  "counts": { "Task": 1, "Event": 0, "Goal": 0, "Habit": 0, "Journal": 0 },
  "entries": [
    {
      "kind": "Task",
      "id": "12345678-1234-4123-8123-123456789abc",
      "title": "Plan week",
      "day": "2027-01-04"
    }
  ]
}
```

Exports include active owned records, embedded goal photos and preferences such as layout, week start, time zone, priority labels and quiet mode. They exclude credentials, grants, other owners' records, Trash, drafts and device notification state. Save drafts and resolve conflicts before export.

## Workspace identity

New v2 exports add an optional `workspace` tag derived with `stableId("workspace", account)`. This pseudonymous value can link exports and is never proof of ownership. A matching destination preserves the original IDs. Another workspace receives deterministic destination IDs for entries, source links and goal references. The preview identifies copies. Re-import the same archive to match those IDs again.

Untagged archives retain their historical IDs in local mode. Account imports treat untagged archives as copies because the original account cannot be verified. Check the preview for older data that may have been imported before Phase 4.

## Verify a restore

1. Parse and validate entries, counts, images and recurrence references. Reject repeated IDs and cycles. Do not partially apply a malformed file.
2. Preview identical, changed and deleted IDs. Default to skipping existing IDs. Local replacement can restore previously deleted records. Private copies use deterministic destination IDs. Review linked tasks together.
3. Verify the local schedule and original snapshot again before writing. If another tab changed the planner, reopen the file. Apply writes in one IndexedDB transaction.
4. Restore into a blank profile and compare all five kinds, logs, images, settings and layout. A repeat import must add zero duplicates. Retain the original backup until recovery is verified.

Keep old readers and add compatibility tests before changing the writer. Never restore sharing rights from an archive.
