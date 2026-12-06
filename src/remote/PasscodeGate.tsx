import { useState, type FormEvent } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LABELS } from '@/lib/labels';
import type { AuthError } from '@/lib/socket';

export interface PasscodeGateProps {
  authError: AuthError;
  onSubmit: (passcode: string) => void;
}

function getAuthErrorMessage(authError: AuthError): string | null {
  if (authError === 'bad_passcode') return LABELS.remote.gate.badPasscode;
  if (authError === 'rate_limited') return LABELS.remote.gate.rateLimited;
  if (authError === 'bad_handshake') return LABELS.remote.gate.badHandshake;
  return null;
}

export function PasscodeGate({ authError, onSubmit }: PasscodeGateProps) {
  const [value, setValue] = useState('');
  const errorMessage = getAuthErrorMessage(authError);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <main className="min-h-dvh bg-remote-bg text-remote-fg flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-sm bg-remote-surface border-remote-border text-remote-fg shadow-none">
        <CardHeader className="gap-2">
          <div className="flex items-center gap-2 text-remote-muted">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs uppercase tracking-wider">
              {LABELS.stage.eyebrow}
            </span>
          </div>
          <CardTitle className="font-display text-2xl font-semibold tracking-tight text-remote-fg">
            {LABELS.remote.gate.title}
          </CardTitle>
          <CardDescription className="text-sm text-remote-muted">
            {LABELS.remote.gate.description}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-200"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-danger-500"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <label
                htmlFor="organizer-passcode"
                className="text-sm font-medium text-remote-fg"
              >
                {LABELS.remote.gate.passcodeLabel}
              </label>
              <Input
                id="organizer-passcode"
                type="password"
                autoComplete="current-password"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={LABELS.remote.gate.passcodePlaceholder}
                aria-invalid={errorMessage !== null}
                className="min-h-12 h-12 bg-remote-bg border-remote-border text-remote-fg placeholder:text-remote-muted focus-visible:border-remote-ring focus-visible:ring-remote-ring/40"
              />
            </div>

            <Button
              type="submit"
              disabled={value.trim().length === 0}
              className="min-h-12 h-12 w-full rounded-xl bg-remote-btn-curtains text-base font-semibold text-remote-btn-curtains-fg hover:bg-remote-btn-curtains-hover focus-visible:ring-2 focus-visible:ring-remote-ring focus-visible:ring-offset-2 focus-visible:ring-offset-remote-surface"
            >
              {LABELS.remote.gate.submit}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
