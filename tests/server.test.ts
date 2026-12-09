import path from 'node:path';
import { io as ioClient } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CeremonyConfig, ClientState } from '../shared/protocol.ts';
import { createCeremonyServer } from '../server/index.ts';

const TEST_CONFIG: CeremonyConfig = {
  title: 'Srujan Test',
  tagline: 'Test Tagline',
  theme: 'stark',
  pageSize: 2,
  pageSeconds: 10,
  statements: [
    { track: 'T1 · AI', title: 'AI-01', body: 'Body 1' },
    { track: 'T2 · IoT', title: 'IoT-01', body: 'Body 2' },
  ],
};

describe('server HTTP and Socket.IO integration', () => {
  let port = 0;
  let server: ReturnType<typeof createCeremonyServer>;

  beforeAll(async () => {
    server = createCeremonyServer({
      port: 0,
      organizerPasscode: 'srujan-integration-pass',
      config: TEST_CONFIG,
      distDir: path.resolve(process.cwd(), 'dist'),
      silent: true,
    });
    port = await server.listen();
  });

  afterAll(async () => {
    await server.close();
  });

  it('serves / and /admin SPA routes and /health + /healthz while blocking ceremony.config.json and .env', async () => {
    const rRoot = await fetch(`http://127.0.0.1:${port}/`);
    const rAdmin = await fetch(`http://127.0.0.1:${port}/admin`);
    const rHealth = await fetch(`http://127.0.0.1:${port}/health`);
    const rHealthz = await fetch(`http://127.0.0.1:${port}/healthz?probe=1`);
    const rHealthHead = await fetch(`http://127.0.0.1:${port}/health`, { method: 'HEAD' });
    const rCfg = await fetch(`http://127.0.0.1:${port}/ceremony.config.json`);
    const rEnv = await fetch(`http://127.0.0.1:${port}/.env`);

    expect(rRoot.status).toBe(200);
    expect(rAdmin.status).toBe(200);
    expect(rHealth.status).toBe(200);
    expect(rHealthz.status).toBe(200);
    expect(rHealthHead.status).toBe(200);
    const body = (await rHealth.json()) as {
      ok: boolean;
      status: string;
      service: string;
      phase: string;
      stages: number;
    };
    expect(body.ok).toBe(true);
    expect(body.status).toBe('healthy');
    expect(body.service).toBe('srujan-curtains');
    expect(body.phase).toBe('closed');
    expect(body.stages).toBe(0);
    expect(rCfg.status).toBe(404);
    expect(rEnv.status).toBe(404);
  });

  it('enforces admin passcode, ignores stage actions, and broadcasts state', async () => {
    const bad = ioClient(`http://127.0.0.1:${port}`, {
      auth: { role: 'admin', passcode: 'wrong-pass' },
      reconnection: false,
    });
    const badErr = await new Promise<string>((resolve) => {
      bad.on('connect_error', (err) => resolve(err.message));
    });
    bad.close();
    expect(badErr).toBe('bad_passcode');

    const stage = ioClient(`http://127.0.0.1:${port}`, {
      auth: { role: 'stage' },
      reconnection: false,
    });
    const initialStageState = await new Promise<ClientState>((resolve) => {
      stage.once('state', resolve);
    });
    expect(initialStageState.phase).toBe('closed');
    expect(initialStageState.statements).toBeUndefined();

    // Non-admin socket sending action must not change state
    stage.emit('action', { type: 'inaugurate' });

    const admin = ioClient(`http://127.0.0.1:${port}`, {
      auth: { role: 'admin', passcode: 'srujan-integration-pass' },
      reconnection: false,
    });
    const presence = await new Promise<{ stages: number }>((resolve) => {
      admin.once('presence', resolve);
    });
    expect(presence.stages).toBe(1);

    const timeRes = await admin.emitWithAck('time:sync', { t0: 100 });
    expect(timeRes.t0).toBe(100);
    expect(typeof timeRes.serverNow).toBe('number');

    const stageNextPromise = new Promise<ClientState>((resolve) => {
      stage.once('state', resolve);
    });

    const inaugurateAck = await admin.emitWithAck('action', { type: 'inaugurate' });
    expect(inaugurateAck.ok).toBe(true);
    const updatedStage = await stageNextPromise;
    expect(updatedStage.phase).toBe('open');
    expect(updatedStage.statements).toBeUndefined();

    const earlyAck = await admin.emitWithAck('action', { type: 'show_problems' });
    expect(earlyAck).toEqual({ ok: false, code: 'too_early' });

    stage.close();
    admin.close();
  });
});
