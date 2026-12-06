import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  CURTAIN_CLOSE_MS,
  CURTAIN_FADE_MS,
  CURTAIN_LINGER_MS,
  CURTAIN_OPEN_MS,
  ClientStateSchema,
  PresenceSchema,
  ThemeSchema,
  canShowProblems,
  curtainProgress,
  curtainVisibility,
  type Action,
  type ActionAck,
  type ClientState,
  type Theme,
} from '@shared/protocol';
import { LABELS } from '@/lib/labels';
import { getServerNow, syncServerOffset } from '@/lib/time-sync';

const ACTION_TIMEOUT_MS = 4000;

export type AuthError = 'bad_passcode' | 'rate_limited' | 'bad_handshake' | null;

export interface UseCeremonyOptions {
  role: 'stage' | 'admin';
  passcode?: string;
}

export interface UseCeremonyResult {
  state: ClientState | null;
  connected: boolean;
  hasConnectedOnce: boolean;
  authError: AuthError;
  stagesConnected: number;
  offsetMs: number;
  serverNow: number;
  progress: number;
  visibility: number;
  problemsReady: boolean;
  pendingAction: Action['type'] | null;
  sendAction: (action: Action) => Promise<ActionAck>;
  applyLocalOverride: () => void;
  isLocalOverride: boolean;
}

function getQueryThemeOverride(): Theme | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const parsed = ThemeSchema.safeParse(params.get('theme'));
  return parsed.success ? parsed.data : null;
}

function parseAuthError(message: string): AuthError {
  if (message === 'bad_passcode') return 'bad_passcode';
  if (message === 'rate_limited') return 'rate_limited';
  if (message === 'bad_handshake') return 'bad_handshake';
  return null;
}

export function useCeremony(options: UseCeremonyOptions): UseCeremonyResult {
  const { role, passcode } = options;

  const [state, setState] = useState<ClientState | null>(null);
  const [connected, setConnected] = useState(false);
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);
  const [authError, setAuthError] = useState<AuthError>(null);
  const [stagesConnected, setStagesConnected] = useState(0);
  const [offsetMs, setOffsetMs] = useState(0);
  const [serverNow, setServerNow] = useState(() => Date.now());
  const [pendingAction, setPendingAction] = useState<Action['type'] | null>(null);
  const [isLocalOverride, setIsLocalOverride] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const offsetRef = useRef(0);
  const hasSyncedRef = useRef(false);
  const pendingRef = useRef<Action['type'] | null>(null);

  useEffect(() => {
    const queryTheme = getQueryThemeOverride();
    const resolvedTheme = queryTheme ?? state?.theme ?? 'stark';
    document.documentElement.dataset.theme = resolvedTheme;
  }, [state?.theme]);

  const shouldConnect = role === 'stage' || Boolean(passcode && passcode.length > 0);

  useEffect(() => {
    if (!shouldConnect) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }

    let active = true;
    hasSyncedRef.current = false;

    const socket = io({
      auth: role === 'admin' ? { role: 'admin', passcode } : { role: 'stage' },
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (!active) return;
      setConnected(true);
      setHasConnectedOnce(true);
      setAuthError(null);

      void syncServerOffset(socket).then((nextOffset) => {
        if (!active) return;
        hasSyncedRef.current = true;
        offsetRef.current = nextOffset;
        setOffsetMs(nextOffset);
        setServerNow(getServerNow(nextOffset));
      });
    });

    socket.on('disconnect', () => {
      if (!active) return;
      setConnected(false);
    });

    socket.on('connect_error', (err: Error) => {
      if (!active) return;
      setConnected(false);
      const parsedError = parseAuthError(err.message);
      if (parsedError !== null) {
        setAuthError(parsedError);
        socket.disconnect();
      }
    });

    socket.on('state', (raw: unknown) => {
      if (!active) return;
      const parsed = ClientStateSchema.safeParse(raw);
      if (!parsed.success) return;

      if (!hasSyncedRef.current) {
        const roughOffset = parsed.data.serverNow - Date.now();
        offsetRef.current = roughOffset;
        setOffsetMs(roughOffset);
      }

      setIsLocalOverride(false);
      setState(parsed.data);
      setServerNow(getServerNow(offsetRef.current));
    });

    socket.on('presence', (raw: unknown) => {
      if (!active) return;
      const parsed = PresenceSchema.safeParse(raw);
      if (!parsed.success) return;
      setStagesConnected(parsed.data.stages);
    });

    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [role, passcode, shouldConnect]);

  useEffect(() => {
    const syncNow = () => {
      setServerNow(getServerNow(offsetRef.current));
    };
    const handleVisibility = () => {
      if (!document.hidden) syncNow();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncNow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncNow);
    };
  }, []);

  useEffect(() => {
    if (!state) return;

    if (state.phase === 'problems') {
      const intervalId = window.setInterval(() => {
        setServerNow(getServerNow(offsetRef.current));
      }, 1000);
      return () => {
        window.clearInterval(intervalId);
      };
    }

    const now = getServerNow(offsetRef.current);
    const openUnlockDelay =
      state.phase === 'open' && state.openStartAt !== null
        ? state.openStartAt + CURTAIN_OPEN_MS - now
        : -1;

    const unlockTimer =
      openUnlockDelay > 0
        ? window.setTimeout(() => {
            setServerNow(getServerNow(offsetRef.current));
          }, openUnlockDelay + 25)
        : undefined;

    const totalOpenWindowMs = CURTAIN_OPEN_MS + CURTAIN_LINGER_MS + CURTAIN_FADE_MS;
    const isOpening =
      state.phase === 'open' &&
      state.openStartAt !== null &&
      now < state.openStartAt + totalOpenWindowMs;

    const isClosing =
      state.phase === 'closing' &&
      state.closeStartAt !== null &&
      now < state.closeStartAt + CURTAIN_CLOSE_MS;

    if (!isOpening && !isClosing) {
      return () => {
        if (unlockTimer !== undefined) window.clearTimeout(unlockTimer);
      };
    }

    let rafId = 0;
    const tick = () => {
      const nextNow = getServerNow(offsetRef.current);
      setServerNow(nextNow);

      const stillOpening =
        state.phase === 'open' &&
        (curtainVisibility(state, nextNow) > 0 || !canShowProblems(state, nextNow));
      const stillClosing =
        state.phase === 'closing' && curtainProgress(state, nextNow) > 0;

      if (stillOpening || stillClosing) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (unlockTimer !== undefined) window.clearTimeout(unlockTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, [state]);

  const sendAction = useCallback(async (action: Action): Promise<ActionAck> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return { ok: false, code: 'unauthorized' };
    }
    if (pendingRef.current !== null) {
      return { ok: false, code: 'invalid_phase' };
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(30);
    }

    pendingRef.current = action.type;
    setPendingAction(action.type);

    try {
      const ack = (await socket
        .timeout(ACTION_TIMEOUT_MS)
        .emitWithAck('action', action)) as ActionAck;

      if (ack.ok) {
        setIsLocalOverride(false);
        setState(ack.state);
        setServerNow(getServerNow(offsetRef.current));
      }
      return ack;
    } catch {
      return { ok: false, code: 'bad_payload' };
    } finally {
      pendingRef.current = null;
      setPendingAction(null);
    }
  }, []);

  const applyLocalOverride = useCallback(() => {
    const now = getServerNow(offsetRef.current);
    setIsLocalOverride(true);
    setServerNow(now);
    setState((prev) => {
      if (!prev) {
        return {
          phase: 'open',
          seq: 1,
          openStartAt: now,
          closeStartAt: null,
          page: 0,
          pageSize: 4,
          pageSeconds: 15,
          title: LABELS.stage.defaultTitle,
          tagline: LABELS.stage.defaultTagline,
          theme: getQueryThemeOverride() ?? 'stark',
          serverNow: now,
        };
      }
      if (prev.phase !== 'closed') {
        return prev;
      }
      return {
        ...prev,
        phase: 'open',
        seq: prev.seq + 1,
        openStartAt: now,
        closeStartAt: null,
        serverNow: now,
      };
    });
  }, []);

  const progress = useMemo(
    () => (state ? curtainProgress(state, serverNow) : 0),
    [state, serverNow],
  );

  const visibility = useMemo(
    () => (state ? curtainVisibility(state, serverNow) : 1),
    [state, serverNow],
  );

  const problemsReady = useMemo(
    () => (state ? canShowProblems(state, serverNow) : false),
    [state, serverNow],
  );

  return {
    state,
    connected: shouldConnect && connected,
    hasConnectedOnce,
    authError,
    stagesConnected,
    offsetMs,
    serverNow,
    progress,
    visibility,
    problemsReady,
    pendingAction,
    sendAction,
    applyLocalOverride,
    isLocalOverride,
  };
}
