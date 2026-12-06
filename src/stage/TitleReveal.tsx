import { BrainCircuit, Cpu, Leaf } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Phase } from '@shared/protocol';

export interface TitleRevealProps {
  title: string;
  tagline: string;
  phase: Phase;
  progress: number;
}

interface TrackOverview {
  code: string;
  name: string;
  summary: string;
  cardClass: string;
  badgeClass: string;
  Icon: typeof BrainCircuit;
}

const TRACKS: readonly TrackOverview[] = [
  {
    code: 'T1',
    name: 'Artificial Intelligence',
    summary: 'Applied machine learning, campus copilots, and intelligent workflow automation.',
    cardClass: 'bg-track-ai-bg border-track-ai-border text-track-ai-text',
    badgeClass: 'border-track-ai-border bg-background text-track-ai-text',
    Icon: BrainCircuit,
  },
  {
    code: 'T2',
    name: 'Internet of Things',
    summary: 'Connected edge telemetry, environmental sensing, and smart infrastructure.',
    cardClass: 'bg-track-iot-bg border-track-iot-border text-track-iot-text',
    badgeClass: 'border-track-iot-border bg-background text-track-iot-text',
    Icon: Cpu,
  },
  {
    code: 'T3',
    name: 'Sustainability',
    summary: 'Resource conservation, circular campus systems, and measurable climate impact.',
    cardClass: 'bg-track-sus-bg border-track-sus-border text-track-sus-text',
    badgeClass: 'border-track-sus-border bg-background text-track-sus-text',
    Icon: Leaf,
  },
];

export function TitleReveal({ title, tagline, phase, progress }: TitleRevealProps) {
  const isRevealed = progress >= 0.45 || phase === 'open' || phase === 'problems';

  return (
    <main className="hero-grid relative z-0 flex min-h-dvh w-full flex-col justify-center overflow-x-hidden px-5 py-6 sm:px-10 sm:py-8 md:px-14 lg:px-20 lg:py-10">
      <div
        className={cn(
          'mx-auto flex w-full max-w-7xl flex-col items-center gap-6 text-center transition-all duration-700 motion-reduce:translate-y-0 motion-reduce:transition-none sm:gap-8 lg:gap-10',
          isRevealed ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-80',
        )}
      >
        <div className="flex flex-col items-center gap-3 sm:gap-4">
          <Badge
            variant="outline"
            className="border-jade-200 bg-jade-50 px-4 py-1.5 font-mono text-xs font-semibold tracking-widest text-jade-800 uppercase sm:text-sm lg:text-base"
          >
            {phase === 'open' || phase === 'problems' ? 'Inaugurated' : 'Inauguration Stage'}
          </Badge>

          <p
            lang="hi"
            className="font-devanagari text-3xl leading-none text-jade-600 sm:text-4xl md:text-5xl lg:text-6xl"
          >
            सृजन
          </p>

          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl">
            {title}
          </h1>

          <p className="max-w-4xl text-base leading-relaxed font-normal text-muted-foreground sm:text-xl md:text-2xl lg:text-3xl">
            {tagline}
          </p>
        </div>

        <section
          aria-label="Innovation Tracks"
          className="grid w-full max-w-6xl grid-cols-1 gap-4 text-left sm:gap-6 md:grid-cols-3 lg:gap-8"
        >
          {TRACKS.map(({ code, name, summary, cardClass, badgeClass, Icon }) => (
            <Card
              key={code}
              className={cn(
                'gap-3 rounded-2xl border p-5 shadow-none sm:p-6 lg:gap-4 lg:p-8',
                cardClass,
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between gap-3 p-0">
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-3 py-1 font-mono text-xs font-semibold tracking-wider sm:text-sm',
                    badgeClass,
                  )}
                >
                  {code}
                </span>
                <Icon className="size-5 shrink-0 sm:size-6 lg:size-7" aria-hidden="true" />
              </CardHeader>

              <CardTitle className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
                {name}
              </CardTitle>

              <CardContent className="p-0">
                <p className="text-sm leading-relaxed sm:text-base lg:text-lg">{summary}</p>
              </CardContent>
            </Card>
          ))}
        </section>
      </div>
    </main>
  );
}
