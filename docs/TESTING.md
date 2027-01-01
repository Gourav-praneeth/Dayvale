# Verification guide

Use Node 24, npm and installed Google Chrome. Install with npm ci and npm run setup:lint. The latter uses tooling/lint/package-lock.json to isolate the ESLint parser from the TypeScript 7 compiler. Stop previews you own on loopback 4173 or 4184 before browser checks.

| npm command           | What runs                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| npm run typecheck     | TypeScript with strict checks, unchecked indexing, unused code, fallthrough, casing and implicit returns.                    |
| npm run lint          | ESLint with type-aware promise checks, React hook rules and zero allowed warnings.                                           |
| npm run format:check  | Prettier check of sources, docs, workflows and skills. Generated migrations, lockfiles and legacy HTML are excluded.         |
| npm run test:unit     | Domain, planning, backup, API and environment cases.                                                                         |
| npm run test:db       | PGlite with the migration, simulated bucket and unauthenticated Worker checks.                                               |
| npm test              | All Node test files.                                                                                                         |
| npm run test:coverage | Node tests with coverage of loaded TypeScript modules under src and backend. Excludes browser UI.                            |
| npm run build:local   | Force local mode, check types and build the offline application.                                                             |
| npm run test:browser  | Fresh local build and three suites against Vite preview on 4173.                                                             |
| npm run test:sync     | Two Chrome profiles, simulated Auth and storage, and the real planner service on PGlite via intercepted requests on 4184.    |
| npm run check:pages   | Build the local app and Worker, start the compiled router in isolation on 4173 and check 401, no-store and browser behavior. |
| npm run check:local   | Format, lint, Node tests, type check, local app and Worker builds, three browser suites and sync.                            |
| npm run check:ci      | Combined local checks followed by the Node coverage report. CI also runs the separate Pages smoke test.                      |

## Phase 4 verification

Node 24.24.0 passed all 26 Node tests. Loaded TypeScript modules reached 92.71% line, 87.83% branch and 89.55% function coverage. The planner service reached 99.26% line coverage. The Worker remained at 24.79% because the authenticated Chrome scenarios call the service through intercepted requests. The local CI and isolated Pages suites both passed. Real provider authentication, hosted routing and physical mobile devices remain unverified.

## Phase 3.5 coverage baseline

On Node 24.24.0, all 24 Node tests passed with 91.96% line coverage, 86.80% branch coverage and 89.39% function coverage across loaded TypeScript modules. These figures exclude the browser suites and serve as a baseline without an enforced minimum.

The Worker had 24.79% line coverage. Prioritize simulated authenticated requests and failure responses there. The separate local Pages check verifies unauthenticated routing and cache headers.

## Regression scenarios

- Planning moves three overdue items from Sunday to Monday, leaves one behind, undoes and repeats, then reloads offline. Check the same deadline and separate block across screens.
- Recovery compares exported and restored data, rejects malformed input and stale previews, and checks repeated imports, Undo and expired Trash.
- Browser checks cover layout widths, offline reload, all entry types, settings and drafts. The sync suite verifies offline saves, conflict reload and retry, failed image writes, lost and delayed acknowledgements, deletion recovery, and both reconnect orders for concurrent repeats, pins and journals. It also checks unchanged-version role downgrades, revoked access, simulated reauthentication, account isolation and protected clearing.
- Add negative cases for changed external contracts. Use fake identifiers and synthetic records only. Browser artifacts in the OS temporary directory are diagnostic and must stay out of Git.

No local command proves real OAuth, hosted storage or physical-device behavior. Start with the failing suite, check Node, Chrome and port availability, then rerun the full checks. Avoid logging record contents when reporting failures.
