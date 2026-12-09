const { app, BrowserWindow, session, desktopCapturer, shell, ipcMain } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let activeServerPort = 3001;
let pendingDeepLink = null;

// Single instance lock so meetsphere:// links reuse the open desktop window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function extractDeepLinkFromArgv(argv) {
  return argv.find((arg) => typeof arg === 'string' && arg.startsWith('meetsphere://')) || null;
}

app.setAsDefaultProtocolClient('meetsphere');

app.on('second-instance', (_event, argv) => {
  const url = extractDeepLinkFromArgv(argv);
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    if (url) {
      mainWindow.webContents.send('meetsphere-deep-link', url);
    }
  }
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  if (mainWindow) {
    mainWindow.webContents.send('meetsphere-deep-link', url);
  } else {
    pendingDeepLink = url;
  }
});

async function isMeetSphereRunningOnPort(port) {
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/api/health`);
    if (!resp.ok) return false;
    const data = await resp.json();
    return data?.ok === true && data?.service === 'MeetSphere';
  } catch {
    return false;
  }
}

async function startEmbeddedServer() {
  // Reuse already-running MeetSphere server on 3001 so desktop app and browser tabs share rooms
  if (await isMeetSphereRunningOnPort(3001)) {
    activeServerPort = 3001;
    return;
  }

  const serverEntry = path.join(__dirname, '..', 'server', 'index.js');
  const distDir = path.join(__dirname, '..', 'dist');
  const dataDir = path.join(app.getPath('userData'), 'meetsphere-data');

  const mod = await import(pathToFileURL(serverEntry).href);
  try {
    const info = await mod.startServer({
      port: 3001,
      host: '0.0.0.0',
      dataDir,
      distDir,
    });
    activeServerPort = info.port;
  } catch {
    // Fallback to ephemeral port if 3001 is occupied by another non-MeetSphere process
    const info = await mod.startServer({
      port: 0,
      host: '0.0.0.0',
      dataDir,
      distDir,
    });
    activeServerPort = info.port;
  }
}

function configureMediaPermissions() {
  const allowedPermissions = new Set([
    'media',
    'audioCapture',
    'videoCapture',
    'display-capture',
    'notifications',
    'clipboard-read',
    'clipboard-sanitized-write',
  ]);

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPermissions.has(permission);
  });

  // Enable getDisplayMedia() screen sharing inside Electron
  const handler = async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
      if (sources.length > 0) {
        callback({ video: sources[0] });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  };

  try {
    session.defaultSession.setDisplayMediaRequestHandler(handler, { useSystemPicker: true });
  } catch {
    session.defaultSession.setDisplayMediaRequestHandler(handler);
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 620,
    title: 'MeetSphere — Bring Everyone Together',
    backgroundColor: '#F8FAFD',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https://accounts.google.com') ||
      url.includes('/api/auth/google/')
    ) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 660,
          autoHideMenuBar: true,
          title: 'Sign in with Google — MeetSphere',
        },
      };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  const targetUrl = devUrl || `http://127.0.0.1:${activeServerPort}`;
  void mainWindow.loadURL(targetUrl);

  mainWindow.webContents.on('did-finish-load', () => {
    const initialDeepLink = pendingDeepLink || extractDeepLinkFromArgv(process.argv);
    if (initialDeepLink) {
      pendingDeepLink = null;
      mainWindow.webContents.send('meetsphere-deep-link', initialDeepLink);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('meetsphere:get-server-port', () => activeServerPort);

app.whenReady().then(async () => {
  configureMediaPermissions();
  if (!process.env.ELECTRON_START_URL) {
    await startEmbeddedServer();
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
