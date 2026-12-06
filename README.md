# Srujan — curtain inauguration over WebSocket (frontend + socket only)

Standalone project: a phone remote operates 3D velvet curtains on a projector in real time. No database, no accounts, no REST.

## Files

```
AGENTS.md · GEMINI.md · CLAUDE.md · RULES.md   ← agent instructions (strict)
.agent/rules/ · .agent/workflows/              ← Antigravity rules, /build-phase, /ui-audit
SKILLS.md · install-skills.sh                  ← skills
docs/SPEC.md · ARCHITECTURE.md (socket protocol) · DESIGN.md · BUILD_PLAN.md · RUNBOOK.md
.env.example                                   ← PORT, ORGANIZER_PASSCODE
```

## Start

1. New repo, copy these files in, open in Antigravity.
2. Paste the first prompt from the chat (reads docs, dependency check, P0 only, waits for "approved").
3. After P0: `./install-skills.sh`.
