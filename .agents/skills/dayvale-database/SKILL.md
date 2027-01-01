---
name: dayvale-database
description: Prepare and review local Drizzle schema or migration changes for Dayvale with PGlite. Use for schema evolution, ownership, grants, receipts and image cleanup.
---

# Review a database change

Read docs/DATA_MODEL.md and compare backend/schema.ts with the ordered migration files and journal in drizzle. Check the SQL for the dayvale schema only. Keep managed Auth tables outside application migrations.

For a requested schema change, edit Drizzle definitions and run npm run db:generate locally. Review generated statements, defaults, backfill needs and rollback options. Preserve applied migration history. Update the database tests to apply every migration in order and exercise an upgrade from earlier data.

Use npm run test:db for fresh and upgrade behavior. Verify ownership, view/edit boundaries, duplicate operations, image cleanup after commit and revocation. Update the contract documentation. Report SQL and data risks before any separately authorized live action.

Generating SQL is separate from applying it. Do not invoke db:migrate, invite, provider login or deployment for local verification.
