---
name: dayvale-feature
description: Implement Dayvale UI and business rule changes across React, local persistence and tests. Use the data safety or sync skill for storage migrations and reconciliation.
---

# Change a planner feature

1. Read SPEC.md and the relevant section of ARCHITECTURE.md at the repository root. Identify one visible outcome and a failure case. Reproduce the starting behavior with synthetic data.
2. Follow the entry from src/Editor.tsx to src/main.tsx and src/store.ts. Keep calculation rules in src/model.ts or src/planning.ts. Update the field allowlist when extending an entry. Check old records that omit the field.
3. Preserve the difference between deadline and scheduled date. Use the chosen planner zone. Check keyboard focus, small screens and offline reload after changing a dialog.
4. Run npm run test:unit and npm run test:browser. Verify the result after reopening, add regression coverage and update the spec. Follow AGENTS.md for the final check.

Keep Planner.html separate. Treat new hosting, migrations or access changes as separate work requiring explicit authorization.
