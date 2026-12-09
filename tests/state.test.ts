import { describe, expect, it } from 'vitest';
import {
  CURTAIN_CLOSE_MS,
  CURTAIN_FADE_MS,
  CURTAIN_LINGER_MS,
  CURTAIN_OPEN_MS,
  CeremonyConfigSchema,
  canShowProblems,
  curtainProgress,
  curtainVisibility,
  totalStatementPages,
  type CeremonyConfig,
} from '../shared/protocol.ts';
import { AuthGuard } from '../server/auth.ts';
import { loadCeremonyConfig } from '../server/config.ts';
import {
  applyAction,
  createInitialState,
  reconcileClock,
  serializeStateForClient,
} from '../server/state.ts';

const TEST_CONFIG: CeremonyConfig = {
  title: 'Srujan 2026',
  tagline: 'Innovation Conclave',
  theme: 'stark',
  pageSize: 2,
  pageSeconds: 10,
  statements: [
    { track: 'T1 · AI', title: 'AI-01', body: 'First problem body' },
    { track: 'T2 · IoT', title: 'IoT-01', body: 'Second problem body' },
    { track: 'T3 · Sustainability', title: 'SUS-01', body: 'Third problem body' },
    { track: 'T1 · AI', title: 'AI-02', body: 'Fourth problem body' },
    { track: 'T2 · IoT', title: 'IoT-02', body: 'Fifth problem body' },
  ],
};

describe('ceremony state machine', () => {
  it('starts closed with no statements exposed', () => {
    const state = createInitialState(TEST_CONFIG);
    expect(state.phase).toBe('closed');
    expect(curtainProgress(state, 1000)).toBe(0);
    expect(canShowProblems(state, 1000)).toBe(false);
    const clientState = serializeStateForClient(state, 1000);
    expect(clientState.statements).toBeUndefined();
  });

  it('inaugurates immediately and is idempotent on repeat', () => {
    const initial = createInitialState(TEST_CONFIG);
    const first = applyAction(initial, { type: 'inaugurate' }, 10_000);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.changed).toBe(true);
    expect(first.state.phase).toBe('open');
    expect(first.state.openStartAt).toBe(10_000);
    expect(curtainProgress(first.state, 10_000)).toBe(0);
    expect(curtainProgress(first.state, 14_000)).toBeCloseTo(0.5, 5);
    expect(curtainProgress(first.state, 18_000)).toBe(1);
    expect(curtainVisibility(first.state, 18_000)).toBe(1);
    expect(curtainVisibility(first.state, 18_000 + CURTAIN_LINGER_MS)).toBe(1);
    expect(
      curtainVisibility(first.state, 18_000 + CURTAIN_LINGER_MS + CURTAIN_FADE_MS / 2),
    ).toBeCloseTo(0.5, 5);
    expect(
      curtainVisibility(first.state, 18_000 + CURTAIN_LINGER_MS + CURTAIN_FADE_MS),
    ).toBe(0);

    const second = applyAction(first.state, { type: 'inaugurate' }, 12_000);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.changed).toBe(false);
    expect(second.state.openStartAt).toBe(10_000);
    expect(second.state.seq).toBe(first.state.seq);
  });

  it('rejects show_problems before 8s and accepts at >= 8s', () => {
    const initial = createInitialState(TEST_CONFIG);
    const closedAttempt = applyAction(initial, { type: 'show_problems' }, 5_000);
    expect(closedAttempt.ok).toBe(false);
    if (!closedAttempt.ok) {
      expect(closedAttempt.code).toBe('invalid_phase');
    }

    const opened = applyAction(initial, { type: 'inaugurate' }, 10_000);
    if (!opened.ok) throw new Error('expected open');

    const earlyAttempt = applyAction(
      opened.state,
      { type: 'show_problems' },
      10_000 + CURTAIN_OPEN_MS - 1,
    );
    expect(earlyAttempt.ok).toBe(false);
    if (!earlyAttempt.ok) {
      expect(earlyAttempt.code).toBe('too_early');
    }

    const readyAttempt = applyAction(
      opened.state,
      { type: 'show_problems' },
      10_000 + CURTAIN_OPEN_MS,
    );
    expect(readyAttempt.ok).toBe(true);
    if (!readyAttempt.ok) return;
    expect(readyAttempt.state.phase).toBe('problems');

    const serializedOpen = serializeStateForClient(opened.state, 18_000);
    expect(serializedOpen.statements).toBeUndefined();

    const serializedProblems = serializeStateForClient(readyAttempt.state, 18_000);
    expect(serializedProblems.statements).toHaveLength(5);

    const repeatShow = applyAction(readyAttempt.state, { type: 'show_problems' }, 19_000);
    expect(repeatShow.ok).toBe(true);
    if (repeatShow.ok) {
      expect(repeatShow.changed).toBe(false);
    }
  });

  it('pages only in problems phase and wraps around', () => {
    const initial = createInitialState(TEST_CONFIG);
    const badPage = applyAction(initial, { type: 'page_next' }, 1000);
    expect(badPage.ok).toBe(false);
    if (!badPage.ok) expect(badPage.code).toBe('invalid_phase');

    const opened = applyAction(initial, { type: 'inaugurate' }, 1000);
    if (!opened.ok) throw new Error('expected open');
    const shown = applyAction(opened.state, { type: 'show_problems' }, 1000 + CURTAIN_OPEN_MS);
    if (!shown.ok) throw new Error('expected problems');

    const p1 = applyAction(shown.state, { type: 'page_next' }, 10_000);
    if (!p1.ok) throw new Error('expected p1');
    expect(p1.state.page).toBe(1);

    const p2 = applyAction(p1.state, { type: 'page_next' }, 11_000);
    if (!p2.ok) throw new Error('expected p2');
    expect(p2.state.page).toBe(2);

    const pWrap = applyAction(p2.state, { type: 'page_next' }, 12_000);
    if (!pWrap.ok) throw new Error('expected wrap');
    expect(pWrap.state.page).toBe(0);

    const pPrev = applyAction(pWrap.state, { type: 'page_prev' }, 13_000);
    if (!pPrev.ok) throw new Error('expected prev wrap');
    expect(pPrev.state.page).toBe(2);
  });

  it('closes over 5s and reconciles to closed, and resets anytime', () => {
    const initial = createInitialState(TEST_CONFIG);
    const opened = applyAction(initial, { type: 'inaugurate' }, 1000);
    if (!opened.ok) throw new Error('expected open');

    const closing = applyAction(opened.state, { type: 'close' }, 20_000);
    if (!closing.ok) throw new Error('expected closing');
    expect(closing.state.phase).toBe('closing');
    expect(curtainProgress(closing.state, 20_000)).toBe(1);
    expect(curtainProgress(closing.state, 22_500)).toBeCloseTo(0.5, 5);
    expect(curtainProgress(closing.state, 25_000)).toBe(0);

    const notYet = reconcileClock(closing.state, 20_000 + CURTAIN_CLOSE_MS - 1);
    expect(notYet.phase).toBe('closing');

    const done = reconcileClock(closing.state, 20_000 + CURTAIN_CLOSE_MS);
    expect(done.phase).toBe('closed');
    expect(done.openStartAt).toBeNull();
    expect(done.closeStartAt).toBeNull();

    const resetFromOpen = applyAction(opened.state, { type: 'reset' }, 12_000);
    expect(resetFromOpen.ok).toBe(true);
    if (resetFromOpen.ok) {
      expect(resetFromOpen.state.phase).toBe('closed');
      expect(resetFromOpen.state.openStartAt).toBeNull();
    }
  });
});

describe('admin auth guard', () => {
  it('accepts valid passcode and locks out on 5 failed attempts for 60s', () => {
    const guard = new AuthGuard('srujan-pass-2026');
    expect(guard.verify('::ffff:192.168.1.50', 'srujan-pass-2026', 1000)).toEqual({ ok: true });

    for (let i = 0; i < 4; i++) {
      expect(guard.verify('192.168.1.50', 'wrong-passcode', 2000 + i * 100)).toEqual({
        ok: false,
        reason: 'bad_passcode',
      });
    }

    expect(guard.verify('192.168.1.50', 'wrong-passcode', 3000)).toEqual({
      ok: false,
      reason: 'rate_limited',
    });

    // Even the correct passcode is rejected while locked
    expect(guard.verify('192.168.1.50', 'srujan-pass-2026', 10_000)).toEqual({
      ok: false,
      reason: 'rate_limited',
    });

    // Unlocks after 60s
    expect(guard.verify('192.168.1.50', 'srujan-pass-2026', 63_001)).toEqual({ ok: true });
  });
});

describe('statement paging and config bounds', () => {
  it('computes pages cleanly for 1, 4, 5, and 30 statements', () => {
    expect(totalStatementPages(1, 4)).toBe(1);
    expect(totalStatementPages(4, 4)).toBe(1);
    expect(totalStatementPages(5, 4)).toBe(2);
    expect(totalStatementPages(30, 4)).toBe(8);
    expect(totalStatementPages(30, 6)).toBe(5);
  });

  it('validates up to 30 statements and rejects 31', () => {
    const mkStmt = (i: number) => ({
      track: i % 3 === 0 ? 'T1 · AI' : i % 3 === 1 ? 'T2 · IoT' : 'T3 · Sustainability',
      title: `Problem ${i + 1}`,
      body: `Detailed problem statement description ${i + 1}`,
    });

    const ok30 = CeremonyConfigSchema.safeParse({
      ...TEST_CONFIG,
      statements: Array.from({ length: 30 }, (_, i) => mkStmt(i)),
    });
    expect(ok30.success).toBe(true);

    const tooMany = CeremonyConfigSchema.safeParse({
      ...TEST_CONFIG,
      statements: Array.from({ length: 31 }, (_, i) => mkStmt(i)),
    });
    expect(tooMany.success).toBe(false);
  });

  it('loads and validates the live ceremony.config.json with 15 statements across 4 pages', () => {
    const cfg = loadCeremonyConfig();
    expect(cfg.statements).toHaveLength(15);
    expect(totalStatementPages(cfg.statements.length, cfg.pageSize)).toBe(4);
  });
});
