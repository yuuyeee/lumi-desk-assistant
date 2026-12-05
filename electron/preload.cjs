const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lumiDesktop', {
  isDesktop: true,
  onSpeakerKey(callback) {
    const listener = () => callback();
    ipcRenderer.on('speaker-key', listener);
    return () => ipcRenderer.removeListener('speaker-key', listener);
  },
});
