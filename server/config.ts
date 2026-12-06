import fs from 'node:fs';
import path from 'node:path';
import { CeremonyConfigSchema, type CeremonyConfig } from '../shared/protocol.ts';

export interface ServerEnv {
  port: number;
  organizerPasscode: string;
}

export function loadDotEnv(envPath = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx !== -1) {
        value = value.slice(0, commentIdx).trim();
      }
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function loadServerEnv(): ServerEnv {
  const portRaw = process.env.PORT ?? '3000';
  const port = Number.parseInt(portRaw, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${portRaw}". Expected integer 1-65535.`);
  }

  const passcode = (process.env.ORGANIZER_PASSCODE ?? '').trim();
  if (passcode.length < 10) {
    throw new Error(
      'ORGANIZER_PASSCODE must be set in environment or .env and be at least 10 characters.',
    );
  }

  return { port, organizerPasscode: passcode };
}

export function loadCeremonyConfig(
  configPath = path.resolve(process.cwd(), 'ceremony.config.json'),
): CeremonyConfig {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Missing ceremony config at ${configPath}`);
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ceremony.config.json: ${(err as Error).message}`, {
      cause: err,
    });
  }
  const result = CeremonyConfigSchema.safeParse(parsedJson);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid ceremony.config.json: ${details}`);
  }
  return result.data;
}
