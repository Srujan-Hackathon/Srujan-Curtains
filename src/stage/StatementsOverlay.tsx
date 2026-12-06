import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  CURTAIN_OPEN_MS,
  totalStatementPages,
  type ClientState,
} from '@shared/protocol';

export interface StatementsOverlayProps {
  state: ClientState;
  serverNow: number;
}

interface TrackStyle {
  card: string;
  badge: string;
  index: string;
}

function getTrackStyle(track: string): TrackStyle {
  const normalized = track.toLowerCase();
  if (normalized.includes('iot')) {
    return {
      card: 'bg-track-iot-bg border-track-iot-border text-track-iot-text',
      badge: 'border-track-iot-border bg-background text-track-iot-text',
      index: 'border-track-iot-border bg-background text-track-iot-text',
    };
  }
  if (normalized.includes('sus')) {
    return {
      card: 'bg-track-sus-bg border-track-sus-border text-track-sus-text',
      badge: 'border-track-sus-border bg-background text-track-sus-text',
      index: 'border-track-sus-border bg-background text-track-sus-text',
    };
  }
  return {
    card: 'bg-track-ai-bg border-track-ai-border text-track-ai-text',
    badge: 'border-track-ai-border bg-background text-track-ai-text',
    index: 'border-track-ai-border bg-background text-track-ai-text',
  };
}

export function StatementsOverlay({ state, serverNow }: StatementsOverlayProps) {
  const statements = state.statements;
  if (state.phase !== 'problems' || !statements || statements.length === 0) {
    return null;
  }

  const totalPages = totalStatementPages(statements.length, state.pageSize);
  const autoOffset =
    state.openStartAt !== null
      ? Math.floor(
          Math.max(0, serverNow - (state.openStartAt + CURTAIN_OPEN_MS)) /
            (state.pageSeconds * 1000),
        )
      : 0;
  const activePage = (state.page + autoOffset) % totalPages;
  const startIndex = activePage * state.pageSize;
  const visibleStatements = statements.slice(startIndex, startIndex + state.pageSize);

  const gridLayoutClass =
    visibleStatements.length === 1
      ? 'max-w-4xl grid-cols-1'
      : visibleStatements.length > 4
        ? 'max-w-7xl grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
        : 'max-w-7xl grid-cols-1 md:grid-cols-2';
  const isDenseGrid = visibleStatements.length > 4;

  return (
    <section
      aria-label="Problem Statements"
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto bg-background px-5 py-6 sm:px-10 sm:py-8 lg:px-16 lg:py-10"
    >
      <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-b border-border pb-4 sm:pb-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <span
            lang="hi"
            className="font-devanagari text-2xl leading-none text-jade-600 sm:text-3xl lg:text-4xl"
          >
            सृजन
          </span>
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
            {state.title}
          </h2>
        </div>

        <Badge
          variant="outline"
          className="border-border bg-surface-alt px-4 py-1.5 font-mono text-xs font-semibold tracking-wider text-secondary-foreground uppercase sm:text-sm lg:text-base"
        >
          Page {activePage + 1} / {totalPages}
        </Badge>
      </header>

      <div className={cn('mx-auto my-auto grid w-full gap-6 py-6 lg:gap-8', gridLayoutClass)}>
        {visibleStatements.map((statement, idx) => {
          const itemNumber = String(startIndex + idx + 1).padStart(2, '0');
          const trackStyle = getTrackStyle(statement.track);

          return (
            <Card
              key={`${activePage}-${itemNumber}-${statement.title}`}
              className={cn(
                'animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none gap-4 rounded-2xl border shadow-none',
                isDenseGrid ? 'p-5 sm:p-6' : 'p-6 sm:p-7 lg:p-8',
                trackStyle.card,
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between gap-3 p-0">
                <span
                  className={cn(
                    'inline-flex items-center justify-center rounded-lg border px-3 py-1 font-mono text-sm font-bold tracking-wider sm:text-base lg:text-lg',
                    trackStyle.index,
                  )}
                >
                  {itemNumber}
                </span>

                <Badge
                  variant="outline"
                  className={cn(
                    'px-3 py-1 font-mono text-xs font-semibold tracking-wider uppercase sm:text-sm',
                    trackStyle.badge,
                  )}
                >
                  {statement.track}
                </Badge>
              </CardHeader>

              <CardTitle
                className={cn(
                  'font-display font-bold tracking-tight text-foreground',
                  isDenseGrid
                    ? 'text-lg sm:text-xl lg:text-2xl'
                    : 'text-xl sm:text-2xl lg:text-3xl xl:text-4xl',
                )}
              >
                {statement.title}
              </CardTitle>

              <CardContent className="p-0">
                <p
                  title={statement.body}
                  className={cn(
                    'line-clamp-4 leading-relaxed text-secondary-foreground',
                    isDenseGrid
                      ? 'text-sm sm:text-base lg:text-lg'
                      : 'text-base sm:text-lg lg:text-xl xl:text-2xl',
                  )}
                >
                  {statement.body}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <footer
        aria-label="Page indicators"
        className="mx-auto flex w-full max-w-7xl items-center justify-center gap-2.5 pt-2"
      >
        {Array.from({ length: totalPages }, (_, pageIdx) => {
          const isCurrent = pageIdx === activePage;
          return (
            <span
              key={pageIdx}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'h-2.5 rounded-full transition-all duration-300 motion-reduce:transition-none',
                isCurrent ? 'w-8 bg-jade-600' : 'w-2.5 bg-border-hover',
              )}
            />
          );
        })}
      </footer>
    </section>
  );
}
