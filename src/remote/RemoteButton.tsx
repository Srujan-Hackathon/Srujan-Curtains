import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface RemoteButtonProps {
  label: string;
  helperText?: string;
  variant: 'curtains' | 'problems';
  pending?: boolean;
  done?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function RemoteButton({
  label,
  helperText,
  variant,
  pending = false,
  done = false,
  disabled = false,
  onClick,
}: RemoteButtonProps) {
  const isCurtains = variant === 'curtains';

  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(
        'w-full flex-1 min-h-28 h-auto rounded-2xl px-6 py-6 flex flex-col items-start justify-between gap-3 text-left whitespace-normal transition-colors',
        'focus-visible:ring-2 focus-visible:ring-remote-ring focus-visible:ring-offset-2 focus-visible:ring-offset-remote-bg',
        'active:translate-y-0.5 disabled:opacity-45 disabled:pointer-events-none',
        isCurtains
          ? 'bg-remote-btn-curtains text-remote-btn-curtains-fg hover:bg-remote-btn-curtains-hover'
          : 'bg-remote-btn-problems text-remote-btn-problems-fg hover:bg-remote-btn-problems-hover',
      )}
    >
      <div className="flex w-full items-center justify-between gap-4">
        <span className="font-display text-2xl font-semibold tracking-tight leading-tight">
          {label}
        </span>
        {pending ? (
          <Loader2 className="size-6 shrink-0 animate-spin" aria-hidden="true" />
        ) : done ? (
          <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
        ) : null}
      </div>

      {helperText ? (
        <span
          className={cn(
            'text-sm font-normal leading-snug',
            isCurtains
              ? 'text-remote-btn-curtains-fg'
              : 'text-remote-btn-problems-fg',
          )}
        >
          {helperText}
        </span>
      ) : null}
    </Button>
  );
}
