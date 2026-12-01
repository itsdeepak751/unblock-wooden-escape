/**
 * Electron entry point for UNBLOCK: Wooden Escape.
 *
 * The renderer is the exact same static bundle that ships to the browser and
 * to Android. Keep this process deliberately small: no Node integration in the
 * window, no remote content, and every external URL is handed to the OS
 * browser instead of being loaded inside the app.
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const APP_ID = 'com.unblockstudio.woodenescape';
const isDev = !app.isPackaged;

/** @type {BrowserWindow | null} */
let mainWindow = null;

app.setAppUserModelId(APP_ID);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

function createWindow() {
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    dialog.showErrorBox(
      'Build files missing',
      `Could not find:\n${distIndex}\n\nRun "npm run build" before starting the desktop app.`,
    );
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 840,
    minWidth: 420,
    minHeight: 620,
    show: false,
    backgroundColor: '#120b06',
    title: 'UNBLOCK: Wooden Escape',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: isDev,
    },
  });

  // The game is entirely local; never let a stray link navigate the shell.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Production gets no application menu; keeping the window chrome clean is
  // part of the premium look. Dev keeps reload + devtools shortcuts.
  if (isDev) {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: 'View',
          submenu: [
            { role: 'reload' },
            { role: 'forceReload' },
            { role: 'toggleDevTools' },
            { type: 'separator' },
            { role: 'resetZoom' },
            { role: 'zoomIn' },
            { role: 'zoomOut' },
            { type: 'separator' },
            { role: 'togglefullscreen' },
          ],
        },
      ]),
    );
  } else {
    Menu.setApplicationMenu(null);
  }

  mainWindow.loadFile(distIndex);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
