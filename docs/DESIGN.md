# Design — dark theatre, two palettes

## 1. Tokens (CSS variables in src/index.css; the ONLY place hex is allowed). Verify WCAG AA for every text/surface pair and adjust the hex if any fails; report final values.
| Token | `stark` (default) | `doom` |
|---|---|---|
| background | #0A0A0B | #070A08 |
| card | #121214 | #0F1411 |
| secondary | #1A1A1E | #161C18 |
| border | #26262B | #1F2A23 |
| foreground | #F4F4F5 | #F1F5F2 |
| muted-foreground | #8A8A93 | #8A978F |
| primary (fills, buttons) | #D4202A | #1B7F45 |
| primary-foreground | #FFFFFF | #FFFFFF |
| primary-text (text/rings on dark) | #FF4D55 | #4ADE80 |
| metal (trim, dividers, title accent) | #F0B23A | #C9CCD1 |
| glow | = primary | = primary-text |
Fixed: `success` #22C55E, `destructive` #EF4444 (always with icon + text), `info` #3B82F6. Theme = `data-theme` on `<html>`. `index.html` defaults to `stark`; on the first `state` event the client applies `state.theme` (from `ceremony.config.json`); `?theme=doom|stark` on the URL overrides locally for testing.

## 2. Type
Geist Sans (UI), Geist Mono (labels, countdown, numbers), Barlow Condensed 600 uppercase (stage title). Stage scale (1080p): label 20, title 160–200, tagline 36, statement title 40, body 24. Remote scale: 14/16/20/28, buttons 24.

## 3. Components
shadcn: `button card badge alert-dialog input separator skeleton sonner`. Custom (max 6): `CurtainScene3D`, `Curtain2D`, `Countdown`, `TitleReveal`, `StatementsOverlay`, `RemoteButton` (large press target with pending/disabled/done states).

## 4. Stage blueprint
Layers bottom→top: dark backdrop (stage floor + back wall with soft light, built from tokens) → 3D curtain canvas → title/statement DOM overlay → badges (LOCAL OVERRIDE / RECONNECTING). Cursor hidden after 2s; `F` fullscreen.
**Curtains:** two panels, subdivided planes; vertex-shader pleats whose amplitude/frequency compress as progress goes 0→1; gather to the sides with slight lift; low sway noise. Velvet = `primary` darkened (~0.45) + fresnel sheen + fold shadowing; trim line = `metal`. Rod with finials, rope tie-backs with tassels, 2–3 additive spotlight cones, floating dust `Points`. Procedural geometry only. Progress = easeInOutCubic((serverNow − openedAt)/8s).
**Timeline:** −3…0s countdown · 0–1.2s lights dip + spotlight sweep · 0–8s gather · 5–8s lights rise · 8s+ title reveal · after the opening completes, render only when the curtain progress changes; fully dispose (cancel RAF, free GPU objects, `loseContext()`) when the curtains are open and no closing is pending, and recreate the scene if `close` or `reset` arrives.
**2D fallback:** one `.curtain-fallback` class in src/index.css (repeating-gradient pleats from tokens), two panels sliding with the same easing and timeline.
**Statements:** page size from state (default 4), cards 2×2, number badge `01`, mono track tag, title, body truncated to 4 lines; page dots; fade-up 80ms stagger.

## 5. Remote blueprint (mobile-first, 100svh, safe-area padding)
Passcode gate → Header (title + status chip + connection dot + stage dot) → two stacked full-width buttons (each ≥ 30% height) → footer row (Close curtains, Reset, page ◀ ▶ when in problems). Disconnected state: buttons disabled with a clear "Reconnecting…" banner.

## 6. Motion (only these)
Countdown, curtain animation, light rise, title reveal, statement stagger/crossfade, button press feedback. `prefers-reduced-motion`: countdown then a 600ms panel slide; no sway, no dust, instant statement swap. No flashing > 3/sec.

## 7. Banned
Hex outside src/index.css · arbitrary values · inline styles · gradient text · glassmorphism · neon box-shadows · emoji icons · extra fonts · particle libraries · downloaded 3D models/textures · franchise artwork · alert()/confirm().

## 8. Copy
Plain and short. Defaults (editable in `ceremony.config.json`): title "Grand Opening", tagline "The ceremony begins." Labels live in `src/lib/labels.ts`.
