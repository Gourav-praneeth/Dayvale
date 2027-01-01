---
name: dayvale-data-safety
description: Protect Dayvale imports, exports, drafts, Trash and Undo when changing planner records or backup versions.
---

# Preserve personal data

Read docs/BACKUP_FORMAT.md, src/backup.ts, src/Recovery.tsx and the transaction methods in src/store.ts. Trace ID mapping, ownership and optional preferences before changing the format.

Use synthetic fixtures for all five entry types. Include a photo, logs, a recurring chain, two accounts and a deleted ID. Verify legacy, v1 and v2 imports. Preview changed, identical and deleted rows. Retry a copy and verify linked IDs remain stable.

Reject malformed files, broken images, stale previews and duplicate journal dates without partial writes. Check a second tab editing after preview. Confirm active entries round-trip in a blank profile. Exercise Undo with a generated successor and check content removal after 30 days.

Run npm run test:unit and npm run test:browser. Preserve the user’s original files and browser storage. Never use a real export as a fixture or restore grants implicitly.
