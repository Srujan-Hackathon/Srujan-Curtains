import type http from 'node:http';
import type { Phase } from '../shared/protocol.ts';

export interface HealthSnapshot {
  ok: true;
  status: 'healthy';
  service: 'srujan-curtains';
  phase: Phase;
  stages: number;
  uptimeSec: number;
  timestamp: string;
}

export interface HealthContext {
  getPhase: () => Phase;
  getStageCount: () => number;
}

export function buildHealthSnapshot(ctx: HealthContext): HealthSnapshot {
  return {
    ok: true,
    status: 'healthy',
    service: 'srujan-curtains',
    phase: ctx.getPhase(),
    stages: ctx.getStageCount(),
    uptimeSec: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

export function handleHealthRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  ctx: HealthContext,
): boolean {
  const rawUrl = req.url ?? '/';
  let pathname: string;
  try {
    pathname = new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    return false;
  }

  if (pathname !== '/health' && pathname !== '/healthz') {
    return false;
  }

  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return true;
  }

  const payload = JSON.stringify(buildHealthSnapshot(ctx));
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  });

  if (method === 'HEAD') {
    res.end();
    return true;
  }

  res.end(payload);
  return true;
}
