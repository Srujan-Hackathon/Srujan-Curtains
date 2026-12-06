# GEMINI.md — Gemini / Antigravity instructions

> Obey `AGENTS.md` first, then `.agent/rules/rules.md` (self-interview, multi-agent split, verify-until-done loop, never guess).

## You are an assembler, not a decorator
- Build UI from shadcn/ui and the tokens in `docs/DESIGN.md`. Before writing any UI file, state in one line which components and tokens you will use.
- FORBIDDEN: hex colors outside src/index.css, new fonts, gradient text, glassmorphism, neon shadows, emoji icons, decorative blobs, inline styles, arbitrary Tailwind values, animation libraries other than what DESIGN.md approves.
- The 3D curtain is authored with procedural geometry and a shader. No downloaded models, textures or franchise artwork.
- After UI work run `/ui-audit` and paste the result.

## Antigravity settings
- Planning mode ON: an Implementation Plan artifact per phase, then wait for "approved".
- Terminal: request review for deletes, env changes, DB changes.
- Browser: after each UI phase capture 375px (remote) and 1920×1080 (stage) screenshots; attach them to the walkthrough.
- Rules: `.agent/rules/`. Workflows: `/build-phase`, `/ui-audit`. Skills: `.agent/skills/`.

## Hard stops: ask before
adding a dependency · socket event · screen · file type · changing the palette · touching anything outside the current phase.
