# Rule: server & security (always on)
- Time and state authority = the server. Clients derive animation from `serverNow - startAt`.
- All transitions via the pure `applyAction`; handlers only call it and broadcast.
- Only admin-authenticated sockets can send `action`. Constant-time passcode compare, per-IP attempt limit, zod on every payload.
- Statements go to stage sockets only in phase `problems`. Never serve the config file statically.
- Secrets (passcode) live in env, never in the client bundle or logs.
