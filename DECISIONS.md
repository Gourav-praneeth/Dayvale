# Architecture decisions

ADR 001–011 record choices observed in the implementation. The tradeoffs describe their present consequences. Historical intent beyond the repository evidence is unconfirmed.

| ID  | Decision                                             | Consequence and reason to revisit                                                                                                                                                            |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 001 | Keep personal planning local first                   | Offline work remains possible. Revisit the queue when delayed writes interfere with unrelated edits.                                                                                         |
| 002 | Use React, TypeScript and Vite                       | Share typed domain logic between client and Worker. Split screens further when changes become difficult to isolate.                                                                          |
| 003 | Persist account rows with Dexie                      | Browser profile and origin define local availability. Revisit retention if storage limits prevent recovery.                                                                                  |
| 004 | Define PostgreSQL tables in Drizzle                  | Review generated SQL and migration history together. Revisit indexing with measured read volume.                                                                                             |
| 005 | Route same-origin calls through Pages Functions      | Local Vite preview omits that runtime. Exercise the compiled router separately.                                                                                                              |
| 006 | Require Neon Auth and verified member approval       | Creating an identity alone grants no planner access. Revisit onboarding before broadening the pilot.                                                                                         |
| 007 | Version JSON exports                                 | Changes require old-reader tests. A new version is appropriate for incompatible semantics.                                                                                                   |
| 008 | Pair operation IDs with base versions                | Retries can recover a prior receipt. Simultaneous edits still need reconciliation.                                                                                                           |
| 009 | Keep goal photos in private storage                  | Avoid permanent public URLs. Review orphan cleanup and joint restores before adding galleries.                                                                                               |
| 010 | Separate task deadlines from work blocks             | Calendar and overdue views answer different questions. Preserve this when adding integrations.                                                                                               |
| 011 | Keep local Trash for 30 days and Undo for 12 seconds | Local recovery has a defined window. Cloud deletion currently discards contents, so it needs a separate recovery design.                                                                     |
| 012 | Isolate lint dependencies in tooling/lint            | TypeScript ESLint 8.79 requires TypeScript below 6.1. Keep application checks on TypeScript 7 and its parser on 6.0.3. Retire the second lockfile when the parser supports the app compiler. |

When changing a decision, append its replacement with affected contracts, evidence and migration impact. Keep prior entries discoverable.
