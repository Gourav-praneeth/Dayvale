---
name: dayvale-sync
description: Investigate Dayvale offline writes, replay, merge conflicts and shared-entry access with mocked clients and PGlite.
---

# Trace a sync operation

Start from docs/API.md. Follow src/store.ts through src/contracts/api.ts and backend/planner.ts. Identify the owner, base version, operation ID, local dirty value and last acknowledged state.

1. Reproduce with two isolated profiles in tests/sync.mjs. For service behavior use tests/db.test.mjs. Keep network routes mocked.
2. Replay a lost acknowledgement with the same operation ID. Verify a newer local edit survives the older acknowledgement. Compare independent fields, same-field edits and deletion versus edit.
3. Preserve pending personal edits on errors. Check a viewer, an editor, a revoked recipient and a different account. An unchanged version can carry changed permissions. Missing items can only imply removal for a complete successful read.
4. Run npm run test:sync and npm run test:db. Report unresolved Phase 4 scenarios explicitly. Never test revocation on real members without authorization.
