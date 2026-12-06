---
description: Audit UI against docs/DESIGN.md before finishing a task
---
Answer PASS/FAIL with file:line for each FAIL.
1. Only shadcn/ui + approved custom components? 2. Any hex, arbitrary Tailwind value or inline style outside src/index.css? (grep `#[0-9a-fA-F]{3,6}`, `\[[0-9]+px\]`, `style=`)
3. Both palettes checked (stark, doom)? No theme name or color hardcoded in components?
4. Loading, empty and error states present? 5. Admin at 375px: no horizontal scroll, targets ≥ 44px? Stage at 1920×1080 and 3840×2160: text readable from 5 m?
6. Keyboard + visible focus; contrast AA on every token pair?
7. Motion only from the approved list; reduced-motion path verified; no flashing > 3/sec?
8. Fallbacks verified: `?mode=2d`, WebGL off, network lost?
9. Run `web-design-guidelines` and `web-accessibility` on changed files and list findings.
Fix all FAILs and re-run.
