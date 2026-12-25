const fs = require('node:fs');
const path = require('node:path');
const RPC = require('discord-rpc');

const RECONNECT_MS = 8000;
const CLIENT_ID_RE = /^\d{17,20}$/;

let rpcClient = null;
let currentClientId = '';
let isConnected = false;
let isConnecting = false;
let enabled = true;
let configFilePath = null;
let reconnectTimer = null;
let statusListener = null;
let launcherStartTimestamp = Date.now();
let lastActivity = {
  details: 'ロビーで待機中',
  state: 'Frostlauncher',
  appName: 'Frostlauncher',
  startTimestamp: launcherStartTimestamp,
  showElapsedTime: true,
};
let lastStatus = 'no-client-id';

function emitStatus(nextStatus) {
  lastStatus = nextStatus;
  if (typeof statusListener === 'function') {
    try {
      statusListener(getStatus());
    } catch {
      // ignore listener errors
    }
  }
}

function getStatus() {
  return {
    status: lastStatus,
    connected: isConnected,
    enabled,
    hasClientId: CLIENT_ID_RE.test(currentClientId),
    clientId: currentClientId,
    startTimestamp: lastActivity?.startTimestamp || launcherStartTimestamp,
  };
}

function loadSavedConfig() {
  if (!configFilePath) return;
  try {
    if (!fs.existsSync(configFilePath)) return;
    const raw = JSON.parse(fs.readFileSync(configFilePath, 'utf8'));
    if (typeof raw?.enabled === 'boolean') enabled = raw.enabled;
    if (typeof raw?.clientId === 'string') currentClientId = raw.clientId.trim();
    if (typeof raw?.appName === 'string' && raw.appName.trim()) {
      lastActivity.appName = raw.appName.trim();
    }
    if (typeof raw?.customState === 'string' && raw.customState.trim()) {
      lastActivity.details = raw.customState.trim();
    }
  } catch {
    // ignore malformed config
  }
}

function saveConfig(partial) {
  if (!configFilePath) return;
  try {
    fs.mkdirSync(path.dirname(configFilePath), { recursive: true });
    const data = {
      enabled,
      clientId: currentClientId,
      appName: lastActivity.appName || 'Frostlauncher',
      customState: partial?.customState || lastActivity.details || 'ロビーで待機中',
    };
    const tmp = `${configFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, configFilePath);
  } catch {
    // ignore write errors
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect() {
  clearReconnectTimer();
  if (!enabled || !CLIENT_ID_RE.test(currentClientId)) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (enabled && !isConnected && !isConnecting && CLIENT_ID_RE.test(currentClientId)) {
      connect(currentClientId);
    }
  }, RECONNECT_MS);
}

function pushActivityNow() {
  if (!rpcClient || !isConnected || !enabled) return;
  try {
    const payload = {
      details: lastActivity.details || 'Frostlauncher',
      state: lastActivity.state || 'オンライン',
      largeImageKey: 'frost_logo',
      largeImageText: lastActivity.appName || 'Frostlauncher',
      instance: false,
    };
    if (lastActivity.showElapsedTime !== false) {
      payload.startTimestamp =
        typeof lastActivity.startTimestamp === 'number' && lastActivity.startTimestamp > 0
          ? lastActivity.startTimestamp
          : launcherStartTimestamp;
    }
    rpcClient.setActivity(payload).catch(() => {
      // Ignore transient IPC errors
    });
  } catch {
    // Ignore transient Discord IPC errors
  }
}

function destroyClientOnly() {
  if (rpcClient) {
    const old = rpcClient;
    rpcClient = null;
    isConnected = false;
    isConnecting = false;
    try {
      old.removeAllListeners();
      old.destroy().catch(() => {});
    } catch {
      // ignore
    }
  }
}

function init(options = {}) {
  launcherStartTimestamp = Date.now();
  lastActivity.startTimestamp = launcherStartTimestamp;
  if (options.configPath) {
    configFilePath = options.configPath;
    loadSavedConfig();
  }
  if (typeof options.onStatus === 'function') {
    statusListener = options.onStatus;
  }
  if (!enabled) {
    emitStatus('disabled');
    return;
  }
  if (CLIENT_ID_RE.test(currentClientId)) {
    connect(currentClientId);
  } else {
    emitStatus('no-client-id');
  }
}

function connect(clientId) {
  const id = typeof clientId === 'string' ? clientId.trim() : currentClientId;
  if (!enabled) {
    emitStatus('disabled');
    return;
  }
  if (!CLIENT_ID_RE.test(id)) {
    currentClientId = id;
    clearReconnectTimer();
    destroyClientOnly();
    emitStatus('no-client-id');
    return;
  }

  if (rpcClient && currentClientId === id && (isConnected || isConnecting)) {
    return;
  }

  clearReconnectTimer();
  destroyClientOnly();
  currentClientId = id;
  isConnecting = true;
  emitStatus('connecting');

  try {
    try {
      RPC.register(id);
    } catch {
      // optional protocol registration
    }
    const client = new RPC.Client({ transport: 'ipc' });
    rpcClient = client;

    client.on('ready', () => {
      if (rpcClient !== client) return;
      isConnecting = false;
      isConnected = true;
      emitStatus('connected');
      pushActivityNow();
    });

    client.on('disconnected', () => {
      if (rpcClient !== client) return;
      isConnecting = false;
      isConnected = false;
      emitStatus('waiting-discord');
      scheduleReconnect();
    });

    client.login({ clientId: id }).catch(() => {
      if (rpcClient !== client) return;
      isConnecting = false;
      isConnected = false;
      emitStatus('waiting-discord');
      scheduleReconnect();
    });
  } catch {
    isConnecting = false;
    isConnected = false;
    emitStatus('waiting-discord');
    scheduleReconnect();
  }
}

function updateConfig(config = {}) {
  const nextEnabled = typeof config.enabled === 'boolean' ? config.enabled : enabled;
  const nextClientId = typeof config.clientId === 'string' ? config.clientId.trim() : currentClientId;
  const changedId = nextClientId !== currentClientId;
  enabled = nextEnabled;
  currentClientId = nextClientId;
  if (typeof config.appName === 'string' && config.appName.trim()) {
    lastActivity.appName = config.appName.trim();
  }
  saveConfig({ customState: config.customState });

  if (!enabled) {
    clearReconnectTimer();
    clearActivity();
    destroyClientOnly();
    emitStatus('disabled');
    return;
  }

  if (!CLIENT_ID_RE.test(currentClientId)) {
    clearReconnectTimer();
    destroyClientOnly();
    emitStatus('no-client-id');
    return;
  }

  if (changedId || (!isConnected && !isConnecting)) {
    connect(currentClientId);
  }
}

function setActivity({ details, state, startTimestamp, appName, showElapsedTime }) {
  lastActivity = {
    details: details || lastActivity.details || 'Frostlauncher',
    state: state || lastActivity.state || 'オンライン',
    appName: appName || lastActivity.appName || 'Frostlauncher',
    startTimestamp:
      typeof startTimestamp === 'number' && startTimestamp > 0
        ? startTimestamp
        : launcherStartTimestamp,
    showElapsedTime: showElapsedTime !== false,
  };
  if (enabled && isConnected) {
    pushActivityNow();
  }
}

function getLauncherStartTimestamp() {
  return launcherStartTimestamp;
}

function clearActivity() {
  if (!rpcClient || !isConnected) return;
  rpcClient.clearActivity().catch(() => {});
}

function destroy() {
  clearReconnectTimer();
  destroyClientOnly();
}

module.exports = {
  init,
  connect,
  updateConfig,
  setActivity,
  getStatus,
  getLauncherStartTimestamp,
  clearActivity,
  destroy,
};
