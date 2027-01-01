# Contributing to Dayvale

1. Read [AGENTS.md](AGENTS.md), [the spec](SPEC.md) and the current [roadmap](ROADMAP.md). Start from a clean branch and keep unrelated edits out of the change.
2. Use Node 24 and Chrome. Run `npm ci` and `npm run setup:lint` from the root. The second command installs the isolated parser with its own lockfile.
3. Reproduce the issue with synthetic data and write the smallest useful regression. Keep display code in React, business rules in pure TypeScript and persistence in the store. Validate untrusted input and handle asynchronous failures.
4. Update the relevant contract, roadmap and changelog when behavior changes. Preserve old backups. Add a decision record for a lasting architecture choice.
5. Run focused checks, then `npm run check:local`. For routing changes also run `npm run check:pages`. Review `git diff --check`, staged changes and ignored exports before committing.

Use `npm run format` and `npm run lint:fix` only when edits are intended. Review the resulting diff. Never paste credentials, journal content or real exports into an issue. Follow [SECURITY.md](SECURITY.md) for private reports.

CI runs checks on pushes and pull requests. Deployment is a separate authorized operation. See [testing](docs/TESTING.md) and [environment setup](docs/ENVIRONMENT.md).
