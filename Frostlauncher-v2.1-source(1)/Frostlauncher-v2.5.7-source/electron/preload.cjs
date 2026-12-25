const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('frostDesktop', {
  isDesktop: true,
  launchInstance: (payload) => ipcRenderer.invoke('frost:launch', payload),
  stopInstance: () => ipcRenderer.invoke('frost:stop'),
  forceKillInstance: () => ipcRenderer.invoke('frost:force-kill'),
  installModJar: (payload) => ipcRenderer.invoke('frost:install-mod', payload),
  downloadInstanceFiles: (payload) => ipcRenderer.invoke('frost:download-instance-files', payload),
  writeLocalModFiles: (payload) => ipcRenderer.invoke('frost:write-local-mod-files', payload),
  removeModFile: (payload) => ipcRenderer.invoke('frost:remove-mod-file', payload),
  toggleModFile: (payload) => ipcRenderer.invoke('frost:toggle-mod-file', payload),
  listDiskMods: (instanceId) => ipcRenderer.invoke('frost:list-disk-mods', instanceId),
  saveScreenshot: (payload) => ipcRenderer.invoke('frost:save-screenshot', payload),
  listScreenshots: (instanceId) => ipcRenderer.invoke('frost:list-screenshots', instanceId),
  listFlashbackReplays: (instanceId) => ipcRenderer.invoke('frost:list-flashback-replays', instanceId),
  openFlashbackFolder: (instanceId) => ipcRenderer.invoke('frost:open-flashback-folder', instanceId),
  importFlashbackReplay: (instanceId) => ipcRenderer.invoke('frost:import-flashback-replay', instanceId),
  deleteFlashbackReplay: (payload) => ipcRenderer.invoke('frost:delete-flashback-replay', payload),
  duplicateInstance: (payload) => ipcRenderer.invoke('frost:duplicate-instance', payload),
  renameInstanceFolder: (payload) => ipcRenderer.invoke('frost:rename-instance-folder', payload),
  deleteInstance: (instanceId) => ipcRenderer.invoke('frost:delete-instance', instanceId),
  updateWorldNbt: (payload) => ipcRenderer.invoke('frost:update-world-nbt', payload),
  duplicateWorld: (payload) => ipcRenderer.invoke('frost:duplicate-world', payload),
  openWorldFolder: (payload) => ipcRenderer.invoke('frost:open-world-folder', payload),
  createShortcut: (payload) => ipcRenderer.invoke('frost:create-shortcut', payload),
  scanInstance: (instanceId) => ipcRenderer.invoke('frost:scan-instance', instanceId),
  togglePackFile: (payload) => ipcRenderer.invoke('frost:toggle-pack-file', payload),
  removePackFile: (payload) => ipcRenderer.invoke('frost:remove-pack-file', payload),
  fetchSkin: (mcid) => ipcRenderer.invoke('frost:fetch-skin', mcid),
  updateDiscordPresence: (payload) => ipcRenderer.send('frost:update-discord', payload),
  getDiscordStatus: () => ipcRenderer.invoke('frost:get-discord-status'),
  loginMicrosoft: (forceSelectAccount) => ipcRenderer.invoke('frost:login-microsoft', forceSelectAccount),
  restoreMicrosoft: () => ipcRenderer.invoke('frost:restore-microsoft'),
  logoutMicrosoft: () => ipcRenderer.invoke('frost:logout-microsoft'),
  openInstanceFolder: (instanceId, subFolder) => ipcRenderer.invoke('frost:open-folder', instanceId, subFolder),
  openExternalUrl: (url) => ipcRenderer.invoke('frost:open-external-url', url),
  openVideoWindow: (videoId) => ipcRenderer.invoke('frost:open-video-window', videoId),
  detectJava: () => ipcRenderer.invoke('frost:detect-java'),
  openNewProfileWindow: () => ipcRenderer.invoke('frost:open-new-profile-window'),
  getProfileId: () => ipcRenderer.invoke('frost:get-profile-id'),
  loadCryptoStore: () => ipcRenderer.invoke('frost:load-crypto-store'),
  loadState: () => ipcRenderer.invoke('frost:load-state'),
  saveState: (payload) => ipcRenderer.invoke('frost:save-state', payload),
  discoverDiskInstances: () => ipcRenderer.invoke('frost:discover-disk-instances'),
  saveIdentityKey: (record) => ipcRenderer.invoke('frost:save-identity-key', record),
  saveTrustedKeys: (keysMap) => ipcRenderer.invoke('frost:save-trusted-keys', keysMap),
  ntfyPublish: (payload) => ipcRenderer.invoke('frost:ntfy-publish', payload),
  ntfyPoll: (payload) => ipcRenderer.invoke('frost:ntfy-poll', payload),
  ntfyFetchFile: (url) => ipcRenderer.invoke('frost:ntfy-fetch-file', { url }),
  ntfySubscribe: (payload) => ipcRenderer.invoke('frost:ntfy-subscribe', payload),
  ntfyUnsubscribe: (subId) => ipcRenderer.invoke('frost:ntfy-unsubscribe', subId),
  fetchBinary: (url) => ipcRenderer.invoke('frost:fetch-binary', { url }),
  searchCurseForgeDirect: (payload) => ipcRenderer.invoke('frost:cf-search', payload),
  getOwnedCapes: (payload) => ipcRenderer.invoke('frost:get-owned-capes', payload),
  setActiveCape: (payload) => ipcRenderer.invoke('frost:set-active-cape', payload),
  listScreenSources: () => ipcRenderer.invoke('frost:list-screen-sources'),
  setScreenSource: (payload) => ipcRenderer.invoke('frost:set-screen-source', payload),
  onAutoLaunch: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('frost:auto-launch', listener);
    return () => ipcRenderer.removeListener('frost:auto-launch', listener);
  },
  onNtfyEvent: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('frost:ntfy-event', listener);
    return () => ipcRenderer.removeListener('frost:ntfy-event', listener);
  },
  onLog: (cb) => {
    const listener = (_event, entry) => cb(entry);
    ipcRenderer.on('frost:log', listener);
    return () => ipcRenderer.removeListener('frost:log', listener);
  },
  onDownloadProgress: (cb) => {
    const listener = (_event, prog) => cb(prog);
    ipcRenderer.on('frost:download-progress', listener);
    return () => ipcRenderer.removeListener('frost:download-progress', listener);
  },
  onInstanceExit: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('frost:exit', listener);
    return () => ipcRenderer.removeListener('frost:exit', listener);
  },
  onDiscordStatus: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('frost:discord-status', listener);
    return () => ipcRenderer.removeListener('frost:discord-status', listener);
  },
});
