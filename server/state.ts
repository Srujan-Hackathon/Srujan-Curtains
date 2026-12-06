import {
  CURTAIN_CLOSE_MS,
  canShowProblems,
  totalStatementPages,
  type Action,
  type ActionErrorCode,
  type CeremonyConfig,
  type ClientState,
  type Phase,
} from '../shared/protocol.ts';

export interface ServerState {
  phase: Phase;
  seq: number;
  openStartAt: number | null;
  closeStartAt: number | null;
  page: number;
  config: CeremonyConfig;
}

export function createInitialState(config: CeremonyConfig): ServerState {
  return {
    phase: 'closed',
    seq: 0,
    openStartAt: null,
    closeStartAt: null,
    page: 0,
    config,
  };
}

export function reconcileClock(state: ServerState, now: number): ServerState {
  if (
    state.phase === 'closing' &&
    state.closeStartAt !== null &&
    now >= state.closeStartAt + CURTAIN_CLOSE_MS
  ) {
    return {
      ...state,
      phase: 'closed',
      seq: state.seq + 1,
      openStartAt: null,
      closeStartAt: null,
      page: 0,
    };
  }
  return state;
}

export type ApplyActionResult =
  | { ok: true; state: ServerState; changed: boolean }
  | { ok: false; code: ActionErrorCode; state: ServerState };

export function applyAction(
  currentState: ServerState,
  action: Action,
  now: number,
): ApplyActionResult {
  const state = reconcileClock(currentState, now);

  switch (action.type) {
    case 'inaugurate': {
      if (state.phase === 'open' || state.phase === 'problems') {
        return { ok: true, state, changed: state !== currentState };
      }
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          phase: 'open',
          seq: state.seq + 1,
          openStartAt: now,
          closeStartAt: null,
          page: 0,
        },
      };
    }

    case 'show_problems': {
      if (state.phase === 'problems') {
        return { ok: true, state, changed: state !== currentState };
      }
      if (state.phase !== 'open') {
        return { ok: false, code: 'invalid_phase', state };
      }
      if (!canShowProblems(state, now)) {
        return { ok: false, code: 'too_early', state };
      }
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          phase: 'problems',
          seq: state.seq + 1,
          page: 0,
        },
      };
    }

    case 'page_next': {
      if (state.phase !== 'problems') {
        return { ok: false, code: 'invalid_phase', state };
      }
      const pages = totalStatementPages(
        state.config.statements.length,
        state.config.pageSize,
      );
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          seq: state.seq + 1,
          page: (state.page + 1) % pages,
        },
      };
    }

    case 'page_prev': {
      if (state.phase !== 'problems') {
        return { ok: false, code: 'invalid_phase', state };
      }
      const pages = totalStatementPages(
        state.config.statements.length,
        state.config.pageSize,
      );
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          seq: state.seq + 1,
          page: (state.page - 1 + pages) % pages,
        },
      };
    }

    case 'close': {
      if (state.phase === 'closed' || state.phase === 'closing') {
        return { ok: true, state, changed: state !== currentState };
      }
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          phase: 'closing',
          seq: state.seq + 1,
          closeStartAt: now,
        },
      };
    }

    case 'reset': {
      if (state.phase === 'closed') {
        return { ok: true, state, changed: state !== currentState };
      }
      return {
        ok: true,
        changed: true,
        state: {
          ...state,
          phase: 'closed',
          seq: state.seq + 1,
          openStartAt: null,
          closeStartAt: null,
          page: 0,
        },
      };
    }
  }
}

export function serializeStateForClient(state: ServerState, now: number): ClientState {
  const reconciled = reconcileClock(state, now);
  const base: ClientState = {
    phase: reconciled.phase,
    seq: reconciled.seq,
    openStartAt: reconciled.openStartAt,
    closeStartAt: reconciled.closeStartAt,
    page: reconciled.page,
    pageSize: reconciled.config.pageSize,
    pageSeconds: reconciled.config.pageSeconds,
    title: reconciled.config.title,
    tagline: reconciled.config.tagline,
    theme: reconciled.config.theme,
    serverNow: now,
  };

  if (reconciled.phase === 'problems') {
    base.statements = reconciled.config.statements;
  }

  return base;
}
