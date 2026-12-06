# Rule: design (always on)
- shadcn/ui + the custom components in docs/DESIGN.md only. Tokens only; hex only in src/index.css.
- Two palettes via CSS variables (`stark` default, `doom`). Components never name a theme.
- Fonts: Geist Sans (UI), Geist Mono (numbers, labels), Barlow Condensed (stage title only).
- Motion allowed only where DESIGN.md §6 lists it; always honor prefers-reduced-motion.
- WebGL (three.js) allowed on the stage page `/` only; dispose it when the curtains finish opening.
