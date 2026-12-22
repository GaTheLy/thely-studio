import { app, BrowserWindow, ipcMain, Menu, protocol, safeStorage, shell, type MenuItemConstructorOptions } from 'electron';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { createAntigravityProvider } from './agent/antigravityProvider';
import { cancelAllCliLogins } from './agent/cliAuth';
import { createClaudeProvider } from './agent/claudeProvider';
import { createCodexProvider } from './agent/codexProvider';
import { createDirectApiProvider } from './agent/directApiProvider';
import { createApiKeyStore, createElectronSafeStorageCipher } from './agent/keyStore';
import { createProviderRegistry } from './agent/registry';
import { createFileManager } from './files';
import { startLocalHttpApi, type LocalHttpApi } from './httpApi';
import { registerIpc } from './ipc';
import { createMediaProtocolHandler } from './media/protocol';
import { createPhoneCompanion } from './phoneServer';
import { startMorningResearchScheduler } from './research/runner';
import { createCdeService } from './service';

protocol.registerSchemesAsPrivileged([
  { scheme: 'cde-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
]);

const currentDir = dirname(fileURLToPath(import.meta.url));
const PRELOAD = join(currentDir, '../preload/index.cjs');
const RENDERER_HTML = join(currentDir, '../renderer/index.html');

let mainWindow: BrowserWindow | null = null;
let phoneWindow: BrowserWindow | null = null;

function rendererUrl(hashPath: string): { url?: string; file?: { path: string; hash: string } } {
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    const base = devUrl.replace(/\/$/, '');
    return { url: `${base}/#${hashPath}` };
  }
  return { file: { path: RENDERER_HTML, hash: hashPath } };
}

function loadRoute(win: BrowserWindow, hashPath: string) {
  const target = rendererUrl(hashPath);
  if (target.url) {
    void win.loadURL(target.url);
  } else if (target.file) {
    void win.loadFile(target.file.path, { hash: target.file.hash });
  }
}

function attachExternalLinkHandler(win: BrowserWindow) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL'];
    const allowed = devUrl ? url.startsWith(devUrl) : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        void shell.openExternal(url);
      }
    }
  });
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'TheLy',
    backgroundColor: '#09090b',
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  attachExternalLinkHandler(win);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  loadRoute(win, '/board');
  return win;
}

function openPhoneWindow() {
  if (phoneWindow && !phoneWindow.isDestroyed()) {
    phoneWindow.focus();
    return;
  }
  const win = new BrowserWindow({
    width: 390,
    height: 844,
    minWidth: 360,
    minHeight: 640,
    title: 'TheLy — Phone',
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  attachExternalLinkHandler(win);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (phoneWindow === win) phoneWindow = null;
  });

  loadRoute(win, '/m');
  phoneWindow = win;
}

function installMenu() {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        {
          label: 'Open Phone Window',
          accelerator: 'CmdOrCtrl+Shift+M',
          click: () => openPhoneWindow(),
        },
        ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const }] : [{ role: 'close' as const }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.setName('TheLy');

void app.whenReady().then(async () => {
  const userData = app.getPath('userData');
  const dbPath = join(userData, 'cde.sqlite');
  const service = createCdeService({ dbPath, initial: 'empty' });
  protocol.handle('cde-media', createMediaProtocolHandler(service.store));
  const files = createFileManager(service.store, { bookmarksPath: join(userData, 'folders.json') });
  const workspaceDir = join(userData, 'agent-workspace');
  service.setFileHandlers({
    chooseFolder: files.chooseFolder,
    chooseMediaFile: files.chooseMediaFile,
    chooseReferenceFile: files.chooseReferenceFile,
    saveExport: files.saveExport,
    exportCapCutFolder: files.exportCapCutFolder,
    printHtml: files.printHtml,
    prepareScreenshot: (droppedPath) => files.stageScreenshot(workspaceDir, droppedPath),
  });
  const researchScheduler = startMorningResearchScheduler(service.store);
  const phoneCompanion = createPhoneCompanion(service, {
    statePath: join(userData, 'phone.json'),
    rendererDir: join(currentDir, '../renderer'),
  });
  service.setPhoneCompanion(phoneCompanion);
  const disposeIpc = registerIpc(ipcMain, service, () => BrowserWindow.getAllWindows());

  let httpApi: LocalHttpApi | null = null;
  const apiInfoPath = join(userData, 'api.json');
  try {
    httpApi = await startLocalHttpApi(service.store, { apiInfoPath, socialService: service.socialService });
    const port = httpApi.port;
    service.setLocalApiStatusProvider(() => ({ running: true, port, toolCount: AGENT_TOOLS.length }));
  } catch (err) {
    console.error('Failed to start local HTTP API:', err);
  }

  const keyStore = createApiKeyStore({
    filePath: join(userData, 'keys.json'),
    cipher: createElectronSafeStorageCipher(safeStorage),
  });
  service.setKeyStore(keyStore);

  // Register Claude Code, OpenAI Codex, and Google Antigravity (CLI plan mode + Direct HTTPS API key mode).
  if (process.env['CDE_AGENT'] !== 'mock') {
    const mcpScriptPath = join(currentDir, 'mcp.mjs').replace('app.asar', 'app.asar.unpacked');
    const sharedOpts = { store: service.store, workspaceDir, apiInfoPath, mcpScriptPath };
    service.setProviderRegistry(
      createProviderRegistry(
        {
          claude: createClaudeProvider(sharedOpts),
          codex: createCodexProvider(sharedOpts),
          antigravity: createAntigravityProvider(sharedOpts),
        },
        'claude',
        {
          claude: createDirectApiProvider({ provider: 'claude', store: service.store, keyStore, socialService: service.socialService, workspaceDir }),
          codex: createDirectApiProvider({ provider: 'codex', store: service.store, keyStore, socialService: service.socialService, workspaceDir }),
          antigravity: createDirectApiProvider({ provider: 'antigravity', store: service.store, keyStore, socialService: service.socialService, workspaceDir }),
        },
      ),
    );
  }

  // A running turn would outlive the app, so quitting waits a moment for it to stop and save its reply.
  let stopping = false;
  app.on('before-quit', (e) => {
    if (stopping || !service.turnsRunning()) return;
    stopping = true;
    e.preventDefault();
    void service.stopAllTurns().finally(() => app.quit());
  });

  app.on('will-quit', () => {
    cancelAllCliLogins();
    disposeIpc();
    researchScheduler.close();
    void phoneCompanion.close();
    files.close();
    void httpApi?.close();
    service.close();
  });

  installMenu();
  mainWindow = createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
