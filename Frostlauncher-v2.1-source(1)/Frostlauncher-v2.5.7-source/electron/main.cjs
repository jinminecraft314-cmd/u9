const { app, BrowserWindow, ipcMain, shell, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const zlib = require('zlib');
const { exec, execFile, spawn } = require('child_process');
const { Client, Authenticator } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const discord = require('./discord.cjs');
const modrinth = require('./modrinth.cjs');

const CHROME_LOGIN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const RELAY_ALLOWED_BASES = new Set([
  'https://ntfy.sh',
  'https://ntfy.adminforge.de',
  'https://ntfy.envs.net',
]);
const BINARY_FETCH_ALLOWED_PREFIXES = [
  'https://cdn.modrinth.com/',
  'https://api.modrinth.com/',
  'https://mediafilez.forgecdn.net/',
  'https://edge.forgecdn.net/',
];
const MAX_PACK_ICON_BYTES = 512 * 1024;
const MAX_BINARY_FETCH_BYTES = 80 * 1024 * 1024;

// Parse isolated profile ID from command line (--frost-profile=2)
function parseProfileId(argv) {
  for (const arg of argv) {
    if (typeof arg === 'string' && arg.startsWith('--frost-profile=')) {
      const raw = arg.slice('--frost-profile='.length).trim();
      const safe = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      if (safe) return safe;
    }
  }
  return '1';
}

const PROFILE_ID = parseProfileId(process.argv);
const MS_PARTITION = `persist:frost-ms-profile-${PROFILE_ID}`;

// Allow multiple isolated profile instances to run side-by-side (for Friends testing!)
let mainWindow = null;
let runningProcess = null;
let savedMsAuth = null;

function getDataRoot() {
  const dir = path.join(app.getPath('appData'), '.frostlauncher');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getProfileDir() {
  const dir = path.join(getDataRoot(), 'profiles', PROFILE_ID);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getMsTokenFile() {
  return path.join(getProfileDir(), 'ms-auth.json');
}

function getLauncherStateFile() {
  return path.join(getProfileDir(), 'launcher-state.json');
}

function detectInstanceMetaFromDisk(instanceDir, folderName) {
  let meta = {};
  try {
    const metaPath = path.join(instanceDir, 'instance.json');
    if (fs.existsSync(metaPath)) {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) || {};
    }
  } catch {
    meta = {};
  }

  let mcVersion = typeof meta.mcVersion === 'string' ? meta.mcVersion : '';
  let loader = typeof meta.loader === 'string' ? meta.loader : '';
  let loaderVersion = typeof meta.loaderVersion === 'string' ? meta.loaderVersion : '';

  if (!mcVersion || !loader) {
    try {
      const versionsDir = path.join(instanceDir, 'versions');
      if (fs.existsSync(versionsDir)) {
        const dirs = fs
          .readdirSync(versionsDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name);
        for (const d of dirs) {
          const lower = d.toLowerCase();
          const mVer = /(\d+\.\d+(?:\.\d+)?(?:[-_a-z0-9]*)?)/i.exec(d);
          if (lower.includes('fabric')) {
            loader = loader || 'fabric';
            const mf = /fabric-loader-([^-]+)-(.+)/i.exec(d);
            if (mf) {
              loaderVersion = loaderVersion || mf[1];
              mcVersion = mcVersion || mf[2];
            } else if (mVer) {
              mcVersion = mcVersion || mVer[1];
            }
          } else if (lower.includes('quilt')) {
            loader = loader || 'quilt';
            const mq = /quilt-loader-([^-]+)-(.+)/i.exec(d);
            if (mq) {
              loaderVersion = loaderVersion || mq[1];
              mcVersion = mcVersion || mq[2];
            } else if (mVer) {
              mcVersion = mcVersion || mVer[1];
            }
          } else if (lower.includes('neoforge')) {
            loader = loader || 'neoforge';
            if (mVer) mcVersion = mcVersion || mVer[1];
          } else if (lower.includes('forge')) {
            loader = loader || 'forge';
            if (mVer) mcVersion = mcVersion || mVer[1];
          } else if (/^\d+\.\d+(?:\.\d+)?$/.test(d)) {
            mcVersion = mcVersion || d;
          }
        }
      }
    } catch {
      // ignore version scan errors
    }
  }

  let modsCount = 0;
  try {
    const modsDir = path.join(instanceDir, 'mods');
    if (fs.existsSync(modsDir)) {
      modsCount = fs
        .readdirSync(modsDir, { withFileTypes: true })
        .filter((d) => d.isFile() && /\.jar(\.disabled)?$/i.test(d.name)).length;
    }
  } catch {}

  let lastModified = new Date().toISOString();
  try {
    lastModified = fs.statSync(instanceDir).mtime.toISOString();
  } catch {}

  return {
    id: folderName,
    name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : folderName,
    mcVersion: mcVersion || '1.21.4',
    loader: ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(loader)
      ? loader
      : modsCount > 0
      ? 'fabric'
      : 'vanilla',
    loaderVersion: loaderVersion || 'latest',
    lastPlayed: typeof meta.lastPlayed === 'string' ? meta.lastPlayed : lastModified,
    modsCount,
  };
}

ipcMain.handle('frost:load-state', async () => {
  try {
    const primary = getLauncherStateFile();
    const fallback = path.join(getDataRoot(), 'launcher-state.json');
    const target = fs.existsSync(primary)
      ? primary
      : PROFILE_ID === '1' && fs.existsSync(fallback)
      ? fallback
      : null;
    if (!target) return { ok: true, state: null, filePath: primary };
    const raw = fs.readFileSync(target, 'utf8');
    const parsed = JSON.parse(raw);
    return { ok: true, state: parsed && typeof parsed === 'object' ? parsed : null, filePath: target };
  } catch (err) {
    return { ok: false, state: null, error: err.message };
  }
});

ipcMain.handle('frost:save-state', async (_e, payload) => {
  try {
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid state payload' };
    }
    const serialized = JSON.stringify(payload);
    if (serialized.length > 30 * 1024 * 1024) {
      return { ok: false, error: 'State payload too large' };
    }
    const target = getLauncherStateFile();
    const tmp = `${target}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, serialized, 'utf8');
    fs.renameSync(tmp, target);
    return { ok: true, filePath: target };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:discover-disk-instances', async () => {
  try {
    const instancesRoot = path.join(getDataRoot(), 'instances');
    if (!fs.existsSync(instancesRoot)) return { ok: true, instances: [] };
    const entries = fs
      .readdirSync(instancesRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'));
    const discovered = entries.map((d) =>
      detectInstanceMetaFromDisk(path.join(instancesRoot, d.name), d.name)
    );
    return { ok: true, instances: discovered };
  } catch (err) {
    return { ok: false, instances: [], error: err.message };
  }
});

function safeSegment(name, fallback = 'default') {
  const cleaned = String(name || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned && cleaned !== '.' && cleaned !== '..' ? cleaned : fallback;
}

function safeJoin(base, ...parts) {
  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(base, ...parts);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Invalid path');
  }
  return resolvedTarget;
}

function getInstanceFolderMapPath() {
  return path.join(getDataRoot(), 'instance-folders.json');
}

function readInstanceFolderMap() {
  try {
    const p = getInstanceFolderMapPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore corrupt map
  }
  return {};
}

function writeInstanceFolderMap(map) {
  try {
    fs.writeFileSync(getInstanceFolderMapPath(), JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
}

function sanitizeFolderName(raw, fallback) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/g, '')
    .replace(/^[. ]+/g, '')
    .slice(0, 64);
  if (!cleaned || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(cleaned)) {
    return safeSegment(fallback);
  }
  return cleaned;
}

function resolveInstanceFolderName(instanceId) {
  const map = readInstanceFolderMap();
  const mapped = map[instanceId];
  if (mapped && typeof mapped === 'string') {
    const mappedPath = safeJoin(getDataRoot(), 'instances', mapped);
    if (fs.existsSync(mappedPath)) return mapped;
    // Also return mapped if legacy folder doesn't exist yet
    const legacyPath = safeJoin(getDataRoot(), 'instances', safeSegment(instanceId));
    if (!fs.existsSync(legacyPath)) return mapped;
  }
  return safeSegment(instanceId);
}

function getInstanceDir(instanceId) {
  const folder = resolveInstanceFolderName(instanceId);
  const dir = safeJoin(getDataRoot(), 'instances', folder);
  fs.mkdirSync(path.join(dir, 'mods'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'resourcepacks'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'shaderpacks'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'saves'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'config'), { recursive: true });
  return dir;
}

// Pure-Node minimal Java NBT scanner/patcher for Minecraft level.dat (allowCommands / GameType / hardcore)
function readLevelDatMeta(worldDir) {
  const meta = {
    allowCommands: false,
    gameType: 0,
    hardcore: false,
    levelName: '',
  };
  try {
    const datPath = path.join(worldDir, 'level.dat');
    if (!fs.existsSync(datPath)) return meta;
    const raw = fs.readFileSync(datPath);
    const buf = zlib.gunzipSync(raw);

    let off = 0;
    const readU16 = () => {
      const v = buf.readUInt16BE(off);
      off += 2;
      return v;
    };
    const readStr = () => {
      const len = readU16();
      const s = buf.toString('utf8', off, off + len);
      off += len;
      return s;
    };

    const skipPayload = (tagType) => {
      switch (tagType) {
        case 1: off += 1; break;
        case 2: off += 2; break;
        case 3: off += 4; break;
        case 4: off += 8; break;
        case 5: off += 4; break;
        case 6: off += 8; break;
        case 7: { const l = buf.readInt32BE(off); off += 4 + l; break; }
        case 8: { const l = readU16(); off += l; break; }
        case 9: {
          const elemType = buf[off++];
          const len = buf.readInt32BE(off); off += 4;
          for (let i = 0; i < len; i++) skipPayload(elemType);
          break;
        }
        case 10: {
          while (off < buf.length) {
            const t = buf[off++];
            if (t === 0) break;
            readStr();
            skipPayload(t);
          }
          break;
        }
        case 11: { const l = buf.readInt32BE(off); off += 4 + l * 4; break; }
        case 12: { const l = buf.readInt32BE(off); off += 4 + l * 8; break; }
        default: throw new Error('Unknown NBT tag ' + tagType);
      }
    };

    const rootType = buf[off++];
    if (rootType !== 10) return meta;
    readStr(); // root name
    while (off < buf.length) {
      const t = buf[off++];
      if (t === 0) break;
      const name = readStr();
      if (t === 10 && name === 'Data') {
        while (off < buf.length) {
          const dt = buf[off++];
          if (dt === 0) break;
          const dName = readStr();
          if (dt === 1 && dName === 'allowCommands') {
            meta.allowCommands = buf[off] !== 0;
            off += 1;
          } else if (dt === 3 && dName === 'GameType') {
            meta.gameType = buf.readInt32BE(off);
            off += 4;
          } else if (dt === 1 && dName === 'hardcore') {
            meta.hardcore = buf[off] !== 0;
            off += 1;
          } else if (dt === 8 && dName === 'LevelName') {
            meta.levelName = readStr();
          } else {
            skipPayload(dt);
          }
        }
        break;
      } else {
        skipPayload(t);
      }
    }
  } catch {
    // fallback defaults
  }
  return meta;
}

function patchLevelDatMeta(worldDir, patch) {
  const datPath = path.join(worldDir, 'level.dat');
  if (!fs.existsSync(datPath)) {
    return { ok: false, error: 'level.dat が見つかりません' };
  }
  const raw = fs.readFileSync(datPath);
  const buf = Buffer.from(zlib.gunzipSync(raw));

  let off = 0;
  let changed = false;
  const readU16 = () => {
    const v = buf.readUInt16BE(off);
    off += 2;
    return v;
  };
  const readStr = () => {
    const len = readU16();
    const s = buf.toString('utf8', off, off + len);
    off += len;
    return s;
  };
  const skipPayload = (tagType) => {
    switch (tagType) {
      case 1: off += 1; break;
      case 2: off += 2; break;
      case 3: off += 4; break;
      case 4: off += 8; break;
      case 5: off += 4; break;
      case 6: off += 8; break;
      case 7: { const l = buf.readInt32BE(off); off += 4 + l; break; }
      case 8: { const l = readU16(); off += l; break; }
      case 9: {
        const elemType = buf[off++];
        const len = buf.readInt32BE(off); off += 4;
        for (let i = 0; i < len; i++) skipPayload(elemType);
        break;
      }
      case 10: {
        while (off < buf.length) {
          const t = buf[off++];
          if (t === 0) break;
          readStr();
          skipPayload(t);
        }
        break;
      }
      case 11: { const l = buf.readInt32BE(off); off += 4 + l * 4; break; }
      case 12: { const l = buf.readInt32BE(off); off += 4 + l * 8; break; }
      default: throw new Error('Unknown NBT tag ' + tagType);
    }
  };

  const rootType = buf[off++];
  if (rootType !== 10) return { ok: false, error: 'level.dat の形式が不正です' };
  readStr();
  while (off < buf.length) {
    const t = buf[off++];
    if (t === 0) break;
    const name = readStr();
    if (t === 10 && name === 'Data') {
      while (off < buf.length) {
        const dt = buf[off++];
        if (dt === 0) break;
        const dName = readStr();
        if (dt === 1 && dName === 'allowCommands' && typeof patch.allowCommands === 'boolean') {
          buf[off] = patch.allowCommands ? 1 : 0;
          changed = true;
          off += 1;
        } else if (dt === 3 && dName === 'GameType' && typeof patch.gameType === 'number') {
          buf.writeInt32BE(patch.gameType, off);
          changed = true;
          off += 4;
        } else if (dt === 1 && dName === 'hardcore' && typeof patch.hardcore === 'boolean') {
          buf[off] = patch.hardcore ? 1 : 0;
          changed = true;
          off += 1;
        } else {
          skipPayload(dt);
        }
      }
      break;
    } else {
      skipPayload(t);
    }
  }

  if (!changed) {
    return { ok: false, error: '更新対象タグが level.dat 内に見つかりませんでした' };
  }
  try {
    fs.copyFileSync(datPath, path.join(worldDir, 'level.dat.frost.bak'));
  } catch {
    // ignore backup warning
  }
  fs.writeFileSync(datPath, zlib.gzipSync(buf));
  return { ok: true };
}

async function fetchJsonSimple(url, timeoutMs = 15000) {
  const r = await nodeHttpsRequest(url, { method: 'GET' }, null, timeoutMs);
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return JSON.parse(r.buffer.toString('utf8'));
}

async function ensureModLoaderProfile(instanceDir, mcVersion, loader, loaderVersion, instanceId) {
  const norm = String(loader || 'vanilla').toLowerCase();
  if (norm === 'vanilla' || !mcVersion) return null;

  const versionsDir = path.join(instanceDir, 'versions');
  fs.mkdirSync(versionsDir, { recursive: true });

  // Reuse an already-installed matching loader version folder if present
  try {
    const entries = fs.readdirSync(versionsDir, { withFileTypes: true });
    const match = entries.find((e) => {
      if (!e.isDirectory()) return false;
      const n = e.name.toLowerCase();
      return n.includes(norm) && n.includes(String(mcVersion).toLowerCase());
    });
    if (match) {
      const jsonPath = path.join(versionsDir, match.name, `${match.name}.json`);
      if (fs.existsSync(jsonPath)) {
        sendLog(instanceId, 'FROST', 'Loader', `検出済みプロファイルを使用: ${match.name}`);
        return match.name;
      }
    }
  } catch {}

  if (norm === 'fabric') {
    let chosen = loaderVersion && loaderVersion !== 'latest' ? loaderVersion : '';
    if (!chosen) {
      sendLog(instanceId, 'FROST', 'Fabric', `Fabric Loader バージョンを取得中 (${mcVersion})...`);
      const list = await fetchJsonSimple(
        `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`
      );
      const stable = Array.isArray(list) ? list.find((x) => x.loader?.stable) || list[0] : null;
      chosen = stable?.loader?.version || '';
    }
    if (!chosen) throw new Error(`Fabric Loader (${mcVersion}) が見つかりませんでした`);
    const profile = await fetchJsonSimple(
      `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(chosen)}/profile/json`
    );
    const profId = String(profile.id || `fabric-loader-${chosen}-${mcVersion}`);
    const profDir = path.join(versionsDir, profId);
    fs.mkdirSync(profDir, { recursive: true });
    fs.writeFileSync(path.join(profDir, `${profId}.json`), JSON.stringify(profile, null, 2), 'utf8');
    sendLog(instanceId, 'FROST', 'Fabric', `Fabric プロファイルを準備しました: ${profId}`);
    return profId;
  }

  if (norm === 'quilt') {
    let chosen = loaderVersion && loaderVersion !== 'latest' ? loaderVersion : '';
    if (!chosen) {
      sendLog(instanceId, 'FROST', 'Quilt', `Quilt Loader バージョンを取得中 (${mcVersion})...`);
      const list = await fetchJsonSimple(
        `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVersion)}`
      );
      const first = Array.isArray(list) ? list[0] : null;
      chosen = first?.loader?.version || '';
    }
    if (!chosen) throw new Error(`Quilt Loader (${mcVersion}) が見つかりませんでした`);
    const profile = await fetchJsonSimple(
      `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(chosen)}/profile/json`
    );
    const profId = String(profile.id || `quilt-loader-${chosen}-${mcVersion}`);
    const profDir = path.join(versionsDir, profId);
    fs.mkdirSync(profDir, { recursive: true });
    fs.writeFileSync(path.join(profDir, `${profId}.json`), JSON.stringify(profile, null, 2), 'utf8');
    sendLog(instanceId, 'FROST', 'Quilt', `Quilt プロファイルを準備しました: ${profId}`);
    return profId;
  }

  sendLog(
    instanceId,
    'WARN',
    'Loader',
    `${loader} (${mcVersion}) のプロファイルが versions フォルダに未検出です。MODを読み込むには Fabric / Quilt の利用、または ${loader} インストーラでインスタンスフォルダへ導入してください。`
  );
  return null;
}

function sendLog(instanceId, level, source, message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('frost:log', {
      instanceId,
      level,
      source,
      message: String(message || ''),
    });
  }
}

function sendProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('frost:download-progress', payload);
  }
}

function isSilentAuthError(err) {
  const msg = String(err && (err.message || err.error || err) || '').toLowerCase();
  return (
    msg.includes('silent authentication was denied') ||
    msg.includes('xboxlive.signin') ||
    msg.includes('offline_access') ||
    msg.includes('interaction_required') ||
    msg.includes('login_required') ||
    msg.includes('invalid_grant') ||
    msg.includes('consent_required') ||
    msg.includes('aadsts')
  );
}

function readSavedMsRecord() {
  try {
    const file = getMsTokenFile();
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    return raw;
  } catch {
    return null;
  }
}

function saveMsRecord(record) {
  try {
    fs.writeFileSync(getMsTokenFile(), JSON.stringify(record, null, 2), 'utf8');
  } catch {
    // ignore write failures
  }
}

function clearMsRecord() {
  savedMsAuth = null;
  try {
    const file = getMsTokenFile();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    // ignore
  }
}

async function clearMsPartitionStorage() {
  try {
    const ses = session.fromPartition(MS_PARTITION);
    await ses.clearStorageData({
      storages: ['cookies', 'localstorage', 'sessionstorage', 'indexeddb', 'cachestorage'],
    });
  } catch {
    // ignore
  }
}

function getRequiredJavaMajor(mcVersion) {
  const parts = String(mcVersion || '')
    .split(/[.+-]/)
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n));
  const maj = parts[0] || 1;
  const min = parts[1] || 0;
  const pat = parts[2] || 0;
  if (maj >= 26) return 21;
  if (maj === 1) {
    if (min > 20 || (min === 20 && pat >= 5)) return 21;
    if (min >= 17) return 17;
  }
  return 8;
}

function getManagedJavaDir(major) {
  return path.join(getDataRoot(), 'runtime', `java-${Number(major) || 21}`);
}

function findJavaBinaryRecursive(rootDir, depth = 0) {
  if (!rootDir || !fs.existsSync(rootDir) || depth > 4) return null;
  const targetNames = process.platform === 'win32' ? ['javaw.exe', 'java.exe'] : ['java'];
  try {
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile() && targetNames.includes(ent.name.toLowerCase())) {
        if (path.basename(rootDir).toLowerCase() === 'bin') {
          return path.join(rootDir, ent.name);
        }
      }
    }
    for (const ent of entries) {
      if (ent.isDirectory()) {
        const hit = findJavaBinaryRecursive(path.join(rootDir, ent.name), depth + 1);
        if (hit) return hit;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function findInstalledJavaPaths() {
  const candidates = [];
  // Managed portable Java runtimes first
  for (const maj of [21, 17, 8]) {
    const bin = findJavaBinaryRecursive(getManagedJavaDir(maj));
    if (bin) candidates.push(bin);
  }
  if (process.platform === 'win32') {
    const roots = [
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Zulu',
      'C:\\Program Files\\Microsoft',
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Eclipse Adoptium'),
    ];
    for (const root of roots) {
      if (!root || !fs.existsSync(root)) continue;
      try {
        for (const sub of fs.readdirSync(root)) {
          const bin = path.join(root, sub, 'bin', 'javaw.exe');
          if (fs.existsSync(bin)) candidates.push(bin);
        }
      } catch {
        // ignore unreadable dirs
      }
    }
  } else if (process.platform === 'darwin') {
    const jvmRoot = '/Library/Java/JavaVirtualMachines';
    if (fs.existsSync(jvmRoot)) {
      try {
        for (const sub of fs.readdirSync(jvmRoot)) {
          const bin = path.join(jvmRoot, sub, 'Contents', 'Home', 'bin', 'java');
          if (fs.existsSync(bin)) candidates.push(bin);
        }
      } catch {
        // ignore
      }
    }
    for (const brewRoot of ['/opt/homebrew/opt', '/usr/local/opt']) {
      if (!fs.existsSync(brewRoot)) continue;
      try {
        for (const sub of fs.readdirSync(brewRoot)) {
          if (!/^openjdk/i.test(sub)) continue;
          const bin = path.join(brewRoot, sub, 'bin', 'java');
          if (fs.existsSync(bin)) candidates.push(bin);
        }
      } catch {
        // ignore
      }
    }
  } else {
    const linuxRoot = '/usr/lib/jvm';
    if (fs.existsSync(linuxRoot)) {
      try {
        for (const sub of fs.readdirSync(linuxRoot)) {
          const bin = path.join(linuxRoot, sub, 'bin', 'java');
          if (fs.existsSync(bin)) candidates.push(bin);
        }
      } catch {
        // ignore
      }
    }
  }
  return Array.from(new Set(candidates));
}

function getJavaMajorFromBinary(javaBin) {
  return new Promise((resolve) => {
    execFile(javaBin, ['-version'], { timeout: 5000 }, (err, stdout, stderr) => {
      const text = `${stdout || ''}\n${stderr || ''}`;
      if (err && !text.trim()) return resolve(0);
      const m = text.match(/version\s+"(\d+)(?:\.(\d+))?/i);
      if (!m) return resolve(0);
      const first = parseInt(m[1], 10);
      const second = parseInt(m[2] || '0', 10);
      resolve(first === 1 && second > 0 ? second : first);
    });
  });
}

async function findCompatibleSystemOrManagedJava(requiredMajor) {
  const managed = findJavaBinaryRecursive(getManagedJavaDir(requiredMajor));
  if (managed) return managed;
  const all = findInstalledJavaPaths();
  for (const bin of all) {
    const v = await getJavaMajorFromBinary(bin);
    if (requiredMajor === 8 && v === 8) return bin;
    if (requiredMajor === 17 && v >= 17) return bin;
    if (requiredMajor === 21 && v >= 21) return bin;
  }
  return null;
}

function runExecFile(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 180000, ...opts }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve(stdout);
    });
  });
}

async function ensureManagedJava(major, instanceId) {
  const safeMajor = major === 8 ? 8 : major === 17 ? 17 : 21;
  const existing = await findCompatibleSystemOrManagedJava(safeMajor);
  if (existing) return existing;

  const osMap = { win32: 'windows', darwin: 'mac', linux: 'linux' };
  const archMap = { x64: 'x64', arm64: 'aarch64' };
  const adoptOs = osMap[process.platform];
  const adoptArch = archMap[process.arch];
  if (!adoptOs || !adoptArch) return null;

  const targetDir = getManagedJavaDir(safeMajor);
  fs.mkdirSync(targetDir, { recursive: true });
  const isWin = process.platform === 'win32';
  const archivePath = path.join(getDataRoot(), 'runtime', `temurin-${safeMajor}.${isWin ? 'zip' : 'tar.gz'}`);
  const downloadUrl = `https://api.adoptium.net/v3/binary/latest/${safeMajor}/ga/${adoptOs}/${adoptArch}/jre/hotspot/normal/eclipse`;

  sendLog(instanceId, 'FROST', 'Java', `Java ${safeMajor} が未検出のため、ポータブル Temurin JRE ${safeMajor} を自動取得しています...`);
  try {
    await downloadFileWithRedirects(downloadUrl, archivePath);
    sendLog(instanceId, 'FROST', 'Java', `Java ${safeMajor} を展開しています...`);
    if (isWin) {
      await runExecFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Expand-Archive -LiteralPath $env:FROST_JRE_ZIP -DestinationPath $env:FROST_JRE_DEST -Force',
        ],
        {
          env: {
            ...process.env,
            FROST_JRE_ZIP: archivePath,
            FROST_JRE_DEST: targetDir,
          },
        }
      );
    } else {
      await runExecFile('tar', ['-xzf', archivePath, '-C', targetDir]);
    }
    try {
      fs.unlinkSync(archivePath);
    } catch {
      // ignore cleanup error
    }
    const found = findJavaBinaryRecursive(targetDir);
    if (found) {
      if (!isWin) {
        try {
          fs.chmodSync(found, 0o755);
        } catch {
          // ignore
        }
      }
      sendLog(instanceId, 'FROST', 'Java', `ポータブル Java ${safeMajor} の準備が完了しました (${found})`);
      return found;
    }
  } catch (err) {
    sendLog(instanceId, 'ERROR', 'Java', `Java ${safeMajor} の自動セットアップに失敗: ${err.message}`);
  }
  return null;
}

function downloadFileWithRedirects(url, destPath, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error('Too many redirects'));
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const req = https.get(url, { headers: { 'User-Agent': 'FrostLauncher/2.0.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(downloadFileWithRedirects(res.headers.location, destPath, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode));
      }
      const tmpPath = destPath + '.part';
      const out = fs.createWriteStream(tmpPath);
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          fs.renameSync(tmpPath, destPath);
          resolve(destPath);
        });
      });
      out.on('error', (err) => {
        out.close(() => {
          try { fs.unlinkSync(tmpPath); } catch {}
          reject(err);
        });
      });
    });
    req.setTimeout(30000, () => {
      req.destroy(new Error('Download timed out'));
    });
    req.on('error', reject);
  });
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'FrostLauncher/2.0.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(fetchJson(res.headers.location));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode));
      }
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.setTimeout(15000, () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
  });
}

function fetchDataUrl(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'FrostLauncher/2.0.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(fetchDataUrl(res.headers.location));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const mime = (res.headers['content-type'] || 'image/png').split(';')[0].trim();
        resolve(`data:${mime};base64,${Buffer.concat(chunks).toString('base64')}`);
      });
    });
    req.setTimeout(12000, () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}

// Pure-Node ZIP entry extractor (supports Stored method 0 & Deflate method 8) for pack.png / icon.png
function extractZipEntryBuffer(zipPath, targetNamesLower, maxBytes = MAX_PACK_ICON_BYTES) {
  let fd = null;
  try {
    const stat = fs.statSync(zipPath);
    if (!stat.isFile() || stat.size < 22) return null;
    fd = fs.openSync(zipPath, 'r');

    const eocdSearchLen = Math.min(stat.size, 65557);
    const eocdBuf = Buffer.alloc(eocdSearchLen);
    fs.readSync(fd, eocdBuf, 0, eocdSearchLen, stat.size - eocdSearchLen);

    let eocdOffset = -1;
    for (let i = eocdSearchLen - 22; i >= 0; i--) {
      if (eocdBuf.readUInt32LE(i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) return null;

    const cdSize = eocdBuf.readUInt32LE(eocdOffset + 12);
    const cdOffset = eocdBuf.readUInt32LE(eocdOffset + 16);
    if (cdSize === 0 || cdSize > 16 * 1024 * 1024 || cdOffset + cdSize > stat.size) {
      return null;
    }

    const cdBuf = Buffer.alloc(cdSize);
    fs.readSync(fd, cdBuf, 0, cdSize, cdOffset);

    let pos = 0;
    let bestMatch = null;
    while (pos + 46 <= cdBuf.length) {
      if (cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
      const method = cdBuf.readUInt16LE(pos + 10);
      const compSize = cdBuf.readUInt32LE(pos + 20);
      const uncompSize = cdBuf.readUInt32LE(pos + 24);
      const nameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);
      const nameRaw = cdBuf.toString('utf8', pos + 46, pos + 46 + nameLen).replace(/\\/g, '/');
      const nameNorm = nameRaw.replace(/^\.?\//, '').toLowerCase();

      const exactIdx = targetNamesLower.indexOf(nameNorm);
      if (exactIdx !== -1 && uncompSize > 0 && uncompSize <= maxBytes && (method === 0 || method === 8)) {
        bestMatch = { method, compSize, uncompSize, localHeaderOffset, priority: exactIdx };
        if (exactIdx === 0) break;
      } else if (!bestMatch && nameNorm.split('/').length === 2) {
        // Support packs wrapped in a single top-level folder inside the zip
        const leaf = nameNorm.split('/')[1];
        const leafIdx = targetNamesLower.indexOf(leaf);
        if (leafIdx !== -1 && uncompSize > 0 && uncompSize <= maxBytes && (method === 0 || method === 8)) {
          bestMatch = { method, compSize, uncompSize, localHeaderOffset, priority: leafIdx + 10 };
        }
      }

      pos += 46 + nameLen + extraLen + commentLen;
    }

    if (!bestMatch) return null;
    const localHdr = Buffer.alloc(30);
    if (bestMatch.localHeaderOffset + 30 > stat.size) return null;
    fs.readSync(fd, localHdr, 0, 30, bestMatch.localHeaderOffset);
    if (localHdr.readUInt32LE(0) !== 0x04034b50) return null;
    const lNameLen = localHdr.readUInt16LE(26);
    const lExtraLen = localHdr.readUInt16LE(28);
    const dataStart = bestMatch.localHeaderOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + bestMatch.compSize > stat.size) return null;

    const compBuf = Buffer.alloc(bestMatch.compSize);
    fs.readSync(fd, compBuf, 0, bestMatch.compSize, dataStart);
    const out =
      bestMatch.method === 0
        ? compBuf
        : zlib.inflateRawSync(compBuf, { maxOutputLength: maxBytes });
    return out;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function bufferToImageDataUrl(buf) {
  if (!buf || buf.length < 12) return undefined;
  let mime = null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    mime = 'image/png';
  } else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    mime = 'image/jpeg';
  } else if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') {
    mime = 'image/webp';
  }
  if (!mime) return undefined;
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function extractModJarIconDataUrl(jarPath) {
  if (!/\.jar(\.disabled)?$/i.test(jarPath)) return undefined;
  try {
    const iconCandidates = [];

    // 1. Fabric (fabric.mod.json — string or resolution map object like ModMenu reads)
    const fabricRaw = extractZipEntryBuffer(jarPath, ['fabric.mod.json'], 256 * 1024);
    if (fabricRaw) {
      try {
        const meta = JSON.parse(fabricRaw.toString('utf8'));
        if (typeof meta.icon === 'string' && meta.icon.trim()) {
          iconCandidates.push(meta.icon.replace(/^[./\\]+/, '').toLowerCase());
        } else if (meta.icon && typeof meta.icon === 'object') {
          const entries = Object.entries(meta.icon)
            .filter(([, v]) => typeof v === 'string' && v.trim())
            .sort((a, b) => (parseInt(b[0], 10) || 0) - (parseInt(a[0], 10) || 0));
          for (const [, v] of entries) {
            iconCandidates.push(String(v).replace(/^[./\\]+/, '').toLowerCase());
          }
        }
      } catch {}
    }

    // 2. Quilt (quilt.mod.json)
    if (iconCandidates.length === 0) {
      const quiltRaw = extractZipEntryBuffer(jarPath, ['quilt.mod.json'], 256 * 1024);
      if (quiltRaw) {
        try {
          const meta = JSON.parse(quiltRaw.toString('utf8'));
          const icon = meta?.quilt_loader?.metadata?.icon;
          if (typeof icon === 'string' && icon.trim()) {
            iconCandidates.push(icon.replace(/^[./\\]+/, '').toLowerCase());
          } else if (icon && typeof icon === 'object') {
            for (const v of Object.values(icon)) {
              if (typeof v === 'string' && v.trim()) {
                iconCandidates.push(v.replace(/^[./\\]+/, '').toLowerCase());
              }
            }
          }
        } catch {}
      }
    }

    // 3. Forge / NeoForge (META-INF/mods.toml, META-INF/neoforge.mods.toml)
    if (iconCandidates.length === 0) {
      const tomlRaw = extractZipEntryBuffer(
        jarPath,
        ['meta-inf/neoforge.mods.toml', 'meta-inf/mods.toml'],
        256 * 1024
      );
      if (tomlRaw) {
        const text = tomlRaw.toString('utf8');
        const m = /^\s*logoFile\s*=\s*["']([^"']+)["']/m.exec(text);
        if (m && m[1]) {
          iconCandidates.push(m[1].replace(/^[./\\]+/, '').toLowerCase());
        }
      }
    }

    // 4. Legacy 1.8.9 - 1.12.2 Forge (mcmod.info)
    if (iconCandidates.length === 0) {
      const mcmodRaw = extractZipEntryBuffer(jarPath, ['mcmod.info'], 128 * 1024);
      if (mcmodRaw) {
        try {
          const parsed = JSON.parse(mcmodRaw.toString('utf8'));
          const first = Array.isArray(parsed) ? parsed[0] : parsed?.modList?.[0];
          if (first && typeof first.logoFile === 'string' && first.logoFile.trim()) {
            iconCandidates.push(first.logoFile.replace(/^[./\\]+/, '').toLowerCase());
          }
        } catch {}
      }
    }

    // Fallback common names inside JAR root
    iconCandidates.push('icon.png', 'logo.png', 'pack.png');
    const unique = Array.from(new Set(iconCandidates));
    const buf = extractZipEntryBuffer(jarPath, unique, MAX_PACK_ICON_BYTES);
    if (buf) return bufferToImageDataUrl(buf);
  } catch {
    // ignore unreadable jar
  }
  return undefined;
}

function extractPackIconDataUrl(fullPath, isDir, iconCandidates = ['pack.png', 'icon.png']) {
  try {
    const lowerCandidates = iconCandidates.map((n) => n.toLowerCase());
    if (isDir) {
      for (const name of lowerCandidates) {
        const direct = path.join(fullPath, name);
        if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
          const st = fs.statSync(direct);
          if (st.size > 0 && st.size <= MAX_PACK_ICON_BYTES) {
            const url = bufferToImageDataUrl(fs.readFileSync(direct));
            if (url) return url;
          }
        }
      }
      // Case-insensitive directory lookup fallback
      const entries = fs.readdirSync(fullPath, { withFileTypes: true });
      const found = entries.find((e) => e.isFile() && lowerCandidates.includes(e.name.toLowerCase()));
      if (found) {
        const fp = path.join(fullPath, found.name);
        const st = fs.statSync(fp);
        if (st.size > 0 && st.size <= MAX_PACK_ICON_BYTES) {
          return bufferToImageDataUrl(fs.readFileSync(fp));
        }
      }
      return undefined;
    }
    if (/\.(zip|jar|mrpack)(\.disabled)?$/i.test(fullPath)) {
      const buf = extractZipEntryBuffer(fullPath, lowerCandidates, MAX_PACK_ICON_BYTES);
      if (buf) return bufferToImageDataUrl(buf);
    }
  } catch {
    // ignore unreadable pack
  }
  return undefined;
}

// Launch Microsoft OAuth in a clean, hardened Electron BrowserWindow (fixes raw <script> rendering bug in Electron 33)
async function acquireMsAuthCode(authUrl, redirectPrefix, forceClear) {
  if (forceClear) {
    await clearMsPartitionStorage();
  }
  const ses = session.fromPartition(MS_PARTITION);
  ses.setUserAgent(CHROME_LOGIN_UA);

  // Strip Electron/FrostLauncher hints from outgoing headers so login.live.com serves standard modern Chrome assets
  try {
    ses.webRequest.onBeforeSendHeaders(
      { urls: ['https://*.live.com/*', 'https://*.microsoftonline.com/*', 'https://*.msauth.net/*', 'https://*.msftauth.net/*'] },
      (details, callback) => {
        const headers = { ...(details.requestHeaders || {}) };
        headers['User-Agent'] = CHROME_LOGIN_UA;
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'sec-ch-ua' || key.toLowerCase() === 'sec-ch-ua-full-version-list') {
            headers[key] = '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"';
          }
        }
        callback({ requestHeaders: headers });
      }
    );
  } catch {
    // ignore if listener already attached
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
      if (win && !win.isDestroyed()) {
        try { win.close(); } catch {}
      }
    };

    const win = new BrowserWindow({
      width: 600,
      height: 740,
      minWidth: 460,
      minHeight: 560,
      resizable: true,
      autoHideMenuBar: true,
      backgroundColor: '#1b1b1b',
      title: `Frost Launcher — Microsoft Sign In (Profile #${PROFILE_ID})`,
      webPreferences: {
        partition: MS_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.setMenu(null);
    win.webContents.setUserAgent(CHROME_LOGIN_UA);

    const checkRedirectUrl = (rawUrl) => {
      if (!rawUrl || !rawUrl.startsWith(redirectPrefix)) return false;
      try {
        const parsed = new URL(rawUrl);
        const code = parsed.searchParams.get('code');
        const err = parsed.searchParams.get('error');
        const errDesc = parsed.searchParams.get('error_description');
        if (code) {
          finish(resolve, code);
          return true;
        }
        if (err) {
          finish(reject, new Error(errDesc || err || 'Microsoft sign-in denied'));
          return true;
        }
      } catch {
        // ignore parse errors
      }
      return false;
    };

    // Defensive CSS so <head>/<script>/<style>/<title> can never display as raw text on Microsoft login pages
    const injectHideRawTagsCss = () => {
      if (win.isDestroyed()) return;
      void win.webContents
        .insertCSS(
          'head, head *, script, style, title, meta, link, noscript, template { display: none !important; visibility: hidden !important; }'
        )
        .catch(() => {});
    };

    win.webContents.on('dom-ready', injectHideRawTagsCss);
    win.webContents.on('did-finish-load', () => {
      injectHideRawTagsCss();
      checkRedirectUrl(win.webContents.getURL());
    });
    win.webContents.on('will-redirect', (event, url) => {
      if (checkRedirectUrl(url)) event.preventDefault();
    });
    win.webContents.on('did-redirect-navigation', (_event, url) => {
      checkRedirectUrl(url);
    });
    win.webContents.on('did-navigate', (_event, url) => {
      checkRedirectUrl(url);
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) {
        if (
          url.includes('login.live.com') ||
          url.includes('login.microsoftonline.com') ||
          url.includes('account.live.com')
        ) {
          void win.loadURL(url);
        } else {
          void shell.openExternal(url);
        }
      }
      return { action: 'deny' };
    });
    win.on('closed', () => {
      if (!settled) {
        settled = true;
        reject(new Error('Microsoftログインウィンドウが閉じられました'));
      }
    });

    void win.loadURL(authUrl);
  });
}

async function runInteractiveMsLogin(forceSelectAccount) {
  const authManager = new Auth('select_account');
  const redirectPrefix = authManager.token.redirect || 'https://login.live.com/oauth20_desktop.srf';
  const authUrl = authManager.createLink();

  let code;
  try {
    code = await acquireMsAuthCode(authUrl, redirectPrefix, Boolean(forceSelectAccount));
  } catch (err) {
    if (isSilentAuthError(err)) {
      code = await acquireMsAuthCode(authUrl, redirectPrefix, true);
    } else {
      throw err;
    }
  }

  let xboxManager;
  try {
    xboxManager = await authManager.login(code);
  } catch (err) {
    if (isSilentAuthError(err)) {
      const retryCode = await acquireMsAuthCode(authUrl, redirectPrefix, true);
      xboxManager = await authManager.login(retryCode);
    } else {
      throw err;
    }
  }

  const token = await xboxManager.getMinecraft();
  const mclcAuth = token.mclc();
  savedMsAuth = mclcAuth;

  const refreshToken =
    typeof xboxManager.save === 'function' ? xboxManager.save() : null;

  saveMsRecord({
    profileId: PROFILE_ID,
    username: token.profile.name,
    uuid: token.profile.id,
    savedRefresh: refreshToken,
    updatedAt: Date.now(),
  });

  return {
    ok: true,
    username: token.profile.name,
    uuid: token.profile.id,
    profileId: PROFILE_ID,
  };
}

// IPC: Profile info & multi-window spawning (isolated MS accounts for Friends testing)
ipcMain.handle('frost:get-profile-id', async () => PROFILE_ID);

ipcMain.handle('frost:open-new-profile-window', async () => {
  try {
    const profilesRoot = path.join(getDataRoot(), 'profiles');
    fs.mkdirSync(profilesRoot, { recursive: true });
    let nextId = 2;
    const existing = new Set(fs.readdirSync(profilesRoot));
    while (existing.has(String(nextId)) || String(nextId) === PROFILE_ID) {
      nextId++;
    }
    const profileStr = String(nextId);
    const args = process.argv.slice(1).filter((a) => !a.startsWith('--frost-profile='));
    args.push(`--frost-profile=${profileStr}`);

    const child = spawn(process.execPath, args, {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return { ok: true, profileId: profileStr };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// IPC: Microsoft Auth — Silent restore with safe fallback + interactive login
ipcMain.handle('frost:restore-microsoft', async () => {
  const saved = readSavedMsRecord();
  if (!saved || !saved.savedRefresh) {
    // First run for this profile: return quietly so no error popup appears
    return {
      ok: false,
      needsInteractive: true,
      code: 'NO_SESSION',
      profileId: PROFILE_ID,
    };
  }

  try {
    const authManager = new Auth('none');
    const xboxManager = await authManager.refresh(saved.savedRefresh);
    const token = await xboxManager.getMinecraft();
    savedMsAuth = token.mclc();
    saveMsRecord({
      profileId: PROFILE_ID,
      username: token.profile.name,
      uuid: token.profile.id,
      savedRefresh: typeof xboxManager.save === 'function' ? xboxManager.save() : saved.savedRefresh,
      updatedAt: Date.now(),
    });
    return {
      ok: true,
      username: token.profile.name,
      uuid: token.profile.id,
      profileId: PROFILE_ID,
    };
  } catch (err) {
    // Specifically catch Silent authentication / XboxLive.signin offline_access errors
    if (isSilentAuthError(err)) {
      clearMsRecord();
      return {
        ok: false,
        needsInteractive: true,
        code: 'INTERACTION_REQUIRED',
        error:
          'このプロファイルは初回サインイン、または「XboxLive.signin offline_access」権限の再承認が必要です。下の「Microsoftでログイン」ボタンを押してください。',
        profileId: PROFILE_ID,
      };
    }
    return {
      ok: false,
      needsInteractive: true,
      code: 'REFRESH_FAILED',
      error: err.message || 'セッション復元に失敗しました',
      profileId: PROFILE_ID,
    };
  }
});

ipcMain.handle('frost:login-microsoft', async (_e, forceSelectAccount) => {
  try {
    return await runInteractiveMsLogin(Boolean(forceSelectAccount));
  } catch (err) {
    const rawMsg = String(err && err.message ? err.message : '');
    if (isSilentAuthError(err)) {
      return {
        ok: false,
        needsInteractive: true,
        code: 'INTERACTION_REQUIRED',
        error:
          'Microsoftサインインの権限承認（XboxLive.signin / offline_access）が必要です。「別アカウントでログイン」からブラウザ画面で承認を完了してください。',
      };
    }
    return {
      ok: false,
      error: rawMsg || 'Microsoftログインがキャンセルされました',
    };
  }
});

ipcMain.handle('frost:logout-microsoft', async () => {
  clearMsRecord();
  await clearMsPartitionStorage();
  return { ok: true };
});

// IPC: Official Minecraft Owned Capes (requires active Microsoft session token)
async function fetchRemoteImageAsDataUrl(url) {
  if (!url) return '';
  try {
    const r = await nodeHttpsRequest(url, { method: 'GET' }, null, 6000);
    if (!r.ok || !r.buffer || r.buffer.length === 0) return '';
    return `data:image/png;base64,${r.buffer.toString('base64')}`;
  } catch {
    return '';
  }
}

ipcMain.handle('frost:get-owned-capes', async (_e, payload) => {
  const mcid = String(payload?.mcid || '').trim();
  const capes = [];
  let activeCapeId = null;
  let authed = false;
  let profileName = '';
  let profileError = '';

  if (savedMsAuth && savedMsAuth.access_token) {
    try {
      const r = await nodeHttpsRequest(
        'https://api.minecraftservices.com/minecraft/profile',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${savedMsAuth.access_token}` },
        },
        null,
        8000
      );
      if (r.ok && r.buffer) {
        const data = JSON.parse(r.buffer.toString('utf8'));
        profileName = String(data.name || '');
        const matchesRequested = !mcid || !profileName || profileName.toLowerCase() === mcid.toLowerCase();
        if (matchesRequested && Array.isArray(data.capes)) {
          authed = true;
          const fetched = await Promise.allSettled(
            data.capes.map(async (c) => {
              const id = String(c.id || '');
              const url = String(c.url || '');
              const state = String(c.state || 'INACTIVE').toUpperCase();
              const alias = String(c.alias || 'Minecraft Cape');
              if (state === 'ACTIVE') activeCapeId = id;
              const dataUrl = await fetchRemoteImageAsDataUrl(url);
              return {
                id,
                name: alias,
                state,
                url,
                dataUrl: dataUrl || url,
                source: 'mojang',
              };
            })
          );
          for (const item of fetched) {
            if (item.status === 'fulfilled' && item.value && item.value.url) {
              capes.push(item.value);
            }
          }
        }
      } else {
        profileError = `HTTP ${r.status || 0}`;
      }
    } catch (err) {
      profileError = err?.message || 'profile fetch failed';
    }
  }

  // Merge OptiFine cape if available for the requested username
  const targetName = mcid || profileName;
  if (targetName && /^[a-zA-Z0-9_]{3,16}$/.test(targetName)) {
    try {
      const ofUrl = `http://s.optifine.net/capes/${encodeURIComponent(targetName)}.png`;
      const ofRes = await nodeHttpsRequest(ofUrl, { method: 'GET' }, null, 5000);
      if (ofRes.ok && ofRes.buffer && ofRes.buffer.length > 64) {
        capes.push({
          id: `optifine:${targetName}`,
          name: 'OptiFine Cape',
          state: 'INACTIVE',
          url: ofUrl,
          dataUrl: `data:image/png;base64,${ofRes.buffer.toString('base64')}`,
          source: 'optifine',
        });
      }
    } catch {
      // ignore missing OptiFine cape
    }
  }

  return {
    ok: capes.length > 0 || authed,
    authed,
    profileName,
    activeCapeId,
    capes,
    error: profileError || undefined,
  };
});

ipcMain.handle('frost:set-active-cape', async (_e, payload) => {
  const capeId = payload?.capeId ? String(payload.capeId) : null;
  if (!savedMsAuth || !savedMsAuth.access_token) {
    return { ok: false, error: 'Microsoftログイン済みアカウントが必要です' };
  }
  if (capeId && capeId.startsWith('optifine:')) {
    return { ok: true, localOnly: true };
  }
  try {
    const endpoint = 'https://api.minecraftservices.com/minecraft/profile/capes/active';
    const r = capeId
      ? await nodeHttpsRequest(
          endpoint,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${savedMsAuth.access_token}`,
              'Content-Type': 'application/json',
            },
          },
          JSON.stringify({ capeId }),
          8000
        )
      : await nodeHttpsRequest(
          endpoint,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${savedMsAuth.access_token}` },
          },
          null,
          8000
        );
    if (r.ok || r.status === 200 || r.status === 204) {
      return { ok: true };
    }
    return { ok: false, error: `ケープ変更に失敗しました (HTTP ${r.status || 0})` };
  } catch (err) {
    return { ok: false, error: err?.message || 'ケープ変更リクエストに失敗しました' };
  }
});

// IPC: Java detection & folders & external links
ipcMain.handle('frost:detect-java', async () => {
  return { paths: findInstalledJavaPaths() };
});

ipcMain.handle('frost:open-folder', async (_e, instanceId, subFolder) => {
  const base = getInstanceDir(instanceId);
  const target = subFolder ? safeJoin(base, safeSegment(subFolder)) : base;
  fs.mkdirSync(target, { recursive: true });
  await shell.openPath(target);
});

ipcMain.handle('frost:open-external-url', async (_e, url) => {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      await shell.openExternal(parsed.toString());
    }
  } catch {
    // ignore invalid URLs
  }
});

let miniVideoWindow = null;
ipcMain.handle('frost:open-video-window', async (_e, videoId) => {
  const safeId = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(safeId)) {
    return { ok: false, error: '無効な動画IDです' };
  }
  try {
    if (miniVideoWindow && !miniVideoWindow.isDestroyed()) {
      miniVideoWindow.loadURL(`https://www.youtube.com/watch?v=${safeId}`);
      miniVideoWindow.show();
      miniVideoWindow.focus();
      return { ok: true };
    }
    miniVideoWindow = new BrowserWindow({
      width: 900,
      height: 540,
      minWidth: 480,
      minHeight: 300,
      backgroundColor: '#0a0d13',
      title: 'YouTube Player - Frostlauncher',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    miniVideoWindow.setMenuBarVisibility(false);
    miniVideoWindow.webContents.setWindowOpenHandler(({ url }) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === 'https:') void shell.openExternal(parsed.toString());
      } catch {
        // ignore
      }
      return { action: 'deny' };
    });
    miniVideoWindow.on('closed', () => {
      miniVideoWindow = null;
    });
    await miniVideoWindow.loadURL(`https://www.youtube.com/watch?v=${safeId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// IPC: Mod install & disk management
ipcMain.handle('frost:install-mod', async (_e, payload) => {
  try {
    const instDir = getInstanceDir(payload.instanceId);
    const pType = String(payload.projectType || 'mod').toLowerCase();
    const folderName =
      pType === 'resourcepack'
        ? 'resourcepacks'
        : pType === 'shader'
        ? 'shaderpacks'
        : pType === 'datapack'
        ? 'datapacks'
        : 'mods';
    const targetDir = path.join(instDir, folderName);
    fs.mkdirSync(targetDir, { recursive: true });
    if (payload.replaceFilename) {
      try {
        const oldPath = safeJoin(targetDir, path.basename(payload.replaceFilename));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {}
    }
    if (payload.directUrl && payload.filename) {
      const destPath = safeJoin(targetDir, path.basename(payload.filename));
      sendLog(payload.instanceId, 'FROST', 'Install', `Downloading (${folderName}): ${payload.filename}`);
      await downloadFileWithRedirects(payload.directUrl, destPath);
      return {
        ok: true,
        installed: [
          {
            name: payload.filename,
            slug: payload.slug || payload.filename,
            filename: path.basename(payload.filename),
            isDependency: false,
          },
        ],
      };
    }
    const loaderForApi =
      folderName === 'mods' ? payload.loader : 'vanilla';
    const installed = await modrinth.resolveAndDownloadMod(
      targetDir,
      payload.slug || payload.projectId,
      payload.mcVersion,
      loaderForApi,
      folderName === 'mods' && Boolean(payload.autoDeps),
      new Set(),
      false,
      (lvl, src, msg) => sendLog(payload.instanceId, lvl, src, msg)
    );
    return { ok: true, installed };
  } catch (err) {
    return { ok: false, installed: [], error: err.message };
  }
});

ipcMain.handle('frost:download-instance-files', async (_e, payload) => {
  const base = getInstanceDir(payload.instanceId);
  const files = Array.isArray(payload.files) ? payload.files : [];
  let downloaded = 0;
  let skipped = 0;
  const failed = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const rel = String(f.relativePath || f.filename || '').replace(/^\/+/, '');
      const dest = safeJoin(base, rel);
      sendProgress({
        instanceId: payload.instanceId,
        done: i,
        total: files.length,
        current: f.filename || rel,
        ok: downloaded,
        failed: failed.length,
      });
      if (!f.overwrite && fs.existsSync(dest)) {
        skipped++;
        continue;
      }
      await downloadFileWithRedirects(f.url, dest);
      downloaded++;
    } catch (err) {
      failed.push({ relativePath: f.relativePath || '', error: err.message });
    }
  }
  sendProgress({
    instanceId: payload.instanceId,
    done: files.length,
    total: files.length,
    current: 'Complete',
    ok: downloaded,
    failed: failed.length,
  });
  return { ok: failed.length === 0, downloaded, skipped, failed };
});

ipcMain.handle('frost:write-local-mod-files', async (_e, payload) => {
  const base = getInstanceDir(payload.instanceId);
  let written = 0;
  try {
    for (const f of payload.files || []) {
      const dest = safeJoin(base, String(f.relativePath || '').replace(/^\/+/, ''));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(f.dataBase64 || '', 'base64'));
      written++;
    }
    return { ok: true, written };
  } catch (err) {
    return { ok: false, written, error: err.message };
  }
});

ipcMain.handle('frost:remove-mod-file', async (_e, payload) => {
  const modsDir = path.join(getInstanceDir(payload.instanceId), 'mods');
  let removed = 0;
  const targets = [];
  if (payload.filename) targets.push(path.basename(payload.filename));
  if (payload.relativePath) targets.push(path.basename(payload.relativePath));
  for (const name of targets) {
    for (const candidate of [name, `${name}.disabled`]) {
      try {
        const p = safeJoin(modsDir, candidate);
        if (fs.existsSync(p)) {
          fs.unlinkSync(p);
          removed++;
        }
      } catch {}
    }
  }
  return { ok: true, removed };
});

ipcMain.handle('frost:toggle-mod-file', async (_e, payload) => {
  const modsDir = path.join(getInstanceDir(payload.instanceId), 'mods');
  const baseName = path.basename(payload.filename || payload.relativePath || '').replace(/\.disabled$/, '');
  if (!baseName) return { ok: false };
  const enabledPath = safeJoin(modsDir, baseName);
  const disabledPath = safeJoin(modsDir, `${baseName}.disabled`);
  if (payload.enabled && fs.existsSync(disabledPath)) {
    fs.renameSync(disabledPath, enabledPath);
    return { ok: true, filename: baseName };
  }
  if (!payload.enabled && fs.existsSync(enabledPath)) {
    fs.renameSync(enabledPath, disabledPath);
    return { ok: true, filename: `${baseName}.disabled` };
  }
  return { ok: true, filename: payload.enabled ? baseName : `${baseName}.disabled` };
});

function getDirSizeBytes(dirPath, maxFiles = 250) {
  let total = 0;
  let seen = 0;
  const walk = (p) => {
    if (seen >= maxFiles) return;
    let items;
    try {
      items = fs.readdirSync(p, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (seen >= maxFiles) return;
      const full = path.join(p, item.name);
      try {
        if (item.isDirectory()) {
          walk(full);
        } else if (item.isFile()) {
          seen++;
          total += fs.statSync(full).size;
        }
      } catch {}
    }
  };
  walk(dirPath);
  return total;
}

function listDirFiles(dir, opts = {}) {
  const {
    includeDirs = false,
    extractIcons = false,
    extractModIcons = false,
    iconCandidates = ['pack.png', 'icon.png'],
  } = opts;
  fs.mkdirSync(dir, { recursive: true });
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() || (includeDirs && d.isDirectory()))
    .map((d) => {
      const full = path.join(dir, d.name);
      const isDirectory = d.isDirectory();
      const sizeBytes = isDirectory ? getDirSizeBytes(full, 120) : fs.statSync(full).size;
      const entry = {
        filename: d.name,
        sizeBytes,
        enabled: !d.name.endsWith('.disabled'),
        isDirectory,
      };
      if (extractModIcons && !isDirectory) {
        const iconDataUrl = extractModJarIconDataUrl(full);
        if (iconDataUrl) entry.iconDataUrl = iconDataUrl;
      } else if (extractIcons) {
        const iconDataUrl = extractPackIconDataUrl(full, isDirectory, iconCandidates);
        if (iconDataUrl) entry.iconDataUrl = iconDataUrl;
      }
      return entry;
    });
}

ipcMain.handle('frost:list-disk-mods', async (_e, instanceId) => {
  const modsDir = path.join(getInstanceDir(instanceId), 'mods');
  return { ok: true, modsDir, files: listDirFiles(modsDir, { extractModIcons: true }) };
});

ipcMain.handle('frost:scan-instance', async (_e, instanceId) => {
  const rootDir = getInstanceDir(instanceId);
  const screenshotsDir = path.join(rootDir, 'screenshots');
  const savesDir = path.join(rootDir, 'saves');
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(savesDir, { recursive: true });

  const worlds = fs
    .readdirSync(savesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const full = path.join(savesDir, d.name);
      const st = fs.statSync(full);
      const iconDataUrl = extractPackIconDataUrl(full, true, ['icon.png']);
      const nbt = readLevelDatMeta(full);
      return {
        name: d.name,
        levelName: nbt.levelName || d.name,
        allowCommands: nbt.allowCommands,
        gameType: nbt.gameType,
        hardcore: nbt.hardcore,
        sizeBytes: getDirSizeBytes(full, 180) || st.size,
        lastModified: st.mtime.toISOString(),
        iconDataUrl,
      };
    });

  const screenshots = fs
    .readdirSync(screenshotsDir, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(png|jpe?g|webp)$/i.test(d.name))
    .slice(0, 40)
    .map((d) => {
      const full = path.join(screenshotsDir, d.name);
      const st = fs.statSync(full);
      const mime = /\.jpe?g$/i.test(d.name) ? 'image/jpeg' : 'image/png';
      return {
        name: d.name,
        sizeBytes: st.size,
        dataUrl: `data:${mime};base64,${fs.readFileSync(full).toString('base64')}`,
        createdAt: st.mtime.toISOString(),
      };
    });

  return {
    ok: true,
    rootDir,
    mods: listDirFiles(path.join(rootDir, 'mods'), { extractModIcons: true }),
    resourcePacks: listDirFiles(path.join(rootDir, 'resourcepacks'), {
      includeDirs: true,
      extractIcons: true,
      iconCandidates: ['pack.png', 'icon.png'],
    }),
    shaderPacks: listDirFiles(path.join(rootDir, 'shaderpacks'), {
      includeDirs: true,
      extractIcons: true,
      iconCandidates: ['pack.png', 'icon.png'],
    }),
    worlds,
    screenshots,
  };
});

ipcMain.handle('frost:toggle-pack-file', async (_e, payload) => {
  const allowed = new Set(['mods', 'resourcepacks', 'shaderpacks']);
  if (!allowed.has(payload.folder)) return { ok: false };
  const dir = path.join(getInstanceDir(payload.instanceId), payload.folder);
  const clean = path.basename(payload.filename || '').replace(/\.disabled$/, '');
  const onPath = safeJoin(dir, clean);
  const offPath = safeJoin(dir, `${clean}.disabled`);
  if (payload.enabled && fs.existsSync(offPath)) fs.renameSync(offPath, onPath);
  if (!payload.enabled && fs.existsSync(onPath)) fs.renameSync(onPath, offPath);
  return { ok: true, filename: payload.enabled ? clean : `${clean}.disabled` };
});

ipcMain.handle('frost:remove-pack-file', async (_e, payload) => {
  const allowed = new Set(['mods', 'resourcepacks', 'shaderpacks', 'saves']);
  if (!allowed.has(payload.folder)) return { ok: false };
  const target = safeJoin(
    getInstanceDir(payload.instanceId),
    payload.folder,
    path.basename(payload.filename || '')
  );
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
  return { ok: true };
});

ipcMain.handle('frost:duplicate-instance', async (_e, payload) => {
  try {
    const src = getInstanceDir(payload.sourceInstanceId);
    const dst = getInstanceDir(payload.targetInstanceId);
    fs.cpSync(src, dst, { recursive: true, force: true });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Rename the actual instance folder on disk to match the user-chosen instance name
ipcMain.handle('frost:rename-instance-folder', async (_e, payload) => {
  try {
    const instanceId = String(payload?.instanceId || '');
    const desiredName = String(payload?.name || '').trim();
    if (!instanceId || !desiredName) return { ok: false, error: '不正なパラメータです' };

    const instancesRoot = path.join(getDataRoot(), 'instances');
    fs.mkdirSync(instancesRoot, { recursive: true });
    const map = readInstanceFolderMap();
    const currentFolder = resolveInstanceFolderName(instanceId);
    const baseTarget = sanitizeFolderName(desiredName, instanceId);

    if (currentFolder === baseTarget) {
      map[instanceId] = baseTarget;
      writeInstanceFolderMap(map);
      return { ok: true, folderName: baseTarget };
    }

    let finalName = baseTarget;
    let suffix = 2;
    while (
      fs.existsSync(safeJoin(instancesRoot, finalName)) &&
      finalName.toLowerCase() !== currentFolder.toLowerCase()
    ) {
      finalName = `${baseTarget}-${suffix++}`;
    }

    const oldPath = safeJoin(instancesRoot, currentFolder);
    const newPath = safeJoin(instancesRoot, finalName);
    if (fs.existsSync(oldPath)) {
      fs.renameSync(oldPath, newPath);
    }
    map[instanceId] = finalName;
    writeInstanceFolderMap(map);
    return { ok: true, folderName: finalName, path: newPath };
  } catch (err) {
    return { ok: false, error: err?.message || 'フォルダ名変更に失敗しました' };
  }
});

// Actually delete the instance directory on disk (fixes leftover folders!)
ipcMain.handle('frost:delete-instance', async (_e, instanceId) => {
  try {
    const id = String(instanceId || '');
    if (!id) return { ok: false, error: '不正なインスタンスIDです' };
    const instancesRoot = path.join(getDataRoot(), 'instances');
    const folder = resolveInstanceFolderName(id);
    const targetPath = safeJoin(instancesRoot, folder);
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
    // Also clean legacy folder named by raw instanceId if different
    const legacyPath = safeJoin(instancesRoot, safeSegment(id));
    if (legacyPath !== targetPath && fs.existsSync(legacyPath)) {
      fs.rmSync(legacyPath, { recursive: true, force: true });
    }
    const map = readInstanceFolderMap();
    if (id in map) {
      delete map[id];
      writeInstanceFolderMap(map);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'インスタンスフォルダ削除に失敗しました' };
  }
});

// World NBT patch (Cheats ON/OFF, GameMode), Duplicate, and Open Folder
ipcMain.handle('frost:update-world-nbt', async (_e, payload) => {
  try {
    const worldDir = safeJoin(
      getInstanceDir(payload.instanceId),
      'saves',
      path.basename(String(payload.worldName || ''))
    );
    const res = patchLevelDatMeta(worldDir, {
      allowCommands: payload.allowCommands,
      gameType: payload.gameType,
      hardcore: payload.hardcore,
    });
    return res;
  } catch (err) {
    return { ok: false, error: err?.message || 'level.dat の更新に失敗しました' };
  }
});

ipcMain.handle('frost:duplicate-world', async (_e, payload) => {
  try {
    const savesDir = path.join(getInstanceDir(payload.instanceId), 'saves');
    const srcName = path.basename(String(payload.worldName || ''));
    const srcDir = safeJoin(savesDir, srcName);
    if (!fs.existsSync(srcDir)) return { ok: false, error: '元ワールドが見つかりません' };
    const baseName = sanitizeFolderName(payload.newName || `${srcName}_copy`, `${srcName}_copy`);
    let finalName = baseName;
    let n = 2;
    while (fs.existsSync(safeJoin(savesDir, finalName))) {
      finalName = `${baseName}-${n++}`;
    }
    fs.cpSync(srcDir, safeJoin(savesDir, finalName), { recursive: true, force: true });
    return { ok: true, worldName: finalName };
  } catch (err) {
    return { ok: false, error: err?.message || 'ワールド複製に失敗しました' };
  }
});

ipcMain.handle('frost:open-world-folder', async (_e, payload) => {
  try {
    const worldDir = safeJoin(
      getInstanceDir(payload.instanceId),
      'saves',
      path.basename(String(payload.worldName || ''))
    );
    if (fs.existsSync(worldDir)) {
      await shell.openPath(worldDir);
      return { ok: true };
    }
    return { ok: false, error: 'ワールドフォルダが見つかりません' };
  } catch (err) {
    return { ok: false, error: err?.message || 'フォルダを開けませんでした' };
  }
});

// Create Windows Desktop Shortcut (.lnk) / macOS .command / Linux .desktop for direct Minecraft launch (Prism-style)
ipcMain.handle('frost:create-shortcut', async (_e, payload) => {
  try {
    const instanceId = String(payload?.instanceId || '').trim();
    const instanceName = String(payload?.instanceName || instanceId).trim();
    const worldName = payload?.worldName ? String(payload.worldName).trim() : '';
    if (!instanceId) return { ok: false, error: 'インスタンスIDが不正です' };

    const desktopDir = app.getPath('desktop');
    const baseLabel = worldName ? `${instanceName} - ${worldName}` : instanceName;
    const safeLabel = sanitizeFolderName(baseLabel, 'Frostlauncher-Game');
    const argsList = [`--launch=${instanceId}`];
    if (worldName) argsList.push(`--world=${worldName}`);

    if (process.platform === 'win32') {
      const lnkPath = path.join(desktopDir, `${safeLabel}.lnk`);
      const ok = shell.writeShortcutLink(lnkPath, 'create', {
        target: process.execPath,
        args: argsList.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' '),
        cwd: path.dirname(process.execPath),
        description: `Frostlauncher で ${baseLabel} を直接起動`,
        icon: process.execPath,
        iconIndex: 0,
      });
      if (!ok) return { ok: false, error: 'ショートカット (.lnk) の作成に失敗しました' };
      return { ok: true, path: lnkPath };
    }

    if (process.platform === 'darwin') {
      const cmdPath = path.join(desktopDir, `${safeLabel}.command`);
      const quotedArgs = argsList.map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(' ');
      fs.writeFileSync(cmdPath, `#!/bin/bash\n"${process.execPath}" ${quotedArgs} &\n`, { mode: 0o755 });
      return { ok: true, path: cmdPath };
    }

    const desktopPath = path.join(desktopDir, `${safeLabel}.desktop`);
    const execLine = `"${process.execPath}" ${argsList.map((a) => `"${a}"`).join(' ')}`;
    fs.writeFileSync(
      desktopPath,
      `[Desktop Entry]\nType=Application\nName=${baseLabel}\nExec=${execLine}\nTerminal=false\nCategories=Game;\n`,
      { mode: 0o755 }
    );
    return { ok: true, path: desktopPath };
  } catch (err) {
    return { ok: false, error: err?.message || 'ショートカット作成に失敗しました' };
  }
});

ipcMain.handle('frost:save-screenshot', async (_e, payload) => {
  try {
    const dir = path.join(getInstanceDir(payload.instanceId), 'screenshots');
    fs.mkdirSync(dir, { recursive: true });
    const filePath = safeJoin(dir, path.basename(payload.filename || `shot-${Date.now()}.png`));
    const base64 = String(payload.dataUrl || '').replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:list-screenshots', async (_e, instanceId) => {
  const dir = path.join(getInstanceDir(instanceId), 'screenshots');
  fs.mkdirSync(dir, { recursive: true });
  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(png|jpe?g|webp)$/i.test(d.name))
    .map((d) => {
      const full = path.join(dir, d.name);
      const st = fs.statSync(full);
      return {
        name: d.name,
        sizeBytes: st.size,
        dataUrl: `data:image/png;base64,${fs.readFileSync(full).toString('base64')}`,
        createdAt: st.mtime.toISOString(),
      };
    });
  return { ok: true, dir, files };
});

function getReplayDirForFormat(instanceId, format) {
  const base = getInstanceDir(instanceId);
  return format === 'replaymod'
    ? path.join(base, 'replay_recordings')
    : path.join(base, 'flashback', 'replays');
}

function readReplayMetadataFromZip(fullPath, format) {
  const meta = {
    name: path.basename(fullPath, path.extname(fullPath)),
    durationMs: undefined,
    mcVersion: undefined,
    serverIp: undefined,
    totalTicks: undefined,
    thumbnailDataUrl: undefined,
    entriesCount: 0,
  };
  try {
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(fullPath);
    const entries = zip.getEntries();
    meta.entriesCount = entries.length;

    const metaEntry = entries.find((e) =>
      /(^|\/)(metadata|metaData)\.json$/i.test(e.entryName)
    );
    if (metaEntry) {
      const json = JSON.parse(metaEntry.getData().toString('utf8'));
      if (typeof json.name === 'string' && json.name.trim()) meta.name = json.name.trim();
      if (typeof json.duration === 'number') {
        meta.durationMs = json.duration;
      } else if (typeof json.duration_ms === 'number') {
        meta.durationMs = json.duration_ms;
      } else if (typeof json.total_ticks === 'number') {
        meta.totalTicks = json.total_ticks;
        meta.durationMs = Math.round(json.total_ticks * 50);
      } else if (typeof json.totalTicks === 'number') {
        meta.totalTicks = json.totalTicks;
        meta.durationMs = Math.round(json.totalTicks * 50);
      }
      if (typeof json.mcversion === 'string') meta.mcVersion = json.mcversion;
      else if (typeof json.version_string === 'string') meta.mcVersion = json.version_string;
      else if (typeof json.mc_version === 'string') meta.mcVersion = json.mc_version;
      if (typeof json.serverName === 'string' && json.serverName) meta.serverIp = json.serverName;
      else if (typeof json.server === 'string' && json.server) meta.serverIp = json.server;
    }

    const thumbEntry = entries.find((e) =>
      /(^|\/)(icon|thumb|thumbnail|preview)\.(png|jpe?g|webp)$/i.test(e.entryName) &&
      e.header.size > 0 &&
      e.header.size < 2 * 1024 * 1024
    );
    if (thumbEntry) {
      const ext = path.extname(thumbEntry.entryName).toLowerCase().replace('.', '');
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      meta.thumbnailDataUrl = `data:image/${mime};base64,${thumbEntry.getData().toString('base64')}`;
    }
  } catch {
    // Fallback to filename/stat metadata if zip unreadable or adm-zip unavailable
  }
  return meta;
}

ipcMain.handle('frost:list-flashback-replays', async (_e, instanceId) => {
  try {
    const flashbackDir = getReplayDirForFormat(instanceId, 'flashback');
    const replayModDir = getReplayDirForFormat(instanceId, 'replaymod');
    const results = [];
    for (const [dir, format] of [
      [flashbackDir, 'flashback'],
      [replayModDir, 'replaymod'],
    ]) {
      if (!fs.existsSync(dir)) continue;
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        if (!item.isFile()) continue;
        if (!/\.(zip|mcpr)$/i.test(item.name)) continue;
        const full = path.join(dir, item.name);
        const st = fs.statSync(full);
        const meta = readReplayMetadataFromZip(full, format);
        results.push({
          id: `${format}:${item.name}`,
          fileName: item.name,
          format,
          sizeBytes: st.size,
          modifiedAt: st.mtime.toISOString(),
          ...meta,
        });
      }
    }
    results.sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt));
    return { ok: true, dir: flashbackDir, replays: results };
  } catch (err) {
    return { ok: false, error: err.message, replays: [] };
  }
});

ipcMain.handle('frost:open-flashback-folder', async (_e, instanceId) => {
  try {
    const dir = getReplayDirForFormat(instanceId, 'flashback');
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return { ok: true, dir };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:import-flashback-replay', async (_e, instanceId) => {
  try {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Flashback / ReplayMod リプレイを読み込む',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Minecraft Replay', extensions: ['zip', 'mcpr'] }],
    });
    if (res.canceled || !res.filePaths.length) return { ok: true, imported: 0 };
    const destDir = getReplayDirForFormat(instanceId, 'flashback');
    fs.mkdirSync(destDir, { recursive: true });
    let imported = 0;
    for (const src of res.filePaths) {
      const base = path.basename(src);
      if (!/\.(zip|mcpr)$/i.test(base)) continue;
      const target = safeJoin(destDir, base);
      fs.copyFileSync(src, target);
      imported++;
    }
    return { ok: true, imported };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:delete-flashback-replay', async (_e, payload) => {
  try {
    const dir = getReplayDirForFormat(payload.instanceId, payload.format);
    const cleanName = path.basename(String(payload.fileName || ''));
    if (!cleanName || !/\.(zip|mcpr)$/i.test(cleanName)) {
      return { ok: false, error: 'Invalid replay filename' };
    }
    const target = safeJoin(dir, cleanName);
    const resolvedDir = path.resolve(dir);
    const resolvedTarget = path.resolve(target);
    if (!resolvedTarget.startsWith(resolvedDir + path.sep)) {
      return { ok: false, error: 'Invalid path' };
    }
    if (fs.existsSync(resolvedTarget)) {
      fs.unlinkSync(resolvedTarget);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:fetch-skin', async (_e, mcid) => {
  try {
    const clean = String(mcid || '').trim().replace(/[^a-zA-Z0-9_]/g, '');
    if (!clean) return { ok: false, error: 'Invalid MCID' };
    const mojang = await fetchJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(clean)}`);
    const sessionData = await fetchJson(
      `https://sessionserver.mojang.com/session/minecraft/profile/${encodeURIComponent(mojang.id)}`
    );
    const prop = (sessionData.properties || []).find((p) => p.name === 'textures');
    if (!prop) return { ok: false, error: 'No texture data' };
    const decoded = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8'));
    const skinUrl = decoded.textures?.SKIN?.url;
    const capeUrl = decoded.textures?.CAPE?.url;
    const skinModel = decoded.textures?.SKIN?.metadata?.model === 'slim' ? 'slim' : 'classic';
    const skinDataUrl = skinUrl ? await fetchDataUrl(skinUrl) : undefined;
    const capeDataUrl = capeUrl ? await fetchDataUrl(capeUrl) : undefined;
    return {
      ok: true,
      name: mojang.name,
      uuid: mojang.id,
      skinDataUrl,
      skinModel,
      capeDataUrl,
      capeName: capeUrl ? 'Mojang Cape' : undefined,
      availableCapes: capeDataUrl
        ? [{ name: 'Mojang Cape', dataUrl: capeDataUrl, url: capeUrl, source: 'mojang' }]
        : [],
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Skin fetch failed' };
  }
});

// IPC: Discord Rich Presence
ipcMain.handle('frost:get-discord-status', () => discord.getStatus());
ipcMain.on('frost:update-discord', (_e, payload) => {
  if (!payload || !payload.config) return;
  discord.updateConfig({
    enabled: Boolean(payload.config.enabled),
    clientId: String(payload.config.clientId || ''),
    appName: payload.config.appName || 'Frostlauncher',
    customState: payload.config.customState,
  });
  if (!payload.config.enabled) {
    return;
  }
  discord.setActivity({
    details: payload.details,
    state: payload.state,
    startTimestamp: payload.startTimestamp,
    appName: payload.config.appName || 'Frostlauncher',
    showElapsedTime: payload.config.showElapsedTime !== false,
  });
});

// IPC: Minecraft launch — enforces valid Microsoft token (with clear guidance on silent failure)
ipcMain.handle('frost:launch', async (_e, payload) => {
  try {
    const instanceDir = getInstanceDir(payload.instanceId);

    // Save instance metadata on disk so instances can always be recovered across updates
    try {
      fs.writeFileSync(
        path.join(instanceDir, 'instance.json'),
        JSON.stringify(
          {
            id: payload.instanceId,
            name: payload.name || payload.instanceId,
            mcVersion: payload.mcVersion,
            loader: payload.loader || 'vanilla',
            loaderVersion: payload.loaderVersion || 'latest',
            lastPlayed: new Date().toISOString(),
          },
          null,
          2
        ),
        'utf8'
      );
    } catch {
      // ignore metadata write errors
    }

    // Save Frostmod F12 overlay config if present
    if (payload.clientModeConfig) {
      const frostmodPayload = {
        fpsBoostProfile: payload.clientModeConfig.fpsBoostProfile || 'balanced',
        appearancePreserving: true,
        dynamicFps: true,
        entityCullingHint: true,
        smartParticles: true,
        noHurtCam: false,
        lowFire: true,
        fullbright: false,
        toggleSprint: true,
        hudFps: true,
        hudCps: false,
        hudKeystrokes: false,
        hudPing: true,
        hudCoords: false,
        hudArmor: false,
        frostchatNotifications: Boolean(payload.clientModeConfig.inGameChatOverlay ?? true),
        frostchatSound: false,
        uiRadius: 12,
        uiOpacity: 235,
        mcVersion: payload.mcVersion,
        loader: payload.loader,
        updatedAt: new Date().toISOString(),
      };
      fs.mkdirSync(path.join(instanceDir, 'config'), { recursive: true });
      const frostmodJson = JSON.stringify(frostmodPayload, null, 2);
      fs.writeFileSync(path.join(instanceDir, 'config', 'frostmod.json'), frostmodJson, 'utf8');

      // Apply safe appearance-preserving options.txt tuning without lowering graphics/render distance
      if (payload.clientModeConfig.fpsBoostProfile && payload.clientModeConfig.fpsBoostProfile !== 'off') {
        try {
          const optPath = path.join(instanceDir, 'options.txt');
          const existing = fs.existsSync(optPath) ? fs.readFileSync(optPath, 'utf8') : '';
          const lines = existing.split(/\r?\n/).filter(Boolean);
          const map = new Map();
          for (const line of lines) {
            const idx = line.indexOf(':');
            if (idx > 0) map.set(line.slice(0, idx), line.slice(idx + 1));
          }
          if (!map.has('maxFps')) map.set('maxFps', '260');
          if (!map.has('enableVsync')) map.set('enableVsync', 'false');
          if (!map.has('simulationDistance')) {
            map.set(
              'simulationDistance',
              payload.clientModeConfig.fpsBoostProfile === 'low_spec'
                ? '6'
                : payload.clientModeConfig.fpsBoostProfile === 'high_spec'
                ? '12'
                : '8'
            );
          }
          if (!map.has('entityDistanceScaling')) {
            map.set(
              'entityDistanceScaling',
              payload.clientModeConfig.fpsBoostProfile === 'low_spec' ? '0.85' : '1.0'
            );
          }
          const out = Array.from(map.entries())
            .map(([k, v]) => `${k}:${v}`)
            .join('\n') + '\n';
          fs.writeFileSync(optPath, out, 'utf8');
        } catch {
          // ignore options.txt write errors
        }
      }
    }

    if (payload.preLaunchCommand) exec(payload.preLaunchCommand);

    let authorization = savedMsAuth;
    if (!authorization) {
      // Try quiet refresh from THIS profile's stored refresh token first
      const saved = readSavedMsRecord();
      if (saved && saved.savedRefresh) {
        try {
          const authManager = new Auth('none');
          const xbox = await authManager.refresh(saved.savedRefresh);
          const token = await xbox.getMinecraft();
          authorization = token.mclc();
          savedMsAuth = authorization;
        } catch (err) {
          if (isSilentAuthError(err)) {
            clearMsRecord();
            return {
              ok: false,
              error:
                'Microsoft認証の有効期限が切れているか、初回承認が必要です。「Microsoftログイン」からサインインしてください。',
            };
          }
        }
      }
    }

    if (!authorization) {
      return {
        ok: false,
        error:
          'Microsoftアカウントが未認証です。右上のログインボタンからサインインしてください（別アカウントのテストは「別アカウント用ウィンドウ」を使用してください）。',
      };
    }

    let customVersionId = null;
    if (payload.loader && String(payload.loader).toLowerCase() !== 'vanilla') {
      try {
        customVersionId = await ensureModLoaderProfile(
          instanceDir,
          payload.mcVersion,
          payload.loader,
          payload.loaderVersion,
          payload.instanceId
        );
      } catch (loaderErr) {
        sendLog(
          payload.instanceId,
          'ERROR',
          'Loader',
          `ローダー準備に失敗しました: ${loaderErr.message || loaderErr}`
        );
      }
    }

    const safeMaxRam = Math.max(1024, Math.min(32768, Number(payload.maxRamMb) || 4096));
    const safeMinRam = Math.max(512, Math.min(safeMaxRam, Number(payload.minRamMb) || 1024));
    // Strip duplicate -Xmx / -Xms / -XX:+AlwaysPreTouch so JVM memory limits don't conflict or stall low-RAM PCs
    const sanitizedArgs = String(payload.jvmArgs || '')
      .split(/\s+/)
      .filter((arg) => arg && !/^-Xm[xs]/i.test(arg));

    const safeDisplayName = String(payload.name || payload.mcVersion || 'Minecraft').slice(0, 64);
    discord.setActivity({
      details: `${safeDisplayName} をプレイ中`,
      state: `${payload.loader || 'vanilla'} ${payload.mcVersion}`,
      startTimestamp: Date.now(),
      appName: 'Frostlauncher',
    });

    const launcher = new Client();
    const opts = {
      authorization,
      root: instanceDir,
      overrides: {
        gameDirectory: instanceDir,
      },
      version: customVersionId
        ? { number: payload.mcVersion, type: 'release', custom: customVersionId }
        : { number: payload.mcVersion, type: 'release' },
      memory: { max: safeMaxRam + 'M', min: safeMinRam + 'M' },
      window: {
        width: payload.windowWidth || 1280,
        height: payload.windowHeight || 720,
        fullscreen: Boolean(payload.fullscreen),
      },
      customArgs: sanitizedArgs,
      quickPlay: payload.worldName
        ? { type: 'singleplayer', identifier: payload.worldName }
        : payload.serverAddress
          ? { type: 'multiplayer', identifier: payload.serverAddress }
          : undefined,
    };

    if (payload.javaPath && fs.existsSync(payload.javaPath)) {
      opts.javaPath = payload.javaPath;
    } else {
      const neededMajor = getRequiredJavaMajor(payload.mcVersion);
      const resolvedJava = await ensureManagedJava(neededMajor, payload.instanceId);
      if (resolvedJava) {
        opts.javaPath = resolvedJava;
      }
    }

    launcher.on('debug', (e) => sendLog(payload.instanceId, 'INFO', 'MCLC', String(e)));
    launcher.on('data', (e) => sendLog(payload.instanceId, 'INFO', 'Minecraft', String(e).trim()));
    launcher.on('close', (code) => {
      runningProcess = null;
      if (payload.postExitCommand) exec(payload.postExitCommand);
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.webContents.send('frost:exit', { instanceId: payload.instanceId, code });
      }
      discord.setActivity({
        details: 'ロビーで待機中',
        state: 'Frostlauncher',
        startTimestamp: discord.getLauncherStartTimestamp(),
      });
    });

    runningProcess = await launcher.launch(opts);
    // Reduce launcher CPU/GPU contention while Minecraft is running
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      (payload.minimizeOnPlay !== false || payload.closeLauncherOnPlay)
    ) {
      mainWindow.minimize();
    }
    return { ok: true };
  } catch (err) {
    sendLog(payload.instanceId, 'ERROR', 'Launcher', err.message || 'Launch failed');
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:stop', async () => {
  if (runningProcess) {
    try { runningProcess.kill('SIGTERM'); } catch {}
    runningProcess = null;
  }
  return { ok: true };
});

ipcMain.handle('frost:force-kill', async () => {
  if (runningProcess && runningProcess.pid) {
    const pid = runningProcess.pid;
    if (process.platform === 'win32') {
      await new Promise((resolve) => exec('taskkill /PID ' + pid + ' /T /F', () => resolve()));
    } else {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
    runningProcess = null;
  }
  return { ok: true };
});

// --- Native ntfy.sh Relay & Crypto Config Store (avoids Electron file:// Origin: null 40399 block) ---
const ntfyStreams = new Map();

function getCryptoConfigDir() {
  const dir = path.join(getProfileDir(), 'config');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function parseKeysProperties(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    out[trimmed.slice(0, eq).trim().toLowerCase()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function serializeKeysProperties(map) {
  const lines = ['# Frostlauncher trusted peer public keys (anti-spoofing)'];
  for (const [uuid, pubKey] of Object.entries(map || {})) {
    if (/^[a-z0-9-]+$/i.test(uuid) && pubKey) {
      lines.push(`${uuid.toLowerCase()}=${pubKey}`);
    }
  }
  return lines.join('\n') + '\n';
}

function nodeHttpsRequest(urlStr, opts = {}, bodyBuf = null, timeoutMs = 8000, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 4) return reject(new Error('Too many redirects'));
    const parsed = new URL(urlStr);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: opts.method || 'GET',
        headers: {
          'User-Agent': 'FrostLauncher/2.3',
          ...(opts.headers || {}),
          ...(bodyBuf ? { 'Content-Length': bodyBuf.length } : {}),
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(nodeHttpsRequest(nextUrl, { method: 'GET', headers: {} }, null, timeoutMs, redirects + 1));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode || 0,
            buffer: Buffer.concat(chunks),
            headers: res.headers,
          });
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

ipcMain.handle('frost:load-crypto-store', async () => {
  try {
    const dir = getCryptoConfigDir();
    const idFile = path.join(dir, 'identity.key');
    const keysFile = path.join(dir, 'keys.properties');
    const identityKey = fs.existsSync(idFile) ? JSON.parse(fs.readFileSync(idFile, 'utf8')) : null;
    const trustedKeys = fs.existsSync(keysFile)
      ? parseKeysProperties(fs.readFileSync(keysFile, 'utf8'))
      : {};
    return { ok: true, identityKey, trustedKeys, configDir: dir };
  } catch (err) {
    return { ok: false, identityKey: null, trustedKeys: {}, error: err.message };
  }
});

ipcMain.handle('frost:save-identity-key', async (_e, record) => {
  try {
    const idFile = path.join(getCryptoConfigDir(), 'identity.key');
    fs.writeFileSync(idFile, JSON.stringify(record, null, 2), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:save-trusted-keys', async (_e, keysMap) => {
  try {
    const keysFile = path.join(getCryptoConfigDir(), 'keys.properties');
    fs.writeFileSync(keysFile, serializeKeysProperties(keysMap), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

function resolveAllowedRelayBase(rawBase) {
  const candidate = String(rawBase || 'https://ntfy.sh').replace(/\/+$/, '');
  return RELAY_ALLOWED_BASES.has(candidate) ? candidate : 'https://ntfy.sh';
}

ipcMain.handle('frost:fetch-binary', async (_e, payload) => {
  try {
    const urlStr = String(payload?.url || '');
    if (!BINARY_FETCH_ALLOWED_PREFIXES.some((prefix) => urlStr.startsWith(prefix))) {
      return { ok: false, error: 'URL not allowed' };
    }
    const r = await nodeHttpsRequest(urlStr, { method: 'GET' }, null, 45000);
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    if (r.buffer.length > MAX_BINARY_FETCH_BYTES) {
      return { ok: false, error: 'File too large' };
    }
    return { ok: true, base64: r.buffer.toString('base64'), sizeBytes: r.buffer.length };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:ntfy-publish', async (_e, payload) => {
  try {
    const base = resolveAllowedRelayBase(payload?.base);
    const topic = String(payload?.topic || '');
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(topic)) {
      return { ok: false, status: 400, error: 'Invalid topic' };
    }
    const isBin = Boolean(payload?.isBinaryBase64);
    const bodyBuf = isBin
      ? Buffer.from(String(payload?.body || ''), 'base64')
      : Buffer.from(String(payload?.body || ''), 'utf8');
    const safeName = String(payload?.filename || 'attachment.enc').replace(/[^a-zA-Z0-9._-]/g, '_');
    const headers = isBin
      ? {
          'Content-Type': 'application/octet-stream',
          Filename: safeName,
        }
      : {
          'Content-Type': 'text/plain; charset=utf-8',
        };
    let r = await nodeHttpsRequest(
      `${base}/${encodeURIComponent(topic)}`,
      { method: isBin ? 'PUT' : 'POST', headers },
      bodyBuf,
      isBin ? 15000 : 8000
    );
    if (!r.ok && r.status >= 500) {
      await new Promise((res) => setTimeout(res, 700));
      r = await nodeHttpsRequest(
        `${base}/${encodeURIComponent(topic)}`,
        { method: isBin ? 'PUT' : 'POST', headers },
        bodyBuf,
        isBin ? 15000 : 8000
      );
    }
    return {
      ok: r.ok,
      status: r.status,
      text: r.buffer.toString('utf8'),
    };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
});

ipcMain.handle('frost:ntfy-poll', async (_e, payload) => {
  try {
    const base = resolveAllowedRelayBase(payload?.base);
    const topic = String(payload?.topic || '');
    const since = String(payload?.since || '12h');
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(topic) || !/^[a-zA-Z0-9]{1,12}$/.test(since)) {
      return { ok: false, status: 400, text: '' };
    }
    const r = await nodeHttpsRequest(
      `${base}/${encodeURIComponent(topic)}/json?poll=1&since=${encodeURIComponent(since)}`,
      { method: 'GET' },
      null,
      8000
    );
    return {
      ok: r.ok,
      status: r.status,
      text: r.buffer.toString('utf8'),
    };
  } catch (err) {
    return { ok: false, status: 0, text: '', error: err.message };
  }
});

ipcMain.handle('frost:ntfy-fetch-file', async (_e, payload) => {
  try {
    const urlStr = String(payload?.url || '');
    const allowed =
      urlStr.startsWith('https://ntfy.sh/file/') ||
      urlStr.startsWith('https://ntfy.adminforge.de/file/');
    if (!allowed) {
      return { ok: false, error: 'Invalid attachment URL' };
    }
    const r = await nodeHttpsRequest(urlStr, { method: 'GET' }, null, 15000);
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    return { ok: true, base64: r.buffer.toString('base64') };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('frost:ntfy-subscribe', async (_e, payload) => {
  const base = resolveAllowedRelayBase(payload?.base);
  const subId = String(payload?.subId || '');
  const topic = String(payload?.topic || '');
  const since = String(payload?.since || '12h');
  if (!subId || !/^[a-zA-Z0-9_-]{4,80}$/.test(topic) || !/^[a-zA-Z0-9]{1,12}$/.test(since)) {
    return { ok: false };
  }

  const prev = ntfyStreams.get(subId);
  if (prev) {
    prev.closed = true;
    try { prev.req?.destroy(); } catch {}
    if (prev.timer) clearTimeout(prev.timer);
    ntfyStreams.delete(subId);
  }

  const entry = { closed: false, req: null, timer: null };
  ntfyStreams.set(subId, entry);

  const connect = (activeSince) => {
    if (entry.closed) return;
    let buf = '';
    const req = https.get(
      `${base}/${encodeURIComponent(topic)}/sse?since=${encodeURIComponent(activeSince)}`,
      { headers: { 'User-Agent': 'FrostLauncher/2.4', Accept: 'text/event-stream' } },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          const backoffMs = res.statusCode === 429 ? 60000 : 8000;
          if (!entry.closed) {
            entry.timer = setTimeout(() => connect('2m'), backoffMs);
          }
          return;
        }
        res.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const raw of lines) {
            const line = raw.trim();
            if (line.startsWith('data:')) {
              const data = line.slice(5).trim();
              if (data && mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('frost:ntfy-event', { subId, topic, data });
              }
            }
          }
        });
        res.on('end', () => {
          if (!entry.closed) {
            entry.timer = setTimeout(() => connect('2m'), 4000);
          }
        });
      }
    );
    req.on('error', () => {
      if (!entry.closed) {
        entry.timer = setTimeout(() => connect('2m'), 6000);
      }
    });
    entry.req = req;
  };

  connect(since);
  return { ok: true };
});

ipcMain.handle('frost:ntfy-unsubscribe', async (_e, subId) => {
  const entry = ntfyStreams.get(String(subId || ''));
  if (entry) {
    entry.closed = true;
    if (entry.timer) clearTimeout(entry.timer);
    try { entry.req?.destroy(); } catch {}
    ntfyStreams.delete(String(subId || ''));
  }
  return { ok: true };
});

// Zero-key CurseForge lookup via api.cfwidget.com directly in Electron main process (no server dependency!)
const CF_POPULAR_BY_SECTION = {
  'mc-mods': [
    'jei',
    'create',
    'journeymap',
    'xaeros-minimap',
    'appleskin',
    'waystones',
    'mouse-tweaks',
    'sodium',
    'irisshaders',
    'litematica',
    'jade',
    'sophisticated-backpacks',
    'farmers-delight',
    'botania',
    'mekanism',
    'applied-energistics-2',
    'biomes-o-plenty',
    'the-twilight-forest',
    'curios',
    'cloth-config',
    'fabric-api',
    'geckolib',
    'embeddium',
    'entityculling',
    'ferritecore',
    'sound-physics-remastered',
    'simple-voice-chat',
    'xaeros-world-map',
  ],
  modpacks: [
    'all-the-mods-10',
    'all-the-mods-9',
    'rlcraft',
    'better-mc-forge-bmc4',
    'prominence-2-hasturian-era',
    'dawncraft',
    'fabulously-optimized',
    'vault-hunters-third-edition',
    'skyfactory-4',
    'stoneblock-3',
    'pixelmon-modpack',
    'enigmatica-9',
  ],
  shaders: [
    'complementary-reimagined',
    'complementary-unbound',
    'bsl-shaders',
    'sildurs-vibrant-shaders',
    'photon-shader',
    'solas-shader',
    'rethinking-voxels',
    'makeup-ultra-fast-shaders',
  ],
  'texture-packs': [
    'faithful-32x',
    'fresh-animations',
    'stay-true',
    'bare-bones',
    'xalis-enhanced-vanilla',
    'mizunos-16-craft',
    'low-on-fire',
    'whimscape',
  ],
  worlds: [
    'oneblock-original',
    'skyblock',
    'parkour-spiral',
    'creeper-farm',
    'diversity-3',
    'captive-minecraft',
  ],
};

ipcMain.handle('frost:cf-search', async (_e, payload) => {
  try {
    const q = String(payload?.q || '').trim().slice(0, 80);
    const projectType = String(payload?.projectType || 'mod');
    const cfSection =
      projectType === 'modpack'
        ? 'modpacks'
        : projectType === 'resourcepack'
          ? 'texture-packs'
          : projectType === 'shader'
            ? 'shaders'
            : projectType === 'world'
              ? 'worlds'
              : 'mc-mods';

    const pool = CF_POPULAR_BY_SECTION[cfSection] || CF_POPULAR_BY_SECTION['mc-mods'];
    const qLower = q.toLowerCase();
    const slugCandidates = q
      ? Array.from(
          new Set([
            qLower.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
            ...pool.filter((s) => s.includes(qLower) || s.replace(/-/g, ' ').includes(qLower)),
          ])
        )
          .filter(Boolean)
          .slice(0, 18)
      : pool.slice(0, 20);

    const results = await Promise.allSettled(
      slugCandidates.map(async (slug) => {
        const r = await nodeHttpsRequest(
          `https://api.cfwidget.com/minecraft/${cfSection}/${encodeURIComponent(slug)}`,
          { method: 'GET' },
          null,
          6500
        );
        if (!r.ok) return null;
        const d = JSON.parse(r.buffer.toString('utf8'));
        if (!d.id || !d.title) return null;
        return {
          project_id: `cf-${d.id}`,
          slug,
          title: d.title,
          description: d.summary || 'CurseForge project',
          downloads: d.downloads?.total || 0,
          follows: 0,
          icon_url: d.thumbnail || undefined,
          author: d.members?.[0]?.username || 'CurseForge',
          categories: [projectType],
          versions: Object.keys(d.versions || {}).slice(0, 5),
          project_type: projectType,
          source: 'curseforge',
          websiteUrl:
            d.urls?.curseforge || `https://www.curseforge.com/minecraft/${cfSection}/${slug}`,
          downloadUrl: d.download?.url || undefined,
          latestFileName: d.download?.name || undefined,
        };
      })
    );

    const hits = results
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter(Boolean);
    return { ok: true, hits };
  } catch (err) {
    return { ok: false, hits: [], error: err.message };
  }
});

// Screen share source picker state (avoids hardcoding sources[0] and loopback audio crashes)
let pendingScreenSourceId = null;
let pendingScreenWithAudio = false;

ipcMain.handle('frost:list-screen-sources', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: false,
    });
    return {
      ok: true,
      sources: sources.map((s) => ({
        id: s.id,
        name: s.name || (s.id.startsWith('screen:') ? '画面全体' : 'ウィンドウ'),
        kind: s.id.startsWith('screen:') ? 'screen' : 'window',
        thumbnailDataUrl: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : '',
      })),
    };
  } catch (err) {
    return { ok: false, sources: [], error: err?.message || '画面一覧の取得に失敗しました' };
  }
});

ipcMain.handle('frost:set-screen-source', async (_e, payload) => {
  pendingScreenSourceId = payload?.sourceId ? String(payload.sourceId) : null;
  pendingScreenWithAudio = Boolean(payload?.withAudio);
  return { ok: true };
});

function installMediaPermissions(ses) {
  if (!ses) return;
  const allowed = new Set([
    'media',
    'audioCapture',
    'microphone',
    'display-capture',
    'notifications',
    'clipboard-read',
    'clipboard-sanitized-write',
  ]);
  ses.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    if (allowed.has(permission)) {
      if (permission === 'media' && details && Array.isArray(details.mediaTypes)) {
        const onlyAudioOrVideo = details.mediaTypes.every((t) => t === 'audio' || t === 'video');
        return callback(onlyAudioOrVideo);
      }
      return callback(true);
    }
    callback(false);
  });
  ses.setPermissionCheckHandler((_webContents, permission) => {
    return allowed.has(permission);
  });
  if (typeof ses.setDisplayMediaRequestHandler === 'function' && !ses.__frostDisplayHandler) {
    ses.__frostDisplayHandler = true;
    ses.setDisplayMediaRequestHandler(async (request, callback) => {
      const requestedId = pendingScreenSourceId;
      const wantAudio = Boolean(pendingScreenWithAudio || request?.audioRequested);
      pendingScreenSourceId = null;
      pendingScreenWithAudio = false;
      try {
        const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
        if (!sources.length) {
          callback({});
          return;
        }
        const chosen =
          (requestedId && sources.find((s) => s.id === requestedId)) || sources[0];
        if (wantAudio && pendingAudioSupported() && request?.audioRequested !== false) {
          callback({ video: chosen, audio: 'loopback' });
        } else {
          callback({ video: chosen });
        }
      } catch {
        callback({});
      }
    });
  }
}

function pendingAudioSupported() {
  return process.platform === 'win32';
}

function installYoutubeEmbedHeaders(ses) {
  if (!ses || ses.__frostYtHeadersInstalled) return;
  ses.__frostYtHeadersInstalled = true;
  try {
    ses.webRequest.onBeforeSendHeaders(
      {
        urls: [
          'https://*.youtube.com/*',
          'https://*.youtube-nocookie.com/*',
          'https://*.googlevideo.com/*',
          'https://*.ytimg.com/*',
        ],
      },
      (details, callback) => {
        const headers = { ...(details.requestHeaders || {}) };
        const isNoCookie = details.url.includes('youtube-nocookie.com');
        const targetOrigin = isNoCookie ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
        const targetReferer = `${targetOrigin}/`;
        let hasReferer = false;
        let hasOrigin = false;
        for (const k of Object.keys(headers)) {
          const lk = k.toLowerCase();
          if (lk === 'referer') {
            const val = String(headers[k] || '');
            if (!val || val.startsWith('file:') || val.startsWith('null')) {
              headers[k] = targetReferer;
            }
            hasReferer = true;
          }
          if (lk === 'origin') {
            const val = String(headers[k] || '');
            if (!val || val.startsWith('file:') || val === 'null') {
              headers[k] = targetOrigin;
            }
            hasOrigin = true;
          }
        }
        if (!hasReferer) {
          headers['Referer'] = targetReferer;
        }
        if (!hasOrigin && details.url.includes('youtube')) {
          headers['Origin'] = targetOrigin;
        }
        callback({ requestHeaders: headers });
      }
    );
  } catch {
    // ignore if listener already registered
  }
}

function createWindow() {
  const appPartition = `persist:frost-app-profile-${PROFILE_ID}`;
  const defaultSes = session.defaultSession;
  const appSes = session.fromPartition(appPartition);
  installMediaPermissions(defaultSes);
  installMediaPermissions(appSes);
  installYoutubeEmbedHeaders(defaultSes);
  installYoutubeEmbedHeaders(appSes);

  const iconCandidates =
    process.platform === 'win32'
      ? [
          path.join(process.resourcesPath || '', 'frost.ico'),
          path.join(__dirname, '..', 'dist', 'frost-icon.png'),
          path.join(__dirname, '..', 'build', 'icon.png'),
          path.join(__dirname, '..', 'public', 'frost-icon.png'),
        ]
      : [
          path.join(__dirname, '..', 'dist', 'frost-icon.png'),
          path.join(__dirname, '..', 'build', 'icon.png'),
          path.join(__dirname, '..', 'public', 'frost-icon.png'),
        ];
  const windowIcon = iconCandidates.find((p) => p && fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0a0d13',
    title: PROFILE_ID === '1' ? 'Frostlauncher' : `Frostlauncher [Profile #${PROFILE_ID}]`,
    icon: windowIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      partition: appPartition,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (/^https?:\/\//i.test(url)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[Frost] did-fail-load:', code, desc, url);
  });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[Frost] render-process-gone:', details);
  });
  mainWindow.webContents.on('before-input-event', (_e, input) => {
    if (
      input.key === 'F12' ||
      ((input.control || input.meta) && (input.shift || input.alt) && input.key.toLowerCase() === 'i')
    ) {
      mainWindow.webContents.toggleDevTools();
    }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    query: { profile: PROFILE_ID },
  });

  // Auto-launch instance if started via Desktop shortcut (--launch=<id> [--world=<name>])
  const launchArg = process.argv.find((a) => a.startsWith('--launch='));
  const worldArg = process.argv.find((a) => a.startsWith('--world='));
  if (launchArg) {
    const targetInstId = launchArg.slice('--launch='.length).trim();
    const targetWorld = worldArg ? worldArg.slice('--world='.length).trim() : '';
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('frost:auto-launch', {
            instanceId: targetInstId,
            worldName: targetWorld || undefined,
          });
        }
      }, 1200);
    });
  }
}

app.setName('Frostlauncher');
if (process.platform === 'win32') {
  app.setAppUserModelId('dev.frostlauncher.app');
}

app.whenReady().then(() => {
  createWindow();
  discord.init({
    configPath: path.join(getDataRoot(), 'discord-config.json'),
    onStatus: (statusPayload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('frost:discord-status', statusPayload);
      }
    },
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  for (const entry of ntfyStreams.values()) {
    entry.closed = true;
    if (entry.timer) clearTimeout(entry.timer);
    try { entry.req?.destroy(); } catch {}
  }
  ntfyStreams.clear();
  discord.destroy();
  if (process.platform !== 'darwin') app.quit();
});
