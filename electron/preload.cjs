const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('meetsphereDesktop', {
  isDesktop: true,
  platform: process.platform,
  getServerPort: () => ipcRenderer.invoke('meetsphere:get-server-port'),
  onDeepLink: (callback) => {
    const listener = (_event, url) => callback(url);
    ipcRenderer.on('meetsphere-deep-link', listener);
    return () => ipcRenderer.removeListener('meetsphere-deep-link', listener);
  },
});
