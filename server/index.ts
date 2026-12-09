import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import {
  ActionSchema,
  AuthHandshakeSchema,
  CURTAIN_CLOSE_MS,
  TimeSyncRequestSchema,
  type ActionAck,
  type TimeSyncResponse,
} from '../shared/protocol.ts';
import { AuthGuard, normalizeIp } from './auth.ts';
import { loadCeremonyConfig, loadDotEnv, loadServerEnv } from './config.ts';
import { handleHealthRequest } from './health.ts';
import {
  applyAction,
  createInitialState,
  reconcileClock,
  serializeStateForClient,
} from './state.ts';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

const SPA_ROUTES = new Set(['/', '/admin']);

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

function getClientIp(socket: Socket): string {
  if (process.env.TRUST_PROXY === '1') {
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return normalizeIp(forwarded.split(',')[0]?.trim());
    }
  }
  return normalizeIp(socket.handshake.address);
}

function serveStaticFile(
  distDir: string,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): void {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const reqUrl = new URL(req.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (
    pathname.includes('ceremony.config.json') ||
    pathname.startsWith('/.env') ||
    pathname.startsWith('/server') ||
    pathname.startsWith('/shared')
  ) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const normalizedPath = pathname.endsWith('/') && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;

  let targetFile: string;
  if (SPA_ROUTES.has(normalizedPath)) {
    targetFile = path.join(distDir, 'index.html');
  } else {
    const candidate = path.resolve(distDir, normalizedPath.replace(/^\/+/, ''));
    if (!candidate.startsWith(distDir + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    targetFile = candidate;
  }

  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl =
    ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=31536000, immutable';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });

  if (method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(targetFile).pipe(res);
}

export interface CeremonyServerOptions {
  port?: number;
  organizerPasscode?: string;
  config?: ReturnType<typeof loadCeremonyConfig>;
  distDir?: string;
  silent?: boolean;
}

export function createCeremonyServer(options: CeremonyServerOptions = {}) {
  const env =
    options.port !== undefined && options.organizerPasscode !== undefined
      ? { port: options.port, organizerPasscode: options.organizerPasscode }
      : loadServerEnv();
  const config = options.config ?? loadCeremonyConfig();
  const distDir = options.distDir ?? path.resolve(process.cwd(), 'dist');

  const authGuard = new AuthGuard(env.organizerPasscode);
  let state = createInitialState(config);
  const stageSockets = new Set<string>();
  let closeTimer: NodeJS.Timeout | null = null;

  const httpServer = http.createServer((req, res) => {
    if (req.url?.startsWith('/socket.io')) return;
    if (
      handleHealthRequest(req, res, {
        getPhase: () => {
          state = reconcileClock(state, Date.now());
          return state.phase;
        },
        getStageCount: () => stageSockets.size,
      })
    ) {
      return;
    }
    serveStaticFile(distDir, req, res);
  });

  const io = new SocketIOServer(httpServer, {
    cors: { origin: true, credentials: false },
  });

  function log(msg: string): void {
    if (!options.silent) console.log(msg);
  }

  function broadcastState(now: number): void {
    state = reconcileClock(state, now);
    io.emit('state', serializeStateForClient(state, now));
  }

  function broadcastPresence(): void {
    io.to('admin').emit('presence', { stages: stageSockets.size });
  }

  function clearCloseTimer(): void {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function scheduleCloseTimer(): void {
    clearCloseTimer();
    if (state.phase === 'closing' && state.closeStartAt !== null) {
      const remaining = Math.max(0, state.closeStartAt + CURTAIN_CLOSE_MS - Date.now());
      closeTimer = setTimeout(() => {
        closeTimer = null;
        const now = Date.now();
        const next = reconcileClock(state, now);
        if (next !== state) {
          state = next;
          log(`[state] auto-closed seq=${state.seq}`);
          broadcastState(now);
        }
      }, remaining + 20);
    }
  }

  io.use((socket, next) => {
    const parsed = AuthHandshakeSchema.safeParse(socket.handshake.auth);
    if (!parsed.success) {
      return next(new Error('bad_handshake'));
    }

    const ip = getClientIp(socket);
    if (parsed.data.role === 'stage') {
      socket.data.role = 'stage';
      socket.data.ip = ip;
      return next();
    }

    const verdict = authGuard.verify(ip, parsed.data.passcode, Date.now());
    if (!verdict.ok) {
      log(`[auth] admin rejected ip=${ip} reason=${verdict.reason}`);
      return next(new Error(verdict.reason));
    }

    socket.data.role = 'admin';
    socket.data.ip = ip;
    return next();
  });

  io.on('connection', (socket) => {
    const role = socket.data.role as 'stage' | 'admin';
    const ip = socket.data.ip as string;
    const now = Date.now();
    state = reconcileClock(state, now);

    log(`[socket] connected role=${role} ip=${ip} id=${socket.id}`);

    socket.emit('state', serializeStateForClient(state, now));

    if (role === 'stage') {
      stageSockets.add(socket.id);
      broadcastPresence();
    } else {
      void socket.join('admin');
      socket.emit('presence', { stages: stageSockets.size });
    }

    socket.on('time:sync', (payload: unknown, ack?: (res: TimeSyncResponse) => void) => {
      const parsed = TimeSyncRequestSchema.safeParse(payload);
      if (!parsed.success || typeof ack !== 'function') return;
      ack({ t0: parsed.data.t0, serverNow: Date.now() });
    });

    socket.on('action', (payload: unknown, ack?: (res: ActionAck) => void) => {
      if (role !== 'admin') {
        log(`[action] ignored non-admin socket=${socket.id} ip=${ip}`);
        return;
      }

      const parsed = ActionSchema.safeParse(payload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'bad_payload' });
        return;
      }

      const actionNow = Date.now();
      const result = applyAction(state, parsed.data, actionNow);
      if (!result.ok) {
        state = result.state;
        log(`[action] rejected type=${parsed.data.type} code=${result.code} ip=${ip}`);
        if (typeof ack === 'function') ack({ ok: false, code: result.code });
        return;
      }

      state = result.state;
      if (result.changed) {
        log(
          `[action] applied type=${parsed.data.type} phase=${state.phase} seq=${state.seq} ip=${ip}`,
        );
        if (state.phase === 'closing') {
          scheduleCloseTimer();
        } else {
          clearCloseTimer();
        }
        broadcastState(actionNow);
      }

      if (typeof ack === 'function') {
        ack({ ok: true, state: serializeStateForClient(state, actionNow) });
      }
    });

    socket.on('disconnect', () => {
      log(`[socket] disconnected role=${role} ip=${ip} id=${socket.id}`);
      if (role === 'stage') {
        stageSockets.delete(socket.id);
        broadcastPresence();
      }
    });
  });

  const listen = () =>
    new Promise<number>((resolve) => {
      httpServer.listen(env.port, '0.0.0.0', () => {
        const addr = httpServer.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : env.port;
        log(`Srujan server listening on port ${boundPort}`);
        log(`  Stage : http://localhost:${boundPort}/`);
        log(`  Remote: http://localhost:${boundPort}/admin`);
        for (const ip of getLanAddresses()) {
          log(`  LAN Stage : http://${ip}:${boundPort}/`);
          log(`  LAN Remote: http://${ip}:${boundPort}/admin`);
        }
        resolve(boundPort);
      });
    });

  const close = () =>
    new Promise<void>((resolve) => {
      clearCloseTimer();
      io.close(() => {
        httpServer.close(() => resolve());
      });
      httpServer.closeAllConnections?.();
    });

  return { httpServer, io, listen, close };
}

const isEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isEntry) {
  loadDotEnv();
  const server = createCeremonyServer();
  void server.listen();

  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, shutting down`);
    void server.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
