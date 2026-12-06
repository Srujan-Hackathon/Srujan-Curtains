import { z } from 'zod';

export const CURTAIN_OPEN_MS = 8000;
export const CURTAIN_LINGER_MS = 5000;
export const CURTAIN_FADE_MS = 800;
export const CURTAIN_CLOSE_MS = 5000;

export const ThemeSchema = z.enum(['stark', 'doom']);
export type Theme = z.infer<typeof ThemeSchema>;

export const PhaseSchema = z.enum(['closed', 'open', 'problems', 'closing']);
export type Phase = z.infer<typeof PhaseSchema>;

export const StatementSchema = z.object({
  track: z.string().trim().min(1).max(30),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(600),
});
export type Statement = z.infer<typeof StatementSchema>;

export const CeremonyConfigSchema = z.object({
  title: z.string().trim().min(1).max(80),
  tagline: z.string().trim().min(1).max(120),
  theme: ThemeSchema,
  pageSize: z.number().int().min(1).max(6),
  pageSeconds: z.number().int().min(5).max(60),
  statements: z.array(StatementSchema).min(1).max(30),
});
export type CeremonyConfig = z.infer<typeof CeremonyConfigSchema>;

export const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('inaugurate') }),
  z.object({ type: z.literal('show_problems') }),
  z.object({ type: z.literal('page_next') }),
  z.object({ type: z.literal('page_prev') }),
  z.object({ type: z.literal('close') }),
  z.object({ type: z.literal('reset') }),
]);
export type Action = z.infer<typeof ActionSchema>;

export const ClientStateSchema = z.object({
  phase: PhaseSchema,
  seq: z.number().int().nonnegative(),
  openStartAt: z.number().nullable(),
  closeStartAt: z.number().nullable(),
  page: z.number().int().nonnegative(),
  pageSize: z.number().int().min(1).max(6),
  pageSeconds: z.number().int().min(5).max(60),
  title: z.string(),
  tagline: z.string(),
  theme: ThemeSchema,
  serverNow: z.number(),
  statements: z.array(StatementSchema).optional(),
});
export type ClientState = z.infer<typeof ClientStateSchema>;

export const PresenceSchema = z.object({
  stages: z.number().int().nonnegative(),
});
export type Presence = z.infer<typeof PresenceSchema>;

export const TimeSyncRequestSchema = z.object({
  t0: z.number().finite(),
});
export type TimeSyncRequest = z.infer<typeof TimeSyncRequestSchema>;

export const TimeSyncResponseSchema = z.object({
  t0: z.number().finite(),
  serverNow: z.number().finite(),
});
export type TimeSyncResponse = z.infer<typeof TimeSyncResponseSchema>;

export const ActionErrorCodeSchema = z.enum([
  'bad_payload',
  'too_early',
  'invalid_phase',
  'unauthorized',
]);
export type ActionErrorCode = z.infer<typeof ActionErrorCodeSchema>;

export type ActionAck =
  | { ok: true; state: ClientState }
  | { ok: false; code: ActionErrorCode };

export const AuthHandshakeSchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('stage') }),
  z.object({ role: z.literal('admin'), passcode: z.string().min(1).max(256) }),
]);
export type AuthHandshake = z.infer<typeof AuthHandshakeSchema>;

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function curtainProgress(
  state: Pick<ClientState, 'phase' | 'openStartAt' | 'closeStartAt'>,
  now: number,
): number {
  if (state.phase === 'closed') {
    return 0;
  }
  if (state.phase === 'problems') {
    return 1;
  }
  if (state.phase === 'open') {
    if (state.openStartAt === null) return 1;
    const elapsed = (now - state.openStartAt) / CURTAIN_OPEN_MS;
    return easeInOutCubic(elapsed);
  }
  if (state.phase === 'closing') {
    if (state.closeStartAt === null) return 0;
    const elapsed = (now - state.closeStartAt) / CURTAIN_CLOSE_MS;
    return 1 - easeInOutCubic(elapsed);
  }
  return 0;
}

export function curtainVisibility(
  state: Pick<ClientState, 'phase' | 'openStartAt'>,
  now: number,
): number {
  if (state.phase === 'closed' || state.phase === 'closing') {
    return 1;
  }
  if (state.phase === 'problems') {
    return 0;
  }
  if (state.phase === 'open') {
    if (state.openStartAt === null) return 0;
    const lingerEnd = state.openStartAt + CURTAIN_OPEN_MS + CURTAIN_LINGER_MS;
    if (now <= lingerEnd) return 1;
    const fadeElapsed = (now - lingerEnd) / CURTAIN_FADE_MS;
    if (fadeElapsed >= 1) return 0;
    return 1 - easeInOutCubic(fadeElapsed);
  }
  return 0;
}

export function canShowProblems(
  state: Pick<ClientState, 'phase' | 'openStartAt'>,
  now: number,
): boolean {
  if (state.phase !== 'open' || state.openStartAt === null) {
    return false;
  }
  return now >= state.openStartAt + CURTAIN_OPEN_MS;
}

export function totalStatementPages(statementCount: number, pageSize: number): number {
  if (statementCount <= 0 || pageSize <= 0) return 1;
  return Math.max(1, Math.ceil(statementCount / pageSize));
}
