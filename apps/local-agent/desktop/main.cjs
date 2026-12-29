const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('node:path');
const { randomInt } = require('node:crypto');
const fs = require('node:fs/promises');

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
  const settingsPath = path.join(app.getPath('userData'), 'settings.json');
  try {
    const saved = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
    if (saved.comfyUiDir) process.env.COMFYUI_DIR = saved.comfyUiDir;
  } catch {}
  process.env.MAX_AI_PAIR_CODE = pairCode;
  process.env.MAX_AI_LOCAL_PORT = process.env.MAX_AI_LOCAL_PORT || '4317';
  await import('../src/server.mjs');

  ipcMain.handle('max-ai:pair-code', () => pairCode);
  ipcMain.handle('max-ai:select-comfyui-folder', async () => {
    const picked = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], title: 'Selecione a pasta principal do ComfyUI' });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const folder = picked.filePaths[0];
    try { await fs.access(path.join(folder, 'main.py')); }
    catch { throw new Error('A pasta escolhida não contém main.py. Selecione a pasta principal do ComfyUI.'); }
    process.env.COMFYUI_DIR = folder;
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(settingsPath, JSON.stringify({ comfyUiDir: folder }, null, 2), 'utf8');
    return { configured: true, folderName: path.basename(folder) };
  });
  ipcMain.handle('max-ai:status', async () => {
    const response = await fetch('http://127.0.0.1:4317/health', {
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
