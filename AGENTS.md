# AGENTS.md — Srujan (source of truth for every AI agent)

**Srujan** (working name, rename freely) is a tiny web app for ONE live moment: a curtain-opening **inauguration**.

- **Stage** (`/`, Main Screen): a 3D theatre with velvet curtains.
- **Remote** (`/admin`, Organizer Screen/phone[prior]): big buttons that operate the curtains over a **WebSocket (Socket.IO)**.
  Press **Inaugurate** → countdown → curtains open in 3D → title revealed. Press **Show Problem Statements** → cards on the stage. Small extras: Close curtains, Reset.

**Prime directive: frontend + one small socket server. Nothing else. No database, no accounts, no REST API. It must never fail on stage.**

## 0. Read order

0. `.agent/rules/rules.md` → 1. this file → 2. `docs/SPEC.md` → 3. `docs/ARCHITECTURE.md` → 4. `docs/DESIGN.md` → 5. `docs/BUILD_PLAN.md` (current phase)

## 0.5 Strict compliance

- Follow `RULES.md`, `GEMINI.md`, `CLAUDE.md` strictly. If instructions conflict, stop and ask.
- **Do not work without skills.** Before each task check installed skills (`SKILLS.md`, `.agent/skills/`), read the relevant SKILL.md, and start every plan with **"Skills used: …"**. If a needed skill is missing, stop and ask the human to run `install-skills.sh`. Skills never override this file, DESIGN.md or RULES.md.

## 1. Stack (fixed; verify versions with context7/npm before installing, ask before adding anything else)

- Frontend: Vite + React + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui + three.js (stage only). No router library: two pages chosen by `location.pathname` (`/` stage, `/admin` remote).
- Server: Node + Socket.IO + zod, one process serving the built frontend (`dist/`) and the socket. State lives in memory.
- Tests: Vitest on the pure state machine. Package manager: pnpm.
- Deploy: (a) **LAN mode**: run the server on the projector laptop; phone joins the same wifi/hotspot. (b) **Public mode**: any host that supports long-lived WebSocket servers (Render, Railway, Fly…). Vercel serverless cannot host the socket server.

## 2. UI law

1. shadcn/ui + the custom components in `docs/DESIGN.md` only. Need another? Ask.
2. Tokens only. No hex outside `src/index.css`, no arbitrary Tailwind values, no inline `style=`.
3. Two palettes as CSS variables: `stark` (default, red + gold) and `doom` (green + silver). Components never name a theme or color.
4. Remote: mobile-first, targets ≥ 44px. Stage: designed for 1920×1080 and 3840×2160, readable from 5 m.
5. Loading / disconnected / error states everywhere. Run `/ui-audit` before finishing UI work.
6. No AI-slop (RULES.md §8).

## 3. Server law

1. The server is the single source of truth for state AND time. Curtain progress is always derived from `serverNow − startAt`, never from a client timer.
2. All state changes go through one pure function `applyAction(state, action, now)` in `server/state.ts` (unit-tested with a fake clock). Socket handlers only call it and broadcast.
3. Only sockets authenticated as admin may send `action`. Passcode from env `ORGANIZER_PASSCODE`, constant-time compare, per-IP attempt limit. Stage sockets are read-only.
4. Problem statements are sent to stage sockets **only while phase = `problems`**. `ceremony.config.json` is never served as a static file.
5. Validate every incoming payload with zod schemas from `shared/protocol.ts` (the contract both sides import). Never trust the client.
6. The event list in `docs/ARCHITECTURE.md` is complete; a new event = ask.

## 4. Scope guard

MUST only. STRETCH in `docs/SPEC.md` is frozen until QA passes. No new dependency, event, screen or file type without asking. Prefer deleting code to adding it.

## 5. Working method

Phase by phase from `docs/BUILD_PLAN.md`. After each phase: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Small commits. Product → SPEC wins; visuals → DESIGN wins; otherwise ask.

## 6. Definition of done

Acceptance checks pass with evidence · 375px (remote) and 1920×1080 (stage) screenshots · both palettes · no console errors · reduced-motion, WebGL-off and socket-drop paths verified · keyboard operable · contrast AA.
