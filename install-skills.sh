#!/usr/bin/env bash
set -e
npx skills add anthropics/skills --skill frontend-design
npx skills add vercel-labs/agent-skills --skill web-design-guidelines --skill vercel-react-best-practices
npx skills add intellectronica/agent-skills --skill context7
npx skills add supercent-io/skills-template --skill web-accessibility
npx get-shit-done-cc@latest --antigravity --local
# npx skills find threejs   # review candidates, then add one manually
npx skills list
