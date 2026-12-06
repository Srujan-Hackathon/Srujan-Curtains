# Event-day runbook (one page)
**Recommended setup (LAN):** the projector laptop runs the server. Phone and laptop on the same wifi, or the phone's hotspot (most reliable: you control it).
**Day before:** `pnpm build && pnpm start` on the laptop; note the printed `Remote: http://<ip>:<port>/admin` address; open `/` on the laptop and the remote on the phone; rehearse Inaugurate → Show Problem Statements → Close curtains → Reset. Set the laptop to never sleep, plugged in; set the phone screen timeout to the maximum (Wake Lock needs HTTPS, so it is not available on plain LAN http).
**1 hour before:** start the server, open `/` on the projector, press **F** for fullscreen, confirm the remote shows "Stage connected", press **Reset**. Check title, tagline and statements on the stage by rehearsing once, then Reset again. Keep a backup plan: statements as a slide.
**On the moment:** tap **Inaugurate** → confirm. Countdown starts immediately; curtains finish about 11s later. Then **Show Problem Statements**.
**Phone loses connection:** the remote shows "Reconnecting…"; it recovers on its own. If not, reload `/admin` (the passcode is remembered for the tab).
**Stage loses connection:** the last state stays on screen with a "RECONNECTING…" badge. If it won't recover, press **Space** on the closed stage for a LOCAL OVERRIDE opening.
**3D stutters:** reload `/?mode=2d`.
**Server crashed or restarted:** state resets to closed; restart it and Reset from the remote.
**After:** Reset, stop the server.
