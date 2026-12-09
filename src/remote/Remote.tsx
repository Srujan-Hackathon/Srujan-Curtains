import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RotateCcw, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import {
  totalStatementPages,
  type Action,
  type ActionErrorCode,
} from '@shared/protocol';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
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

  const totalPages =
    phase === 'problems' && state?.statements
      ? totalStatementPages(state.statements.length, state.pageSize)
      : 1;
  const activePage = phase === 'problems' && state ? (state.page % totalPages) + 1 : 1;
  const pageLabel = phase === 'problems' ? `Page ${activePage} / ${totalPages}` : undefined;
  const pagingEnabled =
    connected &&
    pendingAction === null &&
    phase === 'problems' &&
    totalPages > 1;
  const restartDisabled =
    !connected || pendingAction !== null || !phase || phase === 'closed';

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
          pageLabel={pageLabel}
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

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            disabled={!pagingEnabled}
            aria-busy={pendingAction === 'page_prev' || undefined}
            onClick={() => void handleAction({ type: 'page_prev' })}
            className="min-h-16 h-16 rounded-2xl border border-remote-border bg-remote-surface px-4 text-lg font-semibold text-remote-fg hover:bg-remote-surface-hover focus-visible:ring-2 focus-visible:ring-remote-ring focus-visible:ring-offset-2 focus-visible:ring-offset-remote-bg disabled:opacity-40 disabled:pointer-events-none"
          >
            {pendingAction === 'page_prev' ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : (
              <ChevronLeft className="size-5" aria-hidden="true" />
            )}
            <span>{LABELS.remote.paging.back}</span>
          </Button>

          <Button
            type="button"
            disabled={!pagingEnabled}
            aria-busy={pendingAction === 'page_next' || undefined}
            onClick={() => void handleAction({ type: 'page_next' })}
            className="min-h-16 h-16 rounded-2xl border border-remote-border bg-remote-surface px-4 text-lg font-semibold text-remote-fg hover:bg-remote-surface-hover focus-visible:ring-2 focus-visible:ring-remote-ring focus-visible:ring-offset-2 focus-visible:ring-offset-remote-bg disabled:opacity-40 disabled:pointer-events-none"
          >
            <span>{LABELS.remote.paging.next}</span>
            {pendingAction === 'page_next' ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-5" aria-hidden="true" />
            )}
          </Button>
        </div>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              disabled={restartDisabled}
              aria-busy={pendingAction === 'reset' || undefined}
              className="min-h-12 h-12 w-full rounded-xl border border-remote-border bg-remote-surface px-4 text-sm font-semibold text-remote-fg hover:bg-remote-surface-hover focus-visible:ring-2 focus-visible:ring-remote-ring focus-visible:ring-offset-2 focus-visible:ring-offset-remote-bg disabled:opacity-40 disabled:pointer-events-none"
            >
              {pendingAction === 'reset' ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-4" aria-hidden="true" />
              )}
              <span>{LABELS.remote.restart.button}</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="bg-remote-surface border-remote-border text-remote-fg">
            <AlertDialogHeader>
              <AlertDialogTitle className="font-display text-xl text-remote-fg">
                {LABELS.remote.restart.title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-remote-muted">
                {LABELS.remote.restart.description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-12 h-12 border-remote-border bg-remote-bg text-remote-fg hover:bg-remote-surface-hover hover:text-remote-fg">
                {LABELS.remote.restart.cancel}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => void handleAction({ type: 'reset' })}
                className="min-h-12 h-12 bg-remote-btn-curtains text-remote-btn-curtains-fg hover:bg-remote-btn-curtains-hover"
              >
                {LABELS.remote.restart.confirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>

      <Toaster />
    </div>
  );
}
