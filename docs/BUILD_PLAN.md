# Build Plan (use `/build-phase`; one phase at a time; QA reviews each)

## P0 — Bootstrap & decisions
Scaffold Vite + React + TS (strict) + Tailwind v4 + shadcn, pnpm; folder layout from ARCHITECTURE; both palettes as CSS variables in `src/index.css`; fonts; `ceremony.config.json` with placeholder content; `.env.example`. **Dependency gate:** verify with `npm view` + context7: `socket.io`, `socket.io-client`, `zod`, `three`, `vitest`, `tsx` (versions, licenses, sizes) and the dev/build/start command layout (Vite dev proxy for `/socket.io`, server serving `dist/`). Propose the plan; wait for approval before installing.
Accept: `pnpm build` green · both palettes render at 375px · no hex outside `src/index.css`.

## P1 — Contract + server (Lead + Server)
Lead writes `shared/protocol.ts` (events, State, actions). Server implements `applyAction` (pure), config loader, passcode auth + attempt limiter, Socket.IO wiring, `time:sync`, presence, LAN address print, SPA fallback, graceful shutdown. Tests with a fake clock.
Accept: tests cover every transition and rejection (inaugurate twice → idempotent ok; show_problems before 8s → `too_early`; paging outside problems → error; close → closing → closed after 5s; reset anytime) · statements absent from `state` unless phase = problems · wrong passcode → `bad_passcode`, 6th attempt locked · non-admin `action` ignored · config file not reachable over HTTP (curl check) · no passcode in client bundle (grep).

## P2 — Remote + 2D stage = SHIPPABLE BASELINE (UI-Remote + UI-Stage)
`useCeremony()` hook (connect, reconnect, time sync, derived progress). Remote: passcode gate, buttons, confirm dialogs, status chips, connection/stage dots, pending/ack/retry handling. Stage: 2D CSS curtains with the full timeline, countdown, title reveal, statements overlay, fullscreen (`F`), break-glass key, reconnect badge, cursor hide.
Accept: phone press → stage reacts within ~1s on the same wifi · stage refresh mid-opening resumes at the right frame · kill and restore the server mid-opening: clients recover and agree (server restart resets to closed; verify the UI shows it correctly) · remote disabled while disconnected · works at 375px and 1920×1080 · both palettes · **commit this baseline**.

## P3 — 3D stage (UI-Stage)
Spike first (throwaway page): pleated curtain with a progress slider; report fps and gzip size; pick parameters; delete the spike. Build the scene per DESIGN §4 (procedural geometry, theme-bound colors from CSS variables, closing animation, disposal/recreate, fallback selection: `?mode=2d`, no WebGL, reduced motion).
Accept: identical timeline to the 2D stage (open and close) · fps target met (report actual) · no GPU work when idle · three.js code-split from the remote page · no console errors · screenshots/recording: closed, mid-open, open, mid-close in both palettes.

## P4 — Statements & polish
Paging and auto-advance in sync across two stage tabs; ◀ ▶ from the remote; long-text handling for 1 / 4 / 5 / 30 statements; haptics; `/ui-audit` PASS; accessibility review.
Accept: readable from 5 m on a projector test · paging in sync · reduced-motion path verified.

## P5 — QA gate & deploy (QA + Lead)
Matrix: stage (3D, 2D, reduced-motion) × (stark, doom) × (1080p, 4K); remote on a real phone over the venue wifi, over the phone hotspot, and over public deploy; wifi drop mid-opening; two stages at once; laptop sleep/wake; wrong-passcode lockout; LAN-address print works on a second device. Run `docs/RUNBOOK.md` end to end with someone who did not build it.
Accept: all PASS with evidence · lint/typecheck/test/build green.
