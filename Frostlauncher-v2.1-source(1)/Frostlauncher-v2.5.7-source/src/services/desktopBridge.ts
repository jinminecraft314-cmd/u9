import type { DiscordRpcConfig, Instance, ModLoader } from '../types/launcher';

export interface DownloadFileSpec {
  url: string;
  relativePath: string;
  filename?: string;
  overwrite?: boolean;
}

export interface DownloadProgressEvent {
  instanceId: string;
  done: number;
  total: number;
  current: string;
  ok: number;
  failed: number;
  error?: string;
}

export interface LocalFileSpec {
  relativePath: string;
  dataBase64: string;
}

export interface DiskModFile {
  filename: string;
  sizeBytes: number;
  enabled: boolean;
  isDirectory?: boolean;
  iconDataUrl?: string;
}

export interface FlashbackReplayEntry {
  id: string;
  fileName: string;
  format: 'flashback' | 'replaymod';
  sizeBytes: number;
  modifiedAt: string;
  name: string;
  durationMs?: number;
  mcVersion?: string;
  serverIp?: string;
  totalTicks?: number;
  thumbnailDataUrl?: string;
  entriesCount?: number;
}

export interface MicrosoftAuthResult {
  ok: boolean;
  username?: string;
  uuid?: string;
  profileId?: string;
  needsInteractive?: boolean;
  code?: string;
  error?: string;
}

export interface FrostDesktopAPI {
  isDesktop: true;
  launchInstance: (payload: {
    instanceId: string;
    name: string;
    mcVersion: string;
    loader: ModLoader;
    loaderVersion: string;
    minRamMb: number;
    maxRamMb: number;
    jvmArgs: string;
    javaPath: string;
    windowWidth: number;
    windowHeight: number;
    fullscreen: boolean;
    preLaunchCommand: string;
    postExitCommand: string;
    worldName?: string;
    serverAddress?: string;
    accountType: 'microsoft';
    username: string;
    minimizeOnPlay?: boolean;
    closeLauncherOnPlay?: boolean;
    clientDisplayName?: string;
    clientModeConfig?: Record<string, unknown>;
  }) => Promise<{ ok: boolean; error?: string }>;
  stopInstance: () => Promise<{ ok: boolean }>;
  forceKillInstance: () => Promise<{ ok: boolean }>;
  installModJar: (payload: {
    instanceId: string;
    slug: string;
    projectId: string;
    mcVersion: string;
    loader: ModLoader;
    autoDeps: boolean;
    directUrl?: string;
    filename?: string;
    replaceFilename?: string;
    projectType?: string;
  }) => Promise<{
    ok: boolean;
    installed: Array<{ name: string; slug: string; filename: string; isDependency: boolean }>;
    error?: string;
  }>;
  downloadInstanceFiles: (payload: {
    instanceId: string;
    files: DownloadFileSpec[];
  }) => Promise<{
    ok: boolean;
    downloaded: number;
    skipped: number;
    failed: Array<{ relativePath: string; error: string }>;
    error?: string;
  }>;
  writeLocalModFiles: (payload: {
    instanceId: string;
    files: LocalFileSpec[];
  }) => Promise<{ ok: boolean; written: number; error?: string }>;
  removeModFile: (payload: {
    instanceId: string;
    filename?: string;
    relativePath?: string;
    slug?: string;
  }) => Promise<{ ok: boolean; removed: number }>;
  toggleModFile: (payload: {
    instanceId: string;
    filename?: string;
    relativePath?: string;
    enabled: boolean;
  }) => Promise<{ ok: boolean; filename?: string }>;
  listDiskMods: (instanceId: string) => Promise<{
    ok: boolean;
    modsDir: string;
    files: DiskModFile[];
  }>;
  saveScreenshot: (payload: {
    instanceId: string;
    filename: string;
    dataUrl: string;
  }) => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  listScreenshots: (instanceId: string) => Promise<{
    ok: boolean;
    dir: string;
    files: Array<{ name: string; sizeBytes: number; dataUrl: string; createdAt: string }>;
  }>;
  listFlashbackReplays?: (instanceId: string) => Promise<{
    ok: boolean;
    dir?: string;
    replays: FlashbackReplayEntry[];
    error?: string;
  }>;
  openFlashbackFolder?: (instanceId: string) => Promise<{ ok: boolean; dir?: string; error?: string }>;
  importFlashbackReplay?: (instanceId: string) => Promise<{ ok: boolean; imported?: number; error?: string }>;
  deleteFlashbackReplay?: (payload: {
    instanceId: string;
    fileName: string;
    format: 'flashback' | 'replaymod';
  }) => Promise<{ ok: boolean; error?: string }>;
  duplicateInstance: (payload: {
    sourceInstanceId: string;
    targetInstanceId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  renameInstanceFolder?: (payload: {
    instanceId: string;
    name: string;
  }) => Promise<{ ok: boolean; folderName?: string; path?: string; error?: string }>;
  deleteInstance?: (instanceId: string) => Promise<{ ok: boolean; error?: string }>;
  updateWorldNbt?: (payload: {
    instanceId: string;
    worldName: string;
    allowCommands?: boolean;
    gameType?: number;
    hardcore?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  duplicateWorld?: (payload: {
    instanceId: string;
    worldName: string;
    newName?: string;
  }) => Promise<{ ok: boolean; worldName?: string; error?: string }>;
  openWorldFolder?: (payload: {
    instanceId: string;
    worldName: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  createShortcut?: (payload: {
    instanceId: string;
    instanceName: string;
    worldName?: string;
  }) => Promise<{ ok: boolean; path?: string; error?: string }>;
  onAutoLaunch?: (
    callback: (payload: { instanceId: string; worldName?: string }) => void
  ) => () => void;
  scanInstance: (instanceId: string) => Promise<{
    ok: boolean;
    rootDir: string;
    mods: DiskModFile[];
    resourcePacks: DiskModFile[];
    shaderPacks: DiskModFile[];
    worlds: Array<{
      name: string;
      levelName?: string;
      allowCommands?: boolean;
      gameType?: number;
      hardcore?: boolean;
      sizeBytes: number;
      lastModified: string;
      iconDataUrl?: string;
    }>;
    screenshots: Array<{ name: string; sizeBytes: number; dataUrl: string; createdAt: string }>;
  }>;
  togglePackFile: (payload: {
    instanceId: string;
    folder: 'mods' | 'resourcepacks' | 'shaderpacks';
    filename: string;
    enabled: boolean;
  }) => Promise<{ ok: boolean; filename?: string }>;
  removePackFile: (payload: {
    instanceId: string;
    folder: 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves';
    filename: string;
  }) => Promise<{ ok: boolean }>;
  fetchSkin: (mcid: string) => Promise<{
    ok: boolean;
    name?: string;
    uuid?: string;
    skinDataUrl?: string;
    skinModel?: 'classic' | 'slim';
    capeDataUrl?: string;
    capeName?: string;
    availableCapes?: Array<{ name: string; dataUrl: string; url: string; source: 'mojang' | 'optifine' }>;
    error?: string;
  }>;
  updateDiscordPresence: (payload: {
    config: DiscordRpcConfig;
    details: string;
    state: string;
    startTimestamp?: number;
  }) => void;
  getDiscordStatus?: () => Promise<DiscordRpcStatus>;
  loginMicrosoft: (forceSelectAccount?: boolean) => Promise<MicrosoftAuthResult>;
  restoreMicrosoft: () => Promise<MicrosoftAuthResult>;
  logoutMicrosoft: () => Promise<{ ok: boolean }>;
  openInstanceFolder: (instanceId: string, subFolder?: string) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
  openVideoWindow?: (videoId: string) => Promise<{ ok: boolean; error?: string }>;
  detectJava: () => Promise<{ paths: string[] }>;
  openNewProfileWindow?: () => Promise<{ ok: boolean; profileId?: string; error?: string }>;
  getProfileId?: () => Promise<string>;
  loadCryptoStore?: () => Promise<{
    ok: boolean;
    identityKey: {
      alg: 'X25519' | 'P-256';
      publicKeyB64: string;
      privateKeyJwk: JsonWebKey;
      createdAt: string;
    } | null;
    trustedKeys: Record<string, string>;
    configDir?: string;
    error?: string;
  }>;
  loadState?: () => Promise<{
    ok: boolean;
    state: Record<string, unknown> | null;
    filePath?: string;
    error?: string;
  }>;
  saveState?: (payload: Record<string, unknown>) => Promise<{
    ok: boolean;
    filePath?: string;
    error?: string;
  }>;
  discoverDiskInstances?: () => Promise<{
    ok: boolean;
    instances: Array<{
      id: string;
      name: string;
      mcVersion: string;
      loader: ModLoader;
      loaderVersion: string;
      lastPlayed: string;
      modsCount: number;
    }>;
    error?: string;
  }>;
  saveIdentityKey?: (record: {
    alg: 'X25519' | 'P-256';
    publicKeyB64: string;
    privateKeyJwk: JsonWebKey;
    createdAt: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  saveTrustedKeys?: (keysMap: Record<string, string>) => Promise<{ ok: boolean; error?: string }>;
  ntfyPublish?: (payload: {
    base?: string;
    topic: string;
    body: string;
    filename?: string;
    isBinaryBase64?: boolean;
  }) => Promise<{ ok: boolean; status: number; text?: string; error?: string }>;
  ntfyPoll?: (payload: {
    base?: string;
    topic: string;
    since: string;
  }) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
  ntfyFetchFile?: (url: string) => Promise<{ ok: boolean; base64?: string; error?: string }>;
  ntfySubscribe?: (payload: {
    base?: string;
    subId: string;
    topic: string;
    since: string;
  }) => Promise<{ ok: boolean }>;
  ntfyUnsubscribe?: (subId: string) => Promise<{ ok: boolean }>;
  fetchBinary?: (url: string) => Promise<{ ok: boolean; base64?: string; sizeBytes?: number; error?: string }>;
  onNtfyEvent?: (
    callback: (payload: { subId: string; topic: string; data: string }) => void
  ) => () => void;
  searchCurseForgeDirect?: (payload: {
    q: string;
    projectType: string;
  }) => Promise<{
    ok: boolean;
    hits: Array<{
      project_id: string;
      slug: string;
      title: string;
      description: string;
      downloads: number;
      follows: number;
      icon_url?: string;
      author: string;
      categories: string[];
      versions: string[];
      project_type: string;
      source: 'curseforge';
      websiteUrl?: string;
      downloadUrl?: string;
      latestFileName?: string;
    }>;
    error?: string;
  }>;
  getOwnedCapes?: (payload?: { mcid?: string }) => Promise<{
    ok: boolean;
    authed: boolean;
    profileName?: string;
    activeCapeId?: string | null;
    capes: Array<{
      id: string;
      name: string;
      state: string;
      url: string;
      dataUrl: string;
      source: 'mojang' | 'optifine';
    }>;
    error?: string;
  }>;
  setActiveCape?: (payload: { capeId: string | null }) => Promise<{
    ok: boolean;
    localOnly?: boolean;
    error?: string;
  }>;
  listScreenSources?: () => Promise<{
    ok: boolean;
    sources: Array<{
      id: string;
      name: string;
      kind: 'screen' | 'window';
      thumbnailDataUrl: string;
    }>;
    error?: string;
  }>;
  setScreenSource?: (payload: {
    sourceId: string | null;
    withAudio: boolean;
  }) => Promise<{ ok: boolean }>;
  onLog: (
    callback: (entry: {
      instanceId: string;
      level: 'INFO' | 'WARN' | 'ERROR' | 'FROST';
      source: string;
      message: string;
    }) => void
  ) => () => void;
  onDownloadProgress: (callback: (progress: DownloadProgressEvent) => void) => () => void;
  onInstanceExit: (callback: (payload: { instanceId: string; code: number | null }) => void) => () => void;
  onDiscordStatus?: (callback: (status: DiscordRpcStatus) => void) => () => void;
}

export interface DiscordRpcStatus {
  status: 'connected' | 'connecting' | 'waiting-discord' | 'no-client-id' | 'disabled' | string;
  connected: boolean;
  enabled: boolean;
  hasClientId: boolean;
  clientId: string;
  startTimestamp?: number;
}

declare global {
  interface Window {
    frostDesktop?: FrostDesktopAPI;
  }
}

export function getFrostDesktop(): FrostDesktopAPI | null {
  if (typeof window !== 'undefined' && window.frostDesktop?.isDesktop) {
    return window.frostDesktop;
  }
  return null;
}

export function syncDiscordPresence(
  config: DiscordRpcConfig,
  runningInstance?: Instance,
  startTimestamp?: number
): void {
  const api = getFrostDesktop();
  if (!api) return;
  const details = runningInstance
    ? config.showInstanceName
      ? `${runningInstance.name} をプレイ中`
      : 'Minecraft をプレイ中'
    : config.customState || 'ロビーで待機中';
  const state = runningInstance
    ? config.showVersionAndLoader
      ? `${runningInstance.loader} ${runningInstance.mcVersion}`
      : runningInstance.recentMode || 'プレイ中'
    : 'Frostlauncher';
  api.updateDiscordPresence({
    config,
    details,
    state,
    startTimestamp: config.showElapsedTime !== false ? startTimestamp : undefined,
  });
}
