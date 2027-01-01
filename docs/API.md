# Planner HTTP contract

The [shared TypeScript definitions](../src/contracts/api.ts) define request and response shapes. [Worker](../backend/worker.ts) handles transport and authentication. [Planner service](../backend/planner.ts) enforces membership and access.

POST JSON to the same origin. Send Content-Type application/json, Authorization Bearer with an access token, and X-Dayvale-Account with the active account ID. Token subject and header must match. The server checks the configured issuer, signature, expiry, verified address and membership. JSON responses use Cache-Control no-store.

## POST /api/read

```json
{ "known": { "task1": 2 } }
```

An empty object requests all visible content. The result is a complete list of visible metadata. Each row has id, owner email, role (owner, view or edit), shared flag and positive version. An equal known version omits data. Otherwise data is a validated entry, including the authorized photo when applicable.

```json
[
  {
    "id": "task1",
    "version": 2,
    "owner": "member@example.test",
    "role": "owner",
    "shared": false
  }
]
```

Validate the whole response before updating IndexedDB. A missing body for an unknown version is an error. Do not treat an error as an empty list.

## POST /api/write

```json
{
  "payload": {
    "id": "task1",
    "kind": "Task",
    "day": "2027-01-04",
    "title": "Plan week"
  },
  "operation": "12345678-1234-4123-8123-123456789abc",
  "base": 0,
  "personal": true,
  "deleting": false
}
```

Success returns a positive JSON integer such as `1`. Create with base zero. Updates and deletion require the current version and kind. Retry the same logical operation with the original UUID. Reusing that UUID for a different change returns the earlier receipt. A personal write against a granted item conflicts. An editor may update a shared item while online. Only an owner may delete. Deletion requires a valid payload and removes grants.

A personal write completing a repeating task may include a validated `successor` Task. Its source must reference the parent. The service verifies its next date and stable ID derived by `stableId("repeat", parent.id)`. The child starts at version 1. The parent, child and receipt commit together. Replay the original request on a lost response. Shared writes and deletes cannot create a successor.

## POST /api/share

```json
{ "key": "task1", "address": "recipient@example.test", "permission": "view" }
```

Send only key to list grants. Supply address and permission together to set view or edit, or use remove to revoke. Only owners may manage non-profile entries. Granting requires another verified, approved account. Success returns the remaining grants, for example `[{"email":"recipient@example.test","role":"view"}]`.

## Failures

Errors contain a message string. The queue classifies errors by HTTP status. A 401 pauses the pass. A rejected entry stays in Settings while unrelated entries proceed.

| HTTP      | Handling                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 400       | Fix invalid JSON, action fields or entry values.                                                                                    |
| 401       | Obtain a valid session for the selected account.                                                                                    |
| 403       | Check membership or item permission.                                                                                                |
| 404 / 415 | Check route, method and JSON media type.                                                                                            |
| 409       | Pull current metadata and reconcile the base version. Preserve both edits on conflict.                                              |
| 413       | Reduce request size. The Worker checks declared length and decoded text against 1,500,000.                                          |
| 422       | Resolve a duplicate reflection, fourth priority or duplicate successor before resubmitting.                                         |
| 502 / 503 | Storage or service unavailable, or configuration incomplete. Preserve queued work and retry with the same operation after recovery. |

Use synthetic inputs with npm run test:unit and npm run test:db. Live credentials are unnecessary.
