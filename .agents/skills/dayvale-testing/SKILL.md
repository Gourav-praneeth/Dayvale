---
name: dayvale-testing
description: Choose and run credential-free Dayvale checks for domain, database, browser, Pages routing or sync changes. Use for test failures and regression verification.
---

# Verify a change

Read docs/TESTING.md. Use npm ci and npm run setup:lint for a clean checkout. Confirm Chrome and free ports 4173 and 4184. Leave existing processes alone if a port is occupied.

- Start with npm run test:unit for rules, imports and contracts. Choose npm run test:db for grants, versions and migrations.
- Use npm run test:browser for offline UI and recovery, npm run test:sync for the two mocked profiles and npm run check:pages for the local HTTP router.
- Run npm run check:local for the combined suite. Use npm run check:ci for coverage. Report Node coverage separately from browser results.

For a failure, isolate the smallest reproducer, record the expected and observed behavior, fix the cause and rerun the affected suite. Never substitute a production endpoint, a personal browser session or a live migration. Identify any skipped checks.
