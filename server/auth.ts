import crypto from 'node:crypto';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60_000;
const LOCK_MS = 60_000;

interface AttemptRecord {
  failures: number[];
  lockedUntil: number;
}

export function normalizeIp(rawIp: string | undefined): string {
  if (!rawIp) return 'unknown';
  return rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
}

export function constantTimePasscodeEqual(expected: string, candidate: string): boolean {
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'bad_passcode' | 'rate_limited' };

export class AuthGuard {
  private readonly expectedPasscode: string;
  private readonly records = new Map<string, AttemptRecord>();

  constructor(expectedPasscode: string) {
    this.expectedPasscode = expectedPasscode;
  }

  verify(ip: string, candidatePasscode: string, now: number): VerifyResult {
    const key = normalizeIp(ip);
    const existing = this.records.get(key);

    if (existing && existing.lockedUntil > now) {
      return { ok: false, reason: 'rate_limited' };
    }

    if (constantTimePasscodeEqual(this.expectedPasscode, candidatePasscode)) {
      this.records.delete(key);
      return { ok: true };
    }

    const recentFailures = (existing?.failures ?? []).filter((ts) => now - ts < WINDOW_MS);
    recentFailures.push(now);

    if (recentFailures.length >= MAX_ATTEMPTS) {
      this.records.set(key, {
        failures: recentFailures,
        lockedUntil: now + LOCK_MS,
      });
      return { ok: false, reason: 'rate_limited' };
    }

    this.records.set(key, {
      failures: recentFailures,
      lockedUntil: 0,
    });
    return { ok: false, reason: 'bad_passcode' };
  }
}
