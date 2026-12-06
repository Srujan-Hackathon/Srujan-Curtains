import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Phase } from '@shared/protocol';

export interface Curtain2DProps {
  progress: number;
  visibility: number;
  phase: Phase;
}

export function Curtain2D({ progress, visibility, phase }: Curtain2DProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const clampedVisibility = Math.max(0, Math.min(1, visibility));

  const effectiveProgress = prefersReducedMotion
    ? phase === 'open' || phase === 'problems'
      ? 1
      : 0
    : clampedProgress;

  const effectiveVisibility = prefersReducedMotion
    ? clampedVisibility < 0.5 || phase === 'problems'
      ? 0
      : 1
    : phase === 'problems'
      ? 0
      : clampedVisibility;

  const isHidden = effectiveVisibility <= 0.001 || phase === 'problems';
  const isUnobstructed = isHidden || effectiveProgress >= 0.999;

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty('--curtain-p', String(effectiveProgress));
    el.style.setProperty('--curtain-v', String(effectiveVisibility));
  }, [effectiveProgress, effectiveVisibility]);

  return (
    <div
      ref={rootRef}
      aria-hidden={isUnobstructed}
      className={cn(
        'curtain-overlay-root fixed inset-0 z-30 overflow-hidden',
        isUnobstructed ? 'pointer-events-none' : 'pointer-events-auto',
      )}
    >
      {/* Theater stage backdrop behind parting panels */}
      <div className="curtain-stage-backdrop absolute inset-0 bg-curtain-bg">
        <div className="absolute inset-0 bg-gradient-to-b from-curtain-glow/15 via-transparent to-curtain-bg/90" />
      </div>

      {/* Left and right pleated velvet curtain panels (~14% wing gather stays for 5s) */}
      <div className="relative flex h-full w-full">
        <div className="curtain-fallback curtain-panel-left relative h-full w-1/2 border-r-4 border-curtain-metal shadow-2xl">
          <div className="pointer-events-none absolute inset-y-0 right-1.5 w-px bg-curtain-metal/40" />
        </div>
        <div className="curtain-fallback curtain-panel-right relative h-full w-1/2 border-l-4 border-curtain-metal shadow-2xl">
          <div className="pointer-events-none absolute inset-y-0 left-1.5 w-px bg-curtain-metal/40" />
        </div>
      </div>

      {/* Overhead pelmet / valance */}
      <div className="curtain-fallback pointer-events-none absolute inset-x-0 top-0 z-10 h-10 border-b-2 border-curtain-metal shadow-lg sm:h-12 lg:h-14" />
    </div>
  );
}
