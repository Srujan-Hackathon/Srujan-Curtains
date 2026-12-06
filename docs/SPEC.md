# SPEC — Srujan (curtain inauguration over WebSocket)

## One-liner

A phone remote operates 3D velvet curtains on a projector screen in real time. Tap **Inaugurate**: countdown, curtains open in 3D, title revealed. Tap **Show Problem Statements**: cards appear on the stage.

## Principles

1. Frontend + one small Socket.IO server. No database, no accounts, no REST.
2. Server owns state and time; screens render it.
3. Never fail on stage: 2D fallback, local override, auto-reconnect.
4. One event per running server.

## Surfaces

| Surface    | Route    | Who                                    |
| ---------- | -------- | -------------------------------------- |
| **Stage**  | `/`      | projector laptop (read-only socket)    |
| **Remote** | `/admin` | organizer phone; passcode screen first |

## Remote (MUST)

- Passcode gate (one input, one button). Passcode kept in `sessionStorage` for the tab so reconnects re-auth; wrong passcode shows a clear error.
- Header: title, status chip (`CLOSED` / `OPEN` / `STATEMENTS` / `CLOSING`), connection dot ("Connected" / "Reconnecting…"), stage dot ("Stage connected" when ≥ 1 stage socket).
- Button 1 **Inaugurate** (primary, ≥ 30% of the screen height). Confirm dialog "Open the curtains now?". Then live countdown, then "Inaugurated" (disabled).
- Button 2 **Show Problem Statements** (secondary). Disabled with helper "Available after the curtains open" until 8s after the curtains started moving.
- Secondary row (small): **Close curtains** (confirm), **Reset** (confirm, instant), and in `problems` phase ◀ ▶ "Page 2 / 5".
- All buttons disable while an action is pending or the socket is down; actions use acks with a 4s timeout and a retry toast. Haptic `navigator.vibrate(30)` where supported. Wake Lock where available (needs HTTPS or localhost; not available on plain LAN http, so set the phone's screen timeout long; see RUNBOOK).

## Stage (MUST)

1. **Closed:** dark theatre, closed 3D curtains with slight sway, spotlights, faint dust. Mono hint "PRESS F FOR FULLSCREEN" that disappears after 5s.
2. **Inaugurating:** `INAUGURATING IN 3…2…1`, then 8s of curtains gathering, lights rise, title block fades up: mono label `INAUGURATED`, big `title`, `tagline`.
3. **Problem statements:** cards (page size 4 by default) over the open stage, auto-advance every `pageSeconds`; remote ◀ ▶ changes the page for everyone.
4. **Closing:** curtains close over 5s (reverse of the opening), then `closed`.
5. **Fallbacks:** `?mode=2d`, no WebGL, or reduced motion → 2D CSS curtains with the same timeline. **Break-glass:** `Space`/`Enter` while closed runs the opening locally (badge "LOCAL OVERRIDE"). Badge "RECONNECTING…" while the socket is down; the last state stays on screen.

## Content

`ceremony.config.json` (server root, validated at startup): `title` (≤ 80), `tagline` (≤ 120), `theme` (`stark`|`doom`), `pageSize` (1–6), `pageSeconds` (5–60), `statements[]` (max 30; `track` ≤ 30, `title` ≤ 120, `body` ≤ 600). Edit the file and restart to change content.

## State machine

`closed` —inaugurate→ `open` —show_problems (≥ 8s after the curtains start)→ `problems`; `close` (from open/problems) → `closing` (5s) → `closed`; `reset` → `closed` instantly. Invalid actions return `{ok:false, code}`; repeating an action that already took effect returns `{ok:true}` (idempotent).

## STRETCH (frozen until QA passes)

In-app setup page to edit title/statements · palette switch from the remote · sound (synthesized only) · Verlet cloth secondary motion · hold-to-confirm · multiple rooms · QR for the stage URL.

## Acceptance

Phone press → stage reaction within ~1s on the same wifi · stage refresh mid-opening resumes at the right frame · remote refresh keeps working without re-typing the passcode (same tab) · socket drop and recovery mid-opening does not desync · two stages at once stay in sync · both palettes verified · 3D target ≥ 50 fps at 1080p on a mid laptop (report actual) · rehearsal with `docs/RUNBOOK.md` passes.
