const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const { randomInt } = require('node:crypto');

let mainWindow;
const pairCode = String(randomInt(100000, 999999));

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 760,
    minHeight: 600,
    title: 'MAX AI Local',
    backgroundColor: '#080d18',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'https://ollama.com/download/windows' || url === 'https://docs.comfy.org/installation') {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(async () => {
  process.env.MAX_AI_PAIR_CODE = pairCode;
  process.env.MAX_AI_LOCAL_PORT = process.env.MAX_AI_LOCAL_PORT || '4317';
  await import('../src/server.mjs');

  ipcMain.handle('max-ai:pair-code', () => pairCode);
  ipcMain.handle('max-ai:status', async () => {
    const response = await fetch('http://127.0.0.1:4317/health', {
      headers: { host: '127.0.0.1:4317' },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Não foi possível consultar o agente local.');
    return response.json();
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
