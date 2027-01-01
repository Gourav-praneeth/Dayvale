# Deployment and private pilot

The static application runs on Cloudflare Pages. [The Pages Function](../functions/api/%5Baction%5D.ts) handles same-origin Worker calls under /api. [The Worker](../backend/worker.ts) verifies Neon Auth tokens against the branch JWKS and checks the active account. [The planner service](../backend/planner.ts) uses Drizzle transactions through the Neon serverless driver. A verified email must match an approved member before the API will return or change any planner data. Google OAuth registration itself may still create a Neon Auth identity.

## Before connecting

This runbook describes the intended pilot. Confirm provider compatibility, the approved account, project, branch, region and origins before using it. Individual live changes require explicit approval. For a credential-free router test use npm run check:pages instead.

The current publish script writes seven Worker secrets and deploys to main. Use an isolated staging project and synthetic data first. Never use npm run deploy as a verification command. See [environment precedence](ENVIRONMENT.md).

## Connect a new pilot

1. Authenticate with `neon login --profile DEFAULT` and `npx wrangler login`. Confirm the intended free organization with `neon orgs list` and check for an existing Dayvale project before creating one. Choose a supported AWS region for both managed Auth and Object Storage. The checked-in configuration expects a private bucket named dayvale-goals. Leave existing network restrictions in place.
2. In a fresh project, link with `neon link --project-name dayvale --region-id aws-us-east-2 --org-id YOUR_ORG_ID`. For an existing project link its ID and create an isolated branch first. Review `neon config plan` before `neon deploy`. The [Neon config](../neon.ts) declares Auth and the private bucket. Confirm the active branch and run `neon env pull --file .env.local`. Do not commit this file.
3. Check [.env.example](../.env.example). Verify the pooled DATABASE_URL, direct DATABASE_URL_UNPOOLED, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL and four branch-specific S3 settings. Keep credentials on the server. Only VITE_NEON_AUTH_URL is public. Set it to the branch Auth base URL for local cloud builds. Do not reuse unrelated AWS credentials.
4. Run `npm run db:migrate` and `npm run invite -- your-email@example.com` on that branch. The [initial migration](../drizzle/0000_dayvale.sql) creates the dayvale schema. The invite command authorizes one email and sends no messages. Repeat for each approved Google account. No old cloud database is required. Browser-only records stay in their separate local workspace until exported and imported.
5. Configure [Google OAuth](https://neon.com/docs/auth/guides/setup-oauth) with your own production credentials. The callback is the full Neon Auth base URL followed by /callback/google. Configure only the intended [trusted origins](https://neon.com/docs/auth/guides/configure-domains). Disable unused sign-in providers. Use the same Neon branch for Auth, database and storage.
6. For local integration testing copy the seven private Worker settings marked in .env.example into .dev.vars. Run `npm run cloud:check` then `npm run worker:dev -- --ip 127.0.0.1 --port 4173`. Cloud checks build the frontend and Worker without publishing. Verify using an approved account, another invited member and an unapproved account.
7. For live hosting create a new private-pilot Pages project with `npx wrangler pages project create dayvale --production-branch main`. If the name is taken, set DAYVALE_PAGES_PROJECT in .env.local to a new project name. Register its actual HTTPS origin with `neon neon-auth domain add https://YOUR-PROJECT.pages.dev`. Run `npm run deploy` only when ready to upload the seven Worker secrets and publish dist and functions. Never publish an unconfigured local build. The application shell is public, while planner records require authorization.

## Sync and storage

- Personal changes use IndexedDB first. Background polling runs every 30 seconds while visible and stops after two minutes without interaction. Saves, manual sync, focus and reconnection also trigger sync. Some browsers require reopening a closed app.
- Each write uses an operation ID and base version. Duplicate requests reuse their receipt. Independent fields can merge. Conflicting changes stay available for review. Reads return current access metadata and send content only for changed versions.
- Share a single saved entry with another approved member after their first sign-in. Shared edits require a connection. An owner can revoke access. Offline copies can remain readable until the next successful sync.
- A compressed goal image goes to the private dayvale-goals bucket. Postgres keeps a server-generated key. The API checks item access before returning images. Replaced images are queued for deletion after commit. An interrupted upload before commit can leave an orphan, so review unused files periodically.
- To remove pilot access delete the email from dayvale.members and revoke outstanding grants. No remote action can erase a disconnected device’s local copies. Use trusted devices and keep personal exports private.

## Release and rollback

Record the prior release and schema version. Rehearse restoring a database snapshot and corresponding private objects in isolation. Verify an owner, viewer, editor, revoked member and unapproved identity. Check that no private values appear in browser bundles or logs.

If access checks, record counts or images differ, stop imports and further publication. Preserve unsynced edits, reconcile the failed operation and return to the previously verified release only after checking schema compatibility. Obtain approval for any live restore. Keep the original local export until a second device verifies the migrated data.
