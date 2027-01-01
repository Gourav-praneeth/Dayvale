# Dayvale development instructions

Dayvale is a local-first personal planner. Phase 4 covers locally simulated synchronization failures. Phase 5 requires separate authorization. Check [ROADMAP.md](ROADMAP.md) for scope before changing behavior.

## Start here

Read [ARCHITECTURE.md](ARCHITECTURE.md) and [SPEC.md](SPEC.md). Use Node 24 and installed Chrome. Run npm ci and npm run setup:lint. Run npm run dev for ordinary local development. Use npm run build:local before previewing offline behavior. Ports 4173 and 4184 must be free for npm run check:local.

## Boundaries

- Preserve Planner.html as a separate legacy app unless explicitly asked to edit it. Keep legacy, v1 and v2 imports working.
- Keep personal writes offline-capable. Preserve the distinction between deadlines and time blocks, and between private edits and online shared edits.
- Keep account data separate. Use synthetic records and isolated browser profiles. Never read private backups, credentials or real browser data for routine tests. Never include them in Git, prompts, logs or fixtures.
- Use PGlite and simulated endpoints locally. Do not connect providers, migrate a live database, alter access, upload secrets, deploy or push without explicit authorization for that action. Review [deployment boundaries](docs/DEPLOYMENT.md) first.
- Follow existing React and TypeScript patterns. Keep reusable domain rules outside components, validate external data at boundaries and avoid duplicating schema definitions. Use Drizzle for migrations. Preserve user edits.

## Choose a workflow

Read the relevant SKILL.md under .agents/skills before feature, testing, data recovery, sync or database work. Use dayvale-feature for UI and business rules, dayvale-testing for verification, dayvale-data-safety for import and deletion, dayvale-sync for reconciliation and dayvale-database for schema changes.

## Finish

Add regression cases for changed behavior. Run focused tests then npm run check:local for implementation changes. Use npm run check:pages for routing changes. Review git diff --check and git status. Update affected contracts, decisions and roadmap. Report changes, checks actually run, unresolved findings and any unverified external behavior. See [CONTRIBUTING.md](CONTRIBUTING.md).
