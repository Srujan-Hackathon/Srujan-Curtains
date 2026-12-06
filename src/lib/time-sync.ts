import type { Socket } from 'socket.io-client';
import { TimeSyncResponseSchema } from '@shared/protocol';

const PROBE_COUNT = 5;
const PROBE_TIMEOUT_MS = 2000;

export async function syncServerOffset(socket: Socket): Promise<number> {
  let bestRtt = Number.POSITIVE_INFINITY;
  let bestOffset = 0;
  let hasSample = false;

  for (let i = 0; i < PROBE_COUNT; i += 1) {
    if (!socket.connected) {
      break;
    }

    const t0 = Date.now();
    try {
      const raw: unknown = await socket
        .timeout(PROBE_TIMEOUT_MS)
        .emitWithAck('time:sync', { t0 });
      const t1 = Date.now();
      const parsed = TimeSyncResponseSchema.safeParse(raw);
      if (!parsed.success) {
        continue;
      }

      const rtt = t1 - t0;
      if (rtt >= 0 && rtt < bestRtt) {
        bestRtt = rtt;
        bestOffset = parsed.data.serverNow + rtt / 2 - t1;
        hasSample = true;
      }
    } catch {
      // Skip timed-out or failed probe and try remaining samples.
    }
  }

  return hasSample ? bestOffset : 0;
}

export function getServerNow(offsetMs: number): number {
  return Date.now() + offsetMs;
}
