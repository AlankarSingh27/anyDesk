import { app } from 'electron';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface AppConfig {
  deviceId: string | null;
  token: string | null;
  name: string;
  serverUrl: string;
  passwordKey: string | null;
}

const DEFAULT_SERVER_URL = 'wss://remotedesk-server-26sz.onrender.com/ws';

// Earlier builds defaulted to a machine-local address and stored it in config.json.
// That is unreachable now that the server is hosted, and the field is no longer editable.
function isStaleServerUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  } catch {
    return true;
  }
}

class ConfigStore {
  private cache: AppConfig | null = null;

  get(): AppConfig {
    if (this.cache) {
      return this.cache;
    }

    const config: AppConfig = {
      deviceId: null,
      token: null,
      name: os.hostname(),
      serverUrl: DEFAULT_SERVER_URL,
      passwordKey: null,
    };

    const file = path.join(app.getPath('userData'), 'config.json');
    if (existsSync(file)) {
      try {
        Object.assign(config, JSON.parse(readFileSync(file, 'utf8')) as Partial<AppConfig>);
      } catch (error) {
        console.warn('[config] unreadable config file, starting fresh', error);
      }
    }

    if (isStaleServerUrl(config.serverUrl)) {
      config.serverUrl = DEFAULT_SERVER_URL;
    }

    this.cache = config;
    return config;
  }

  save(patch: Partial<AppConfig>): AppConfig {
    const next = { ...this.get(), ...patch };
    const dir = app.getPath('userData');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'config.json'), JSON.stringify(next, null, 2), 'utf8');
    this.cache = next;
    return next;
  }
}

export const config = new ConfigStore();

export function passwordKey(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}
