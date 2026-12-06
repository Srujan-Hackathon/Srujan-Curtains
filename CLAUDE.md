@AGENTS.md

# Claude Code specifics
- Plan mode per BUILD_PLAN phase; show the plan before editing.
- Small diffs; run `pnpm lint && pnpm typecheck` after each batch.
- Read the relevant SKILL.md before using a skill. Follow `.agent/rules/rules.md`.
- Don't create files outside `src/ server/ shared/ docs/ tests/` without asking.
