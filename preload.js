const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  toggleAlwaysOnTop: () => ipcRenderer.invoke('toggle-always-on-top'),
  isAlwaysOnTop: () => ipcRenderer.invoke('is-always-on-top'),
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowMaximize: () => ipcRenderer.invoke('window-maximize'),
  windowClose: () => ipcRenderer.invoke('window-close'),
  hideToDesktopPet: () => ipcRenderer.invoke('hide-to-desktop-pet'),
  restoreFromDesktopPet: () => ipcRenderer.invoke('restore-from-desktop-pet'),
  onDesktopPetRefresh: (callback) => ipcRenderer.on('desktop-pet-refresh', () => callback()),
  getLaunchOnStartup: () => ipcRenderer.invoke('startup-get'),
  setLaunchOnStartup: (enabled) => ipcRenderer.invoke('startup-set', !!enabled),
  aiRequest: (payload) => ipcRenderer.invoke('ai-request', payload),
  getAiSystemPrompt: () => ipcRenderer.invoke('ai-get-system-prompt'),
  onMaximizeChange: (callback) => ipcRenderer.on('maximize-change', (_, val) => callback(val))
});
