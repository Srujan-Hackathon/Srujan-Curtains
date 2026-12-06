---
description: Build one phase from docs/BUILD_PLAN.md safely
---
1. Read AGENTS.md, docs/BUILD_PLAN.md; identify the current phase.
2. Write an Implementation Plan (files to create/change, shadcn components used, endpoints touched). Wait for approval.
3. Implement in small steps. No scope beyond the phase.
4. Run: pnpm lint && pnpm typecheck && pnpm test && pnpm build
5. For UI phases run /ui-audit and attach 375px + 1280px screenshots.
6. Tick the phase's acceptance checks in BUILD_PLAN.md and summarize what changed.
