import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import type { Action, ActionErrorCode } from '@shared/protocol';
import { Toaster } from '@/components/ui/sonner';
import { LABELS } from '@/lib/labels';
import { useCeremony } from '@/lib/socket';
import { PasscodeGate } from '@/remote/PasscodeGate';
import { RemoteButton } from '@/remote/RemoteButton';
import { StatusChip } from '@/remote/StatusChip';

const PASSCODE_STORAGE_KEY = 'srujan_admin_passcode';

function readStoredPasscode(): string {
  try {
    return window.sessionStorage.getItem(PASSCODE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeStoredPasscode(passcode: string): void {
  try {
    window.sessionStorage.setItem(PASSCODE_STORAGE_KEY, passcode);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function clearStoredPasscode(): void {
  try {
    window.sessionStorage.removeItem(PASSCODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function getActionErrorMessage(code: ActionErrorCode): string {
  return LABELS.remote.errors[code];
}

export function Remote() {
  const [passcode, setPasscode] = useState<string>(() => readStoredPasscode());

  const {
    state,
    connected,
    hasConnectedOnce,
    authError,
    stagesConnected,
    problemsReady,
    pendingAction,
    sendAction,
  } = useCeremony({
    role: 'admin',
    passcode,
  });

  useEffect(() => {
    if (authError === 'bad_passcode' || authError === 'bad_handshake') {
      clearStoredPasscode();
    }
  }, [authError]);

  function handlePasscodeSubmit(nextPasscode: string): void {
    writeStoredPasscode(nextPasscode);
    if (nextPasscode === passcode) {
      setPasscode('');
      window.setTimeout(() => {
        setPasscode(nextPasscode);
      }, 0);
      return;
    }
    setPasscode(nextPasscode);
  }

  async function handleAction(action: Action): Promise<void> {
    const ack = await sendAction(action);
    if (!ack.ok) {
      toast.error(getActionErrorMessage(ack.code));
    }
  }

  if (!passcode || authError !== null) {
    return (
      <>
        <PasscodeGate authError={authError} onSubmit={handlePasscodeSubmit} />
        <Toaster />
      </>
    );
  }

  const phase = state?.phase;
  const curtainsDone = phase === 'open' || phase === 'problems';
  const curtainsDisabled =
    !connected || pendingAction !== null || curtainsDone;

  let curtainsHelper: string = LABELS.remote.curtains.ready;
  if (phase === 'open' && !problemsReady) {
    curtainsHelper = LABELS.remote.curtains.opening;
  } else if (curtainsDone) {
    curtainsHelper = LABELS.remote.curtains.opened;
  }

  const problemsDone = phase === 'problems';
  const problemsDisabled = !(connected && problemsReady && pendingAction === null);

  let problemsHelper: string = LABELS.remote.problems.locked;
  if (problemsDone) {
    problemsHelper = LABELS.remote.problems.shown;
  } else if (problemsReady) {
    problemsHelper = LABELS.remote.problems.ready;
  }

  return (
    <div className="min-h-dvh bg-remote-bg text-remote-fg flex flex-col">
      <header className="px-4 pt-4 pb-3 border-b border-remote-border flex flex-col gap-3">
        <h1 className="font-display text-xl font-semibold tracking-tight text-remote-fg truncate">
          {state?.title ?? LABELS.stage.defaultTitle}
        </h1>
        <StatusChip
          phase={phase}
          problemsReady={problemsReady}
          connected={connected}
          stagesConnected={stagesConnected}
        />
      </header>

      {!connected && hasConnectedOnce ? (
        <div
          role="status"
          className="mx-4 mt-4 rounded-xl border border-warning-500/40 bg-warning-500/10 px-4 py-3 flex items-center gap-2.5 text-sm text-warning-200"
        >
          <WifiOff
            className="size-4 shrink-0 text-warning-500"
            aria-hidden="true"
          />
          <span>{LABELS.remote.reconnectingBanner}</span>
        </div>
      ) : null}

      <main className="flex-1 flex flex-col gap-4 p-4">
        <RemoteButton
          label={LABELS.remote.curtains.label}
          helperText={curtainsHelper}
          variant="curtains"
          pending={pendingAction === 'inaugurate'}
          done={curtainsDone}
          disabled={curtainsDisabled}
          onClick={() => void handleAction({ type: 'inaugurate' })}
        />

        <RemoteButton
          label={LABELS.remote.problems.label}
          helperText={problemsHelper}
          variant="problems"
          pending={pendingAction === 'show_problems'}
          done={problemsDone}
          disabled={problemsDisabled}
          onClick={() => void handleAction({ type: 'show_problems' })}
        />
      </main>

      <Toaster />
    </div>
  );
}
