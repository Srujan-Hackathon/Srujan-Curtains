# Architecture

```
Phone  /admin ──socket (role=admin, passcode)──▶ ┌────────────────────────┐
Stage  /      ──socket (role=stage)───────────▶ │ Node server (Socket.IO)│ state in memory
                                                 │ serves dist/ + socket  │ applyAction(state, action, now)
                                                 └────────────────────────┘
```
Every client receives the full `state` snapshot on connect and after every change. Animation is a pure function of `(state, serverNow)`.

## Folder layout
```
shared/protocol.ts          # zod schemas + TS types for events (THE contract)
server/index.ts             # http + Socket.IO + static dist + SPA fallback
server/state.ts             # pure applyAction(state, action, now), derived helpers
server/config.ts            # loads + validates ceremony.config.json (fail fast)
server/auth.ts              # constant-time passcode check, per-IP attempt limiter
ceremony.config.json        # title, tagline, theme, pageSize, pageSeconds, statements[]
src/main.tsx                # picks Stage or Remote by location.pathname
src/lib/socket.ts           # one socket factory, reconnect, time sync, useCeremony() hook
src/lib/time-sync.ts        # offset estimation
src/stage/**                # Stage, CurtainScene3D, Curtain2D, Countdown, TitleReveal, StatementsOverlay
src/remote/**               # Remote, PasscodeGate, RemoteButton, StatusChip
src/index.css               # tokens (both palettes), .curtain-fallback
tests/state.test.ts         # state machine with a fake clock
```

## Socket protocol (complete; defined as zod in `shared/protocol.ts`)
**Connection:** `io({ auth: { role: "stage" } })` or `io({ auth: { role: "admin", passcode } })`. The server rejects a bad admin passcode with `connect_error` message `bad_passcode`.
| Direction | Event | Payload | Notes |
|---|---|---|---|
| S→C | `state` | `State` | sent on connect and after every change. `statements` present **only** when `phase = "problems"` |
| S→admin | `presence` | `{ stages: number }` | on any stage connect/disconnect |
| C→S | `time:sync` | `{ t0: number }` with ack `{ t0, serverNow }` | client does 5 samples, keeps the lowest round trip: `offset = serverNow + rtt/2 − clientNow` |
| admin→S | `action` | `{ type: "inaugurate" \| "show_problems" \| "page_next" \| "page_prev" \| "close" \| "reset" }` with ack `{ ok: true, state } \| { ok: false, code }` | non-admin sockets are ignored |
**State:** `{ phase: "closed" | "open" | "problems" | "closing", seq, openStartAt: number|null, closeStartAt: number|null, page, pageSize, pageSeconds, title, tagline, theme, serverNow, statements? }` (timestamps are server epoch milliseconds).
**Derived (`server/state.ts`, shared with the client):** `curtainProgress(state, now)` = easeInOutCubic of `(now − openStartAt)/8000` while opening, `1 − easeInOutCubic((now − closeStartAt)/5000)` while closing, 1 when open, 0 when closed; `canShowProblems(state, now)` = `phase==="open" && now ≥ openStartAt + 8000`. The server sets `closed` itself 5s after `closeStartAt` (timer + lazy check on every read).

## Server rules
Single process (no horizontal scaling). On start validate config and exit with a clear message if invalid. Per-IP admin attempt limit (5 per minute, then 60s lock). Log only event types and IPs, never the passcode. Graceful shutdown on SIGTERM.

## Deploy modes
**LAN (recommended for the venue):** `pnpm build && pnpm start` on the projector laptop; print the LAN address on startup (e.g. `Remote: http://192.168.x.x:3000/admin`); phone on the same wifi or the phone's hotspot. Works with no internet. **Public:** one Node service on a host that allows persistent WebSocket connections and stays awake (some free tiers sleep when idle: verify before relying on it); HTTPS comes from the host. Vercel serverless cannot host the socket server.
