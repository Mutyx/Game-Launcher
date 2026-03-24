const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getGames: () => ipcRenderer.invoke('get-games'),
  saveGames: (games) => ipcRenderer.invoke('save-games', games),
  selectFile: () => ipcRenderer.invoke('select-file'),
  selectImage: () => ipcRenderer.invoke('select-image'),
  launchGame: (exePath) => ipcRenderer.invoke('launch-game', exePath),
  searchSteamGrid: (term) => ipcRenderer.invoke('search-steamgriddb', term),
  getSteamGridGrids: (gameId) => ipcRenderer.invoke('get-steamgriddb-grids', gameId),
  getGameDetailsSGDB: (gameId) => ipcRenderer.invoke('get-game-details-sgdb', gameId),
  getSteamDetails: (appId) => ipcRenderer.invoke('get-steam-details', appId),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  windowControl: (action) => ipcRenderer.send('window-control', action),
});


