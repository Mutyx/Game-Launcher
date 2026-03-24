const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

let mainWindow;
let tray;
let isQuitting = false;

const DATA_PATH = path.join(app.getPath('userData'), 'games.json');
const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');

function getSettings() {
  if (!fs.existsSync(SETTINGS_PATH)) {
    const defaultSettings = { steamGridKey: '8d2f861c7b414599304a5f710828547a' };
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(defaultSettings, null, 2));
    return defaultSettings;
  }
  return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'icon.png'));
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show MutyX', click: () => mainWindow.show() },
    { type: 'separator' },
    { label: 'Quit MutyX', click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setToolTip('MutyX Game Launcher');
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => mainWindow.show());
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#0f0f12',
    icon: path.join(__dirname, 'icon.png'),
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });

  mainWindow.once('ready-to-show', () => {
    // Only show if it wasn't started as a login item (optional, but better UX)
    const settings = app.getLoginItemSettings();
    if (!settings.wasOpenedAtLogin) {
      mainWindow.show();
    }
  });
}

// Window Controls IPC
ipcMain.on('window-control', (event, action) => {
  if (!mainWindow) return;
  if (action === 'minimize') mainWindow.minimize();
  else if (action === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
  else if (action === 'close') mainWindow.hide(); // Close button hides to tray
});

app.whenReady().then(async () => {
  createTray();
  createWindow();

  // Set Auto-start on boot
  app.setLoginItemSettings({
    openAtLogin: true,
    path: app.getPath('exe')
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else mainWindow.show();
});


// --- IPC Handlers ---

// --- IPC Handlers ---


ipcMain.handle('open-external', async (event, url) => { shell.openExternal(url); return { success: true }; });

// Other boilerplate ...
ipcMain.handle('search-steamgriddb', async (event, term) => {
  const settings = getSettings();
  console.log(`[SteamGridDB] Searching for: ${term}`);
  try {
    const res = await fetch(`https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(term)}`, {
      headers: { 'Authorization': `Bearer ${settings.steamGridKey}` }
    });
    const data = await res.json();
    console.log(`[SteamGridDB] Search result success: ${data.success}`);
    return data;
  } catch (err) { 
    console.error(`[SteamGridDB] Search Error: ${err.message}`);
    return { success: false, error: err.message }; 
  }
});

ipcMain.handle('get-steamgriddb-grids', async (event, gameId) => {
  const settings = getSettings();
  console.log(`[SteamGridDB] Fetching grids for game ID: ${gameId}`);
  try {
    const res = await fetch(`https://www.steamgriddb.com/api/v2/grids/game/${gameId}?dimensions=600x900,460x215`, {
      headers: { 'Authorization': `Bearer ${settings.steamGridKey}` }
    });
    const data = await res.json();
    console.log(`[SteamGridDB] Grids result success: ${data.success}`);
    return data;
  } catch (err) { 
    console.error(`[SteamGridDB] Grids Error: ${err.message}`);
    return { success: false, error: err.message }; 
  }
});

ipcMain.handle('get-game-details-sgdb', async (event, gameId) => {
  const settings = getSettings();
  try {
    const res = await fetch(`https://www.steamgriddb.com/api/v2/games/id/${gameId}`, {
      headers: { 'Authorization': `Bearer ${settings.steamGridKey}` }
    });
    return await res.json();
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('get-steam-details', async (event, appId) => {
  try {
    const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}`);
    const data = await res.json();
    if (data[appId] && data[appId].success) {
      return { success: true, data: data[appId].data };
    }
    return { success: false, error: 'Steam data not found' };
  } catch (err) { return { success: false, error: err.message }; }
});



ipcMain.handle('get-games', () => {
  if (!fs.existsSync(DATA_PATH)) return [];
  try { return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')); } catch (err) { return []; }
});

ipcMain.handle('save-games', (event, games) => {
  try { fs.writeFileSync(DATA_PATH, JSON.stringify(games, null, 2)); return { success: true }; } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('select-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Executables', extensions: ['exe'] }] });
  if (canceled) return null;
  return filePaths[0];
});

ipcMain.handle('select-image', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'png', 'jpeg', 'webp'] }] });
  if (canceled) return null;
  return filePaths[0];
});

ipcMain.handle('launch-game', (event, exePath) => {
  if (!exePath) return { success: false, error: 'No path provided' };
  const gameDir = path.dirname(exePath);
  exec(`"${exePath}"`, { cwd: gameDir }, (error) => { if (error) console.error('Failed to launch game:', error); });
  return { success: true };
});
