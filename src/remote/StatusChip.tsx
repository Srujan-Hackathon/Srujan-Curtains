import type { Phase } from '@shared/protocol';
import { Badge } from '@/components/ui/badge';
import { LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

export interface StatusChipProps {
  phase: Phase | undefined;
  problemsReady: boolean;
  connected: boolean;
  stagesConnected: number;
  pageLabel?: string;
}

function getPhaseLabel(phase: Phase | undefined, problemsReady: boolean): string {
  if (!phase || phase === 'closed') return LABELS.remote.status.phases.closed;
  if (phase === 'open') {
    return problemsReady
      ? LABELS.remote.status.phases.open
      : LABELS.remote.status.phases.opening;
  }
  if (phase === 'problems') return LABELS.remote.status.phases.problems;
  return LABELS.remote.status.phases.closing;
}

export function StatusChip({
  phase,
  problemsReady,
  connected,
  stagesConnected,
  pageLabel,
}: StatusChipProps) {
  const phaseLabel = getPhaseLabel(phase, problemsReady);
  const hasStage = stagesConnected > 0;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge
        variant="outline"
        className="border-remote-border bg-remote-surface text-remote-fg font-mono text-xs tracking-wider px-2.5 py-1"
      >
        {phaseLabel}
      </Badge>

      {pageLabel ? (
        <Badge
          variant="outline"
          className="border-remote-border bg-remote-surface text-remote-fg font-mono text-xs tracking-wider px-2.5 py-1"
        >
          {pageLabel}
        </Badge>
      ) : null}

      <Badge
        variant="outline"
        className="border-remote-border bg-remote-surface text-remote-fg text-xs font-medium px-2.5 py-1 gap-1.5"
      >
        <span
          className={cn(
            'size-2 rounded-full shrink-0',
            connected ? 'bg-success-500' : 'bg-warning-500 animate-pulse motion-reduce:animate-none',
          )}
          aria-hidden="true"
        />
        <span>
          {connected
            ? LABELS.remote.status.connected
            : LABELS.remote.status.reconnecting}
        </span>
      </Badge>

      <Badge
        variant="outline"
        className="border-remote-border bg-remote-surface text-remote-fg text-xs font-medium px-2.5 py-1 gap-1.5"
      >
        <span
          className={cn(
            'size-2 rounded-full shrink-0',
            hasStage ? 'bg-success-500' : 'bg-remote-muted',
          )}
          aria-hidden="true"
        />
        <span>
          {hasStage
            ? LABELS.remote.status.stageConnected
            : LABELS.remote.status.noStage}
        </span>
      </Badge>
    </div>
  );
}
