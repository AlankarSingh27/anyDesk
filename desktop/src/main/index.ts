import { app, BrowserWindow, ipcMain, session } from 'electron';
import { spawn } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { config, passwordKey, type AppConfig } from './config';
import { registerDisplayMediaHandler } from './display';
import { InputBridge } from './input';
import { ensureHelper } from '../../scripts/helper-build.js';
import type { ConfigPatch } from '../shared/api';
import type { InputMessage } from '../../../shared/protocol';

const profile = process.env.REMOTEDESK_PROFILE;
if (profile) {
  app.setPath('userData', path.join(app.getPath('appData'), `remote-desk-${profile}`));
}

const projectRoot = app.getAppPath();
const helperPath = app.isPackaged
  ? path.join(process.resourcesPath, 'input-helper.exe')
  : path.join(projectRoot, 'resources', 'input-helper.exe');
const iconPath = app.isPackaged
  ? path.join(process.resourcesPath, 'icon.ico')
  : path.join(projectRoot, 'resources', 'icon.ico');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.remotedesk.app');
}

let input: InputBridge | null = null;
let mainWindow: BrowserWindow | null = null;

function toView(current: AppConfig) {
  return {
    deviceId: current.deviceId,
    token: current.token,
    name: current.name,
    serverUrl: current.serverUrl,
    hasPassword: current.passwordKey !== null,
  };
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// Squirrel spawns the app just to maintain shortcuts on install/update/uninstall and
// gives ~15s before it gives up, so this has to run before anything else boots.
function handleSquirrelEvent(): boolean {
  if (process.platform !== 'win32' || process.argv.length === 1) {
    return false;
  }

  const flags = new Set(process.argv);
  const updateExe = path.join(path.resolve(path.join(process.execPath, '..'), '..'), 'Update.exe');
  const exeName = path.basename(process.execPath);

  const runUpdate = (args: string[]): void => {
    try {
      spawn(updateExe, args, { detached: true }).unref();
    } catch (error) {
      console.error('[squirrel] Update.exe failed', error);
    }
  };

  if (flags.has('--squirrel-install') || flags.has('--squirrel-updated')) {
    runUpdate(['--createShortcut', exeName]);
    setTimeout(() => void app.quit(), 1000);
    return true;
  }
  if (flags.has('--squirrel-uninstall')) {
    runUpdate(['--removeShortcut', exeName]);
    setTimeout(() => void app.quit(), 1000);
    return true;
  }
  if (flags.has('--squirrel-obsolete')) {
    void app.quit();
    return true;
  }
  return false;
}

const squirrelHandled = handleSquirrelEvent();

async function loadRenderer(window: BrowserWindow): Promise<void> {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (!devUrl) {
    await window.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    return;
  }

  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      await window.loadURL(devUrl);
      return;
    } catch {
      await delay(500);
    }
  }
  console.error('[main] renderer dev server never became reachable');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 720,
    minWidth: 900,
    minHeight: 580,
    frame: false,
    icon: iconPath,
    backgroundColor: '#f4f5f7',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  void loadRenderer(mainWindow);
}

ipcMain.handle('config:get', () => toView(config.get()));

ipcMain.handle('config:save', (_event, patch: ConfigPatch) => {
  const next: Partial<AppConfig> = {};
  if (patch.deviceId !== undefined) {
    next.deviceId = patch.deviceId;
  }
  if (patch.token !== undefined) {
    next.token = patch.token;
  }
  if (typeof patch.name === 'string' && patch.name.trim()) {
    next.name = patch.name.trim().slice(0, 60);
  }
  if (typeof patch.serverUrl === 'string' && patch.serverUrl.trim()) {
    next.serverUrl = patch.serverUrl.trim();
  }
  if (patch.password !== undefined) {
    next.passwordKey = patch.password ? passwordKey(patch.password) : null;
  }
  return toView(config.save(next));
});

ipcMain.handle('auth:proof', (_event, nonce: string, password: string) =>
  createHmac('sha256', Buffer.from(passwordKey(password), 'hex')).update(nonce).digest('hex'),
);

ipcMain.handle('auth:verify', (_event, nonce: string, proof: string) => {
  const key = config.get().passwordKey;
  if (!key) {
    return false;
  }
  const expected = createHmac('sha256', Buffer.from(key, 'hex')).update(nonce).digest('hex');
  const provided = Buffer.from(proof, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  return provided.length === expectedBuffer.length && timingSafeEqual(provided, expectedBuffer);
});

ipcMain.on('input:inject', (_event, message: InputMessage) => {
  input?.inject(message);
});

ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
ipcMain.on('window:close', () => mainWindow?.close());

if (squirrelHandled) {
  // Nothing to boot: the app was spawned for a Squirrel maintenance event.
} else if (profile || app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (!mainWindow) {
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  });

  void app.whenReady().then(() => {
    registerDisplayMediaHandler(session.defaultSession);
    const helperReady = ensureHelper(helperPath, path.join(projectRoot, 'native', 'InputHelper.cs'));
    input = new InputBridge(helperReady ? helperPath : '');
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => input?.dispose());
} else {
  app.quit();
}
