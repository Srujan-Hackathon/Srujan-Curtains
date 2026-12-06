# RULES.md — Operating Rules for All Agents (always on)

Applies on top of AGENTS.md and GEMINI.md. If rules conflict: **AGENTS.md > DESIGN.md > this file > skills.**

---

## 1. Think before you build: the Self-Interview (mandatory)
Before writing or changing ANY code, answer these in 5–10 lines (in your plan, not a long essay). If an answer is "I don't know", go to Section 4.

1. **What exactly is asked?** Restate in one sentence. Which PRD line / BUILD_PLAN task does it map to?
2. **Is it in scope?** If not MUST in the PRD → stop and ask.
3. **What already exists?** Did I search the repo for an existing component, helper, route or type I can reuse?
4. **What is the simplest thing that works?** Could this be 20 lines instead of 200? Could I delete something instead?
5. **What can break?** Auth, scoring, timing, double-submit, mobile width, empty/error states, concurrent players.
6. **How will I prove it works?** Name the exact command, test, or screen check *before* coding.
7. **Which files will I touch?** List them. If > 5 files for one task, split the task.
8. **Am I certain about every API / prop / SQL function I'll use?** If not → verify (Section 4).

Do not start coding until all 8 have an answer.

## 2. Multi-agent work distribution
Use parallel agents only when work is independent. One **Lead** coordinates; others execute.

| Agent | Owns (only edits these) | Never touches |
|---|---|---|
| **Lead / Planner** | `docs/**`, `shared/protocol.ts` (the contract), task splitting, dependency gate, integration | feature code (tiny glue only) |
| **Server agent** | `server/**`, `tests/**` | `src/**` |
| **UI-Stage agent** | `src/stage/**`, `src/index.css` | `server/**`, `src/remote/**` |
| **UI-Remote agent** | `src/remote/**`, `src/lib/socket.ts` | `server/**`, `src/stage/**` |
| **QA / Reviewer** | read-only + tests; `/ui-audit`, lint, typecheck, build, rehearsal checklist | feature code (reports; owner fixes) |

**Protocol**
1. Lead splits the current phase into tasks, each with: owner, files, inputs, **contract**, acceptance check.
2. **Contracts first.** Before parallel work, Lead writes the socket events and payloads (zod schemas in `shared/protocol.ts`). Server implements them; both UIs code against them. No guessing the other side's shape.
3. **No overlapping files.** Two agents never edit the same file. Need a change in someone else's file → leave a note in `docs/HANDOFF.md` (what, why, file) instead of editing.
4. **Handoff note** (3–5 lines) when a task finishes: what changed, how to verify, known gaps.
5. QA agent reviews every finished task before Lead marks it done. Author never self-approves.
6. If only one agent is available, play the roles in sequence: Server → UI-Remote → UI-Stage → QA. Same rules.

## 3. Work in a loop until it is actually done (loop engineering)
Every task runs this loop. Do not skip steps and do not stop early.

```
PLAN → IMPLEMENT (smallest slice) → VERIFY (run it) → READ THE RESULT → FIX → VERIFY again → … → DONE
```
- **Verify with real evidence**: test output, build output, a screenshot at 375px and 1280px, a curl/response body. "It should work" is not evidence.
- **Read errors fully.** Fix the root cause, not the symptom. Never silence an error, delete a failing test, or add `any`/`@ts-ignore` to get green.
- **Done means**: acceptance check passes · `pnpm lint && pnpm typecheck && pnpm test && pnpm build` green · `/ui-audit` PASS for UI · no console errors · works on mobile width · smooth (no jank, no layout shift, no flash of wrong state).
- **Loop guard**: if the same fix fails **3 times**, stop. Write down what you tried and what you observed, then re-read the relevant docs or ask the human. Do not thrash.
- **Quality bar**: keep iterating until it is smooth and correct for the PRD scope — but "perfect" means *meeting the acceptance checks cleanly*, not adding extras. Polish = spacing, states, speed, accessibility. Not new features.

## 4. No hallucination — verify, never guess
- Never invent: package names, API methods, props, env vars, SQL functions, file paths, shadcn component variants, CLI flags.
- Before using anything you are not 100% sure of: **open the file / read the docs / check `package.json` / use the context7 skill / run `--help`**. Then use it.
- Check what exists with `ls`, `grep`, or reading the file — don't assume a function or component exists.
- If you cannot verify, say exactly: "I'm not sure about X. Here is what I checked: … Options: …" and ask. A question is cheaper than a wrong implementation.
- Don't claim something works, passes, or is deployed unless you ran it and saw it. Report failures honestly.
- Never invent copy facts (names, dates, numbers). Use ceremony fields or placeholders the human can edit.

## 5. No mistakes, no wasted tokens
- **Read narrowly**: open only the files the task needs. Don't re-read files you just wrote. Don't dump big logs; read the relevant lines.
- **Edit surgically**: patch the lines that change; don't rewrite whole files or regenerate unchanged code.
- **No repeated explanations**: plans and summaries are short. No restating the task back at length.
- **Batch**: group related edits and run checks once per batch, not after every keystroke.
- **Measure twice**: the Self-Interview (Section 1) exists to prevent rework. Rework is the biggest token waste.
- **Safety nets that are non-negotiable**: server-side scoring/validation, DB constraints, `requireAdmin()` on admin routes, secrets never in client code. Never skip these to move faster.
- **Irreversible actions need approval**: deleting files/data, DB resets, changing env, force-pushing.

## 6. Keep it simple
- If it works and meets the acceptance check, **ship it and move on.** Don't refactor, rename, or "improve" working code unless asked.
- Prefer: existing shadcn component > small helper > new abstraction. No new abstraction until it's used 3 times.
- No new dependency, endpoint, table, screen, or state library without asking.
- No premature optimization, no speculative flexibility, no config for things that never change, no clever one-liners that need a comment to explain.
- Code reads like the PRD: a teammate should understand any file in under a minute.
- When two solutions both work, pick the one with fewer files, fewer lines, fewer moving parts.

## 7. Communication
- Start each task with the Self-Interview summary (short). End with: **What changed · How I verified · Anything unresolved.**
- Ask at most the *minimum* questions needed, all at once, with your recommended default for each ("I'll use X unless you say otherwise").
- Don't ask permission for things already decided in AGENTS.md / PRD / DESIGN_SYSTEM.
