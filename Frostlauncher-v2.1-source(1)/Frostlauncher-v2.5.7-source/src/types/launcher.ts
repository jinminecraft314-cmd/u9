export type ModLoader = 'fabric' | 'quilt' | 'neoforge' | 'forge' | 'vanilla';

export type NavSection =
  | 'home'
  | 'discover'
  | 'client'
  | 'servers'
  | 'social'
  | 'games'
  | 'worlds'
  | 'skins'
  | 'settings'
  | 'download'
  | 'instance';

export type ProjectType = 'mod' | 'modpack' | 'resourcepack' | 'shader' | 'datapack' | 'world';

export type LanguageCode =
  | 'ja'
  | 'en'
  | 'de-CH'
  | 'de-DE'
  | 'fr'
  | 'it'
  | 'pt-BR'
  | 'pl'
  | 'ru'
  | 'zh-TW'
  | 'zh-CN'
  | 'ko'
  | 'es-419'
  | 'es-ES'
  | 'zh'
  | 'es';

export type IconPreset =
  | 'cube'
  | 'dragon'
  | 'pan'
  | 'piston'
  | 'frost'
  | 'sword'
  | 'skin-blue'
  | 'skin-red'
  | 'skin-diamond'
  | 'grass';

export interface InstalledMod {
  id: string;
  slug: string;
  name: string;
  version: string;
  author: string;
  description: string;
  iconUrl?: string;
  enabled: boolean;
  isDependency?: boolean;
  requiredBy?: string[];
  projectType?: ProjectType;
  fileSizeKb?: number;
  downloadUrl?: string;
  relativePath?: string;
  filename?: string;
  source?: 'modrinth' | 'curseforge' | 'local';
  installedAt: string;
}

export interface WorldSave {
  id: string;
  name: string;
  mode: 'サバイバル' | 'クリエイティブ' | 'ハードコア' | 'アドベンチャー' | 'スペクテイター';
  lastPlayed: string;
  sizeMb: number;
  version: string;
  enabled?: boolean;
  allowCommands?: boolean;
  gameType?: number;
  hardcore?: boolean;
  iconPreset: 'grass' | 'cube' | 'sword' | 'dragon';
  iconDataUrl?: string;
}

export interface InstanceScreenshot {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
  sizeKb: number;
  diskPath?: string;
}

export interface InstanceJvmSettings {
  javaPath: string;
  minRamMb: number;
  maxRamMb: number;
  jvmArgs: string;
  jvmPreset: 'default' | 'aikars' | 'shenandoah' | 'zgc';
  windowWidth: number;
  windowHeight: number;
  fullscreen: boolean;
  preLaunchCommand: string;
  postExitCommand: string;
  closeLauncherOnPlay: boolean;
  quickServerAddress?: string;
}

export interface LaunchLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'FROST';
  source: string;
  message: string;
}

export interface Instance {
  id: string;
  name: string;
  group: string;
  mcVersion: string;
  loader: ModLoader;
  loaderVersion: string;
  iconPreset: IconPreset;
  customIconDataUrl?: string;
  lastPlayedLabel: string;
  lastPlayedTimestamp: number;
  playtimeMinutes: number;
  recentWorld?: string;
  recentMode?: string;
  autoInstallDeps: boolean;
  clientModeEnabled?: boolean;
  mods: InstalledMod[];
  resourcePacks?: InstalledMod[];
  shaderPacks?: InstalledMod[];
  worlds: WorldSave[];
  screenshots?: InstanceScreenshot[];
  settings: InstanceJvmSettings;
  logs: LaunchLogEntry[];
  pinned: boolean;
  discordCustomState?: string;
}

export interface MinecraftAccount {
  id: string;
  username: string;
  uuid: string;
  type: 'microsoft';
  skinColor: string;
  accentColor: string;
  cape: 'frost' | 'cobalt' | 'none';
  capeUrl?: string;
  capeName?: string;
  gradient?: [string, string];
  active: boolean;
}

export interface DiscordRpcConfig {
  enabled: boolean;
  clientId: string;
  appName: string;
  showInstanceName: boolean;
  showVersionAndLoader: boolean;
  showWorldOrServer: boolean;
  showElapsedTime: boolean;
  showDownloadButton: boolean;
  customState: string;
}

export interface AudioDeviceConfig {
  micDeviceId: string;
  speakerDeviceId: string;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  autoGainControl?: boolean;
  noiseGateEnabled?: boolean;
  noiseGateThreshold?: number; // 0..100
  highPassFilter?: boolean;
}

export interface FriendEntry {
  id: string;
  mcid: string;
  uuid?: string;
  isAi?: boolean;
  pubKey?: string;
  alg?: 'X25519' | 'P-256';
  gradient?: [string, string];
  nickname?: string;
  status: 'online' | 'playing' | 'idle' | 'offline';
  activity: string;
  serverName?: string;
  instanceName?: string;
  keyMismatch?: boolean;
  unreadCount?: number;
  addedAt: string;
}

export interface FriendRequest {
  id: string;
  direction: 'incoming' | 'outgoing';
  mcid: string;
  uuid: string;
  pubKey?: string;
  alg?: 'X25519' | 'P-256';
  gradient?: [string, string];
  createdAt: string;
}

export interface OnlinePeer {
  uuid: string;
  name: string;
  isAi?: boolean;
  pubKey: string;
  alg: 'X25519' | 'P-256';
  gradient?: [string, string];
  server?: string;
  instanceName?: string;
  lastSeenMs: number;
}

export interface ChatReaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  reactors?: string[];
}

export interface StickerEntry {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: 'image/png' | 'image/gif' | 'image/webp';
  createdAt: string;
}

export interface SoundboardEntry {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  createdAt: string;
}

export interface ShareCard {
  kind: 'instance' | 'mod' | 'world' | 'game_invite';
  title: string;
  subtitle: string;
  mcVersion?: string;
  loader?: ModLoader;
  slug?: string;
  iconUrl?: string;
  payload: Record<string, unknown>;
}

export interface RecommendedConfigPatch {
  instanceId?: string;
  summary: string;
  minRamMb?: number;
  maxRamMb?: number;
  jvmPreset?: 'default' | 'aikars' | 'shenandoah' | 'zgc';
  jvmArgs?: string;
  fpsBoostProfile?: FpsBoostProfile;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'video' | 'file';
  dataUrl: string;
  fromInstanceName?: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderMcid: string;
  senderUuid?: string;
  isSelf: boolean;
  content: string;
  timestamp: string;
  reactions: ChatReaction[];
  attachment?: ChatAttachment;
  sticker?: { id: string; name: string; dataUrl: string };
  youtubeId?: string;
  shareCard?: ShareCard;
  recommendedConfig?: RecommendedConfigPatch;
  encrypted?: boolean;
  keyWarning?: boolean;
  inviteInstanceName?: string;
}

export interface VcRoom {
  id: string;
  name: string;
  description: string;
  bitrateKbps: number;
  maxUsers: number;
}

export interface VcParticipant {
  peerId: string;
  uuid: string;
  name: string;
  muted: boolean;
  deafened?: boolean;
  speaking: boolean;
  connectionState: 'connecting' | 'connected' | 'disconnected' | 'failed';
  isSelf?: boolean;
}

export interface GroupMember {
  uuid: string;
  name: string;
}

export interface GroupEntry {
  id: string;
  name: string;
  creatorUuid: string;
  members: GroupMember[];
  unreadCount?: number;
  createdAt: string;
}

export interface IncomingCallInvite {
  id: string;
  roomId: string;
  callerUuid: string;
  callerName: string;
  isGroup?: boolean;
  groupName?: string;
  receivedAt: number;
}

export interface BlockedUser {
  uuid: string;
  name: string;
  blockedAt: string;
}

export interface ModrinthSearchHit {
  project_id: string;
  project_type: ProjectType;
  slug: string;
  author: string;
  title: string;
  description: string;
  categories: string[];
  display_categories: string[];
  versions: string[];
  downloads: number;
  follows: number;
  icon_url: string;
  date_modified: string;
  latest_version?: string;
  client_side?: string;
  server_side?: string;
  source?: 'modrinth' | 'curseforge';
  websiteUrl?: string;
}

export interface ModrinthDependency {
  version_id: string | null;
  project_id: string | null;
  file_name: string | null;
  dependency_type: 'required' | 'optional' | 'incompatible' | 'embedded';
}

export interface ModrinthVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
  dependencies: ModrinthDependency[];
  files: Array<{
    url: string;
    filename: string;
    primary: boolean;
    size: number;
  }>;
}

export interface ResolvedInstallPlan {
  instanceId: string;
  targetMod: InstalledMod;
  dependencies: InstalledMod[];
  alreadyInstalledSlugs: string[];
  sourceLabel: 'Modrinth API' | 'ローカル解決キャッシュ';
  warning?: string;
}

export interface SkinCapeOption {
  id?: string;
  name: string;
  url: string;
  source?: 'mojang' | 'optifine' | 'custom';
}

export interface SkinEntry {
  id: string;
  name: string;
  mcid?: string;
  style: 'classic' | 'slim';
  primaryColor: string;
  secondaryColor: string;
  eyeColor: string;
  cape: 'frost' | 'cobalt' | 'none';
  capeUrl?: string;
  capeDataUrl?: string;
  capeName?: string;
  capeEnabled?: boolean;
  availableCapes?: SkinCapeOption[];
  customDataUrl?: string;
  skinUrl?: string;
  active: boolean;
}

export interface ServerEntry {
  id: string;
  name: string;
  address: string;
  instanceId: string;
  notes?: string;
  totalPlaytimeSeconds: number;
  sessionCount: number;
  lastPlayedTimestamp?: number;
  iconDataUrl?: string;
  addedAt: string;
}

export type AccentThemeId =
  | 'frost'
  | 'aurora'
  | 'amethyst'
  | 'crimson'
  | 'amber'
  | 'rose'
  | 'mono'
  | 'custom';

export type SurfaceThemeId = 'obsidian' | 'midnight' | 'pitch' | 'slate' | 'snow' | 'ice-paper';

export type ThemeMode = 'dark' | 'light';

export interface ThemeConfig {
  mode: ThemeMode;
  accent: AccentThemeId;
  surface: SurfaceThemeId;
  customAccentHex?: string;
  customBgHex?: string;
  customSurfaceHex?: string;
}

export interface LayoutConfig {
  navPosition: 'top' | 'left' | 'right';
  cardDensity: 'compact' | 'normal' | 'spacious';
  gridColumns: 2 | 3 | 4;
  showHeroBanner: boolean;
  roundedStyle: 'sharp' | 'rounded' | 'pill';
}

export interface DateOverrideConfig {
  enabled: boolean;
  isoDate: string; // e.g. 2026-10-31T20:00
}

export type FpsBoostProfile = 'off' | 'balanced' | 'low_spec' | 'high_spec';

export interface ClientModuleState {
  id: string;
  enabled: boolean;
  x?: number; // % position in HUD preview
  y?: number;
  scale?: number;
}

export type AppMode = 'launcher' | 'client';

export interface ClientModeConfig {
  enabled: boolean;
  editionName: string;
  hotkey: string; // e.g. RightShift
  selectedVersion?: string;
  autoInstallPvpStack?: boolean;
  worldHostEnabled?: boolean;
  autoInstalledVersions?: Record<string, string>;
  fpsBoostProfile: FpsBoostProfile;
  inGameChatOverlay: boolean;
  inGameVcOverlay: boolean;
  oldPvp189Mode: boolean;
  crosshairStyle: 'dot' | 'cross' | 'circle' | 'chevron';
  crosshairColor: string;
  timeOverride: 'off' | 'day' | 'sunset' | 'night';
  weatherOverride: 'off' | 'clear' | 'rain';
  modules: Record<string, ClientModuleState>;
}
