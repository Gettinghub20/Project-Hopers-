const { app, BrowserWindow, globalShortcut } = require('electron');
const path = require('path');

app.commandLine.appendSwitch('ignore-gpu-blocklist');
if (process.platform === 'linux' && process.env.APPIMAGE) {
  app.commandLine.appendSwitch('no-sandbox');
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    title: 'PROJECT HOPPERS — Bleak Ascent',
    backgroundColor: '#07080a',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenuBarVisibility(false);

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  win.loadFile(indexPath);

  win.on('focus', () => {
    globalShortcut.register('F11', () => {
      win.setFullScreen(!win.isFullScreen());
    });
  });

  win.on('blur', () => {
    globalShortcut.unregisterAll();
  });
}

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
