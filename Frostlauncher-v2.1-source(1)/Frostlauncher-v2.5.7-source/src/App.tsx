import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Users } from 'lucide-react';
import {
  FROST_AI_FRIEND_NAME,
  FROST_AI_FRIEND_UUID,
  INITIAL_ACCOUNTS,
  INITIAL_AUDIO_DEVICES,
  INITIAL_CHAT_MESSAGES,
  INITIAL_DISCORD_RPC,
  INITIAL_FRIENDS,
  INITIAL_INSTANCES,
  INITIAL_SKINS,
  INITIAL_VC_ROOMS,
} from './data/initialInstances';
import { JVM_PRESETS } from './data/fpsBoostPacks';
import {
  applyThemeConfig,
  DEFAULT_LAYOUT_CONFIG,
  DEFAULT_THEME_CONFIG,
} from './data/themes';
import {
  DEFAULT_CLIENT_MODE_CONFIG,
  FPS_BOOST_PRESETS,
} from './data/clientModules';
import {
  resolveBestModpackVersion,
  resolveModWithDependencies,
} from './services/modrinth';
import {
  createProcessedMicHandle,
  type ProcessedMicHandle,
} from './services/micAudio';
import { apiUrl, isFileProtocol } from './services/apiBase';
import { generateLocalAiReply } from './services/localAi';
import { t } from './data/i18n';
import {
  exportInstanceMrpack,
  importModpackFromBuffer,
  type ImportedModpackResult,
} from './services/exportKit';
import { lookupMojangProfile } from './services/mojang';
import {
  bytesToBase64,
  checkKeyMismatch,
  decryptEnvelope,
  deriveMailboxTopic,
  encryptEnvelope,
  ensureOneTimeDmReset,
  fetchEncryptedAttachmentJson,
  fetchOnlinePeers,
  getDmClearedAtMs,
  getOrCreateIdentityKey,
  HEARTBEAT_INTERVAL_MS,
  pinTrustedKey,
  pollMailbox,
  publishEncryptedAttachment,
  publishHeartbeat,
  publishToNtfy,
  resizeImageToPng1024,
  setDmClearedAtMs,
  subscribeMailbox,
  type IdentityKeyRecord,
  type IncomingRelayEvent,
} from './services/ntfyDm';
import { RtcVcSession } from './services/rtcVc';
import {
  getFrostDesktop,
  syncDiscordPresence,
  type DiscordRpcStatus,
  type DownloadProgressEvent,
} from './services/desktopBridge';
import {
  applyOutputDevice,
  loadSoundConfig,
  playSound,
  playSoundboardPreset,
  setSoundConfig as persistSoundConfig,
  type SoundboardPreset,
  type SoundConfig,
} from './services/sounds';
import type {
  AudioDeviceConfig,
  BlockedUser,
  ChatMessage,
  ClientModeConfig,
  DateOverrideConfig,
  DiscordRpcConfig,
  FpsBoostProfile,
  FriendEntry,
  FriendRequest,
  GroupEntry,
  IconPreset,
  IncomingCallInvite,
  Instance,
  LanguageCode,
  LaunchLogEntry,
  LayoutConfig,
  MinecraftAccount,
  ModLoader,
  ModrinthSearchHit,
  ModrinthVersion,
  NavSection,
  OnlinePeer,
  RecommendedConfigPatch,
  ResolvedInstallPlan,
  ServerEntry,
  ShareCard,
  SkinEntry,
  SoundboardEntry,
  StickerEntry,
  ThemeConfig,
  VcParticipant,
  VcRoom,
} from './types/launcher';
import { TitleBar } from './components/TitleBar';
import { HomeView } from './components/HomeView';
import { DiscoverView } from './components/DiscoverView';
import { ServersView } from './components/ServersView';
import { InstanceDetailView } from './components/InstanceDetailView';
import { SocialHubView } from './components/SocialHubView';
import { SkinsView } from './components/SkinsView';
import {
  GamesView,
  type GameInviteSendPayload,
  type PendingGameInvite,
} from './components/GamesView';
import { WorldsView } from './components/WorldsView';
import { DownloadSiteView } from './components/DownloadSiteView';
import { SettingsView } from './components/SettingsView';
import {
  DependencyConfirmModal,
  LoginModal,
  ModpackModal,
  NewInstanceModal,
} from './components/Modals';

const STORAGE_KEY = 'frost-launcher-state-v4';

interface HistoryEntry {
  section: NavSection;
  instanceId?: string;
}

interface PersistedState {
  instances: Instance[];
  servers: ServerEntry[];
  accounts: MinecraftAccount[];
  discordRpc: DiscordRpcConfig;
  skins: SkinEntry[];
  vcRooms: VcRoom[];
  friends: FriendEntry[];
  friendRequests: FriendRequest[];
  chatMessages: ChatMessage[];
  stickers: StickerEntry[];
  audioDevices: AudioDeviceConfig;
  shareCurrentServer: boolean;
  persistDmHistory: boolean;
  theme: ThemeConfig;
  layout: LayoutConfig;
  language: LanguageCode;
  dateOverride: DateOverrideConfig;
  clientModeConfig: ClientModeConfig;
  groups?: GroupEntry[];
  blockedUsers?: BlockedUser[];
  soundboard?: SoundboardEntry[];
  vcPeerVolumes?: Record<string, number>;
}

const DEFAULT_DATE_OVERRIDE: DateOverrideConfig = {
  enabled: false,
  isoDate: new Date().toISOString().slice(0, 16),
};

function makeAiFriendEntry(myUuid?: string): FriendEntry {
  const channelId = myUuid
    ? `dm:${[myUuid.toLowerCase(), FROST_AI_FRIEND_UUID].sort().join('__')}`
    : `dm:${FROST_AI_FRIEND_UUID}`;
  void channelId;
  return {
    id: FROST_AI_FRIEND_UUID,
    uuid: FROST_AI_FRIEND_UUID,
    mcid: FROST_AI_FRIEND_NAME,
    isAi: true,
    status: 'online',
    activity: 'AIサポート・自動診断',
    unreadCount: 0,
    addedAt: new Date().toISOString(),
  };
}

function canonicalDmKey(a: string, b: string): string {
  const pair = [a.toLowerCase(), b.toLowerCase()].sort();
  return `dm:${pair[0]}__${pair[1]}`;
}

function loadState(): PersistedState {
  const defaults: PersistedState = {
    instances: INITIAL_INSTANCES,
    servers: [],
    accounts: INITIAL_ACCOUNTS.filter((a) => a.type === 'microsoft'),
    discordRpc: INITIAL_DISCORD_RPC,
    skins: INITIAL_SKINS,
    vcRooms: INITIAL_VC_ROOMS,
    friends: INITIAL_FRIENDS,
    friendRequests: [],
    chatMessages: INITIAL_CHAT_MESSAGES,
    stickers: [],
    audioDevices: INITIAL_AUDIO_DEVICES,
    shareCurrentServer: false,
    persistDmHistory: true,
    theme: DEFAULT_THEME_CONFIG,
    layout: DEFAULT_LAYOUT_CONFIG,
    language: 'ja',
    dateOverride: DEFAULT_DATE_OVERRIDE,
    clientModeConfig: DEFAULT_CLIENT_MODE_CONFIG,
  };
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem('frost-launcher-state-v3');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const validAccounts = Array.isArray(parsed.accounts)
      ? parsed.accounts.filter((a) => a && a.type === 'microsoft')
      : [];
    const didOneTimeReset = ensureOneTimeDmReset();
    const sanitizedInstances: Instance[] = (
      Array.isArray(parsed.instances) ? parsed.instances : []
    ).map((inst) => {
      const modsList = Array.isArray(inst.mods) ? inst.mods : [];
      const misplacedRp = modsList.filter((m) => m.projectType === 'resourcepack');
      const misplacedSh = modsList.filter((m) => m.projectType === 'shader');
      const pureMods = modsList.filter(
        (m) =>
          m.projectType !== 'resourcepack' &&
          m.projectType !== 'shader' &&
          m.projectType !== 'world'
      );
      const mergeUnique = (base: typeof modsList, extra: typeof modsList) => {
        const seen = new Set(base.map((x) => (x.filename || x.id).toLowerCase()));
        return [...base, ...extra.filter((x) => !seen.has((x.filename || x.id).toLowerCase()))];
      };
      return {
        ...inst,
        mods: pureMods,
        resourcePacks: mergeUnique(Array.isArray(inst.resourcePacks) ? inst.resourcePacks : [], misplacedRp),
        shaderPacks: mergeUnique(Array.isArray(inst.shaderPacks) ? inst.shaderPacks : [], misplacedSh),
      };
    });
    return {
      instances: sanitizedInstances,
      servers: Array.isArray(parsed.servers) ? parsed.servers : [],
      accounts: validAccounts,
      discordRpc: parsed.discordRpc || defaults.discordRpc,
      skins: Array.isArray(parsed.skins) ? parsed.skins : [],
      vcRooms: [], // Pre-made lobby/multi VC rooms removed by design
      friends: Array.isArray(parsed.friends)
        ? parsed.friends.map((f) => (didOneTimeReset ? { ...f, unreadCount: 0 } : f))
        : [],
      friendRequests: Array.isArray(parsed.friendRequests)
        ? parsed.friendRequests
        : [],
      chatMessages: didOneTimeReset
        ? []
        : Array.isArray(parsed.chatMessages)
        ? parsed.chatMessages.slice(-120)
        : [],
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers.slice(0, 10) : [],
      audioDevices: parsed.audioDevices || defaults.audioDevices,
      shareCurrentServer: Boolean(parsed.shareCurrentServer),
      persistDmHistory:
        typeof parsed.persistDmHistory === 'boolean'
          ? parsed.persistDmHistory
          : true,
      theme:
        parsed.theme?.accent && parsed.theme?.surface
          ? {
              ...parsed.theme,
              mode:
                parsed.theme.mode ||
                (parsed.theme.surface === 'snow' ||
                parsed.theme.surface === 'ice-paper'
                  ? 'light'
                  : 'dark'),
            }
          : DEFAULT_THEME_CONFIG,
      layout: parsed.layout
        ? { ...DEFAULT_LAYOUT_CONFIG, ...parsed.layout }
        : DEFAULT_LAYOUT_CONFIG,
      language: (
        [
          'ja', 'en', 'de-CH', 'de-DE', 'fr', 'it', 'pt-BR', 'pl', 'ru',
          'zh-TW', 'zh-CN', 'ko', 'es-419', 'es-ES', 'zh', 'es',
        ] as const
      ).includes(parsed.language as LanguageCode)
        ? (parsed.language as LanguageCode)
        : 'ja',
      dateOverride: parsed.dateOverride
        ? { ...DEFAULT_DATE_OVERRIDE, ...parsed.dateOverride }
        : DEFAULT_DATE_OVERRIDE,
      clientModeConfig: parsed.clientModeConfig
        ? {
            ...DEFAULT_CLIENT_MODE_CONFIG,
            ...parsed.clientModeConfig,
            modules: {
              ...DEFAULT_CLIENT_MODE_CONFIG.modules,
              ...(parsed.clientModeConfig.modules || {}),
            },
          }
        : DEFAULT_CLIENT_MODE_CONFIG,
    };
  } catch {
    return defaults;
  }
}

function formatNowTime(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function formatNowTimeWithSec(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function keyFingerprint(b64: string): string {
  if (!b64) return '';
  return b64.slice(0, 8) + '…' + b64.slice(-8);
}

interface ServerSocialFriend {
  uuid: string;
  name: string;
  isAi?: boolean;
  status: 'online' | 'playing' | 'offline';
  serverName?: string;
  instanceName?: string;
  channelKey: string;
  createdAt: string;
}

interface ServerSocialRequest {
  id: string;
  fromUuid: string;
  fromName: string;
  toUuid: string;
  toName: string;
  status: 'pending';
  createdAt: string;
}

interface ServerSocialMessage {
  id: string;
  channelId: string;
  senderUuid: string;
  senderName: string;
  content: string;
  timestamp: string;
  ts: number;
  attachment?: ChatMessage['attachment'];
  sticker?: ChatMessage['sticker'];
  youtubeId?: string;
  shareCard?: ShareCard;
  recommendedConfig?: RecommendedConfigPatch;
}

export default function App() {
  const initial = loadState();
  const [instances, setInstances] = useState<Instance[]>(initial.instances);
  const [servers, setServers] = useState<ServerEntry[]>(initial.servers);
  const [accounts, setAccounts] = useState<MinecraftAccount[]>(initial.accounts);
  const [discordRpc, setDiscordRpc] = useState<DiscordRpcConfig>(
    initial.discordRpc
  );
  const [skins, setSkins] = useState<SkinEntry[]>(initial.skins);
  const [vcRooms, setVcRooms] = useState<VcRoom[]>(initial.vcRooms);
  const [friends, setFriends] = useState<FriendEntry[]>(initial.friends);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>(
    initial.friendRequests
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    initial.chatMessages
  );
  const [stickers, setStickers] = useState<StickerEntry[]>(initial.stickers);
  const [soundboard, setSoundboard] = useState<SoundboardEntry[]>(() => {
    try {
      const raw = localStorage.getItem('frost-soundboard-v1');
      return raw ? (JSON.parse(raw) as SoundboardEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [vcPeerVolumes, setVcPeerVolumes] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('frost-vc-peer-volumes-v1');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [groups, setGroups] = useState<GroupEntry[]>(() => {
    try {
      const raw = localStorage.getItem('frost-groups-v1');
      return raw ? (JSON.parse(raw) as GroupEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>(() => {
    try {
      const raw = localStorage.getItem('frost-blocked-users-v1');
      return raw ? (JSON.parse(raw) as BlockedUser[]) : [];
    } catch {
      return [];
    }
  });
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([]);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceConfig>(
    initial.audioDevices
  );
  const [shareCurrentServer, setShareCurrentServer] = useState<boolean>(
    initial.shareCurrentServer
  );
  const [persistDmHistory, setPersistDmHistory] = useState<boolean>(
    initial.persistDmHistory
  );
  const [theme, setTheme] = useState<ThemeConfig>(initial.theme);
  const [layout, setLayout] = useState<LayoutConfig>(initial.layout);
  const [language, setLanguage] = useState<LanguageCode>(initial.language);
  const [dateOverride, setDateOverride] = useState<DateOverrideConfig>(
    initial.dateOverride
  );
  const [clientModeConfig, setClientModeConfig] = useState<ClientModeConfig>(
    initial.clientModeConfig
  );

  // Identity key metadata for settings display
  const [identityKey, setIdentityKey] = useState<IdentityKeyRecord | null>(null);
  const [myMailboxTopic, setMyMailboxTopic] = useState<string>('');
  const [profileId, setProfileId] = useState<string>('1');
  const seenRelayIdsRef = useRef<Set<string>>(new Set());
  const lastHeartbeatSentAtRef = useRef<number>(0);
  const lastHeartbeatSigRef = useRef<string>('');
  const prevOnlineUuidsRef = useRef<Set<string>>(new Set());
  const identityKeyRef = useRef<IdentityKeyRecord | null>(null);
  identityKeyRef.current = identityKey;
  const onlinePeersRef = useRef<OnlinePeer[]>([]);
  onlinePeersRef.current = onlinePeers;
  const friendsRef = useRef<FriendEntry[]>([]);
  friendsRef.current = friends;
  const groupsRef = useRef<GroupEntry[]>([]);
  groupsRef.current = groups;
  const blockedUsersRef = useRef<BlockedUser[]>([]);
  blockedUsersRef.current = blockedUsers;
  const friendRequestsRef = useRef<FriendRequest[]>([]);
  friendRequestsRef.current = friendRequests;

  // Navigation history: browser shows Download Site first; Electron desktop starts on Launcher Home
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    { section: getFrostDesktop() ? 'home' : 'download' },
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const current = history[historyIdx];

  const [discoverTargetId, setDiscoverTargetId] = useState<string>(
    initial.instances[0]?.id || ''
  );
  const [selectedChatChannelId, setSelectedChatChannelId] = useState<string>(
    `dm:${FROST_AI_FRIEND_UUID}`
  );
  const [pendingGameInvite, setPendingGameInvite] = useState<PendingGameInvite | null>(null);
  const [runningInstanceId, setRunningInstanceId] = useState<string | null>(
    null
  );
  const [runningServerId, setRunningServerId] = useState<string | null>(null);
  const [activeSessionSeconds, setActiveSessionSeconds] = useState<number>(0);
  const [discordStatus, setDiscordStatus] = useState<DiscordRpcStatus | null>(null);
  const runningStartMsRef = useRef<number | null>(null);
  const lastFlushedMsRef = useRef<number | null>(null);
  const pendingPlaytimeSecRef = useRef<number>(0);
  const launcherStartMsRef = useRef<number>(Date.now());
  const commitSessionPlaytimeRef = useRef<() => void>(() => {});
  const diskHydratedRef = useRef<boolean>(!getFrostDesktop()?.loadState);
  const diskSaveTimerRef = useRef<number | null>(null);
  const latestDiskPayloadRef = useRef<PersistedState | null>(null);

  // Modals
  const [showNewInstance, setShowNewInstance] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showModpackModal, setShowModpackModal] = useState(false);
  const [resolvingProjectId, setResolvingProjectId] = useState<string | null>(
    null
  );
  const [pendingInstallPlan, setPendingInstallPlan] =
    useState<ResolvedInstallPlan | null>(null);

  // Direct & Group Voice Call (WebRTC + Discord-style ring/accept/deafen/device switching)
  const [activeVcRoomId, setActiveVcRoomId] = useState<string | null>(null);
  const [activeVcLabel, setActiveVcLabel] = useState<string>('');
  const [vcMuted, setVcMuted] = useState(false);
  const [vcDeafened, setVcDeafened] = useState(false);
  const [vcMicLevel, setVcMicLevel] = useState(0);
  const [vcParticipants, setVcParticipants] = useState<VcParticipant[]>([]);
  const [vcLocalScreenStream, setVcLocalScreenStream] = useState<MediaStream | null>(null);
  const [vcRemoteScreens, setVcRemoteScreens] = useState<
    Array<{ peerId: string; name: string; stream: MediaStream }>
  >([]);
  const [incomingCall, setIncomingCall] = useState<IncomingCallInvite | null>(null);
  const [downloadProgress, setDownloadProgress] =
    useState<DownloadProgressEvent | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micHandleRef = useRef<ProcessedMicHandle | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const rtcSessionRef = useRef<RtcVcSession | null>(null);
  const ringTimerRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const preDeafenMutedRef = useRef<boolean>(false);
  const vcCalleeUuidsRef = useRef<string[]>([]);

  // Sound effects
  const [soundConfig, setSoundConfigState] = useState<SoundConfig>(() =>
    loadSoundConfig()
  );

  const updateSoundConfig = useCallback((cfg: SoundConfig) => {
    setSoundConfigState(cfg);
    persistSoundConfig(cfg);
  }, []);

  // Toasts
  const [toast, setToast] = useState<string | null>(null);
  const [incomingToast, setIncomingToast] = useState<{
    title: string;
    body: string;
    channelId?: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const incomingToastTimerRef = useRef<number | null>(null);
  const launchTimersRef = useRef<number[]>([]);

  const activeAccount =
    accounts.find((a) => a.active) || accounts[0] || null;
  const activeInstance = current.instanceId
    ? instances.find((i) => i.id === current.instanceId)
    : undefined;
  const runningInstance = runningInstanceId
    ? instances.find((i) => i.id === runningInstanceId)
    : undefined;

  const currentRef = useRef(current);
  currentRef.current = current;
  const activeAccountRef = useRef(activeAccount);
  activeAccountRef.current = activeAccount;
  const selectedChannelRef = useRef(selectedChatChannelId);
  selectedChannelRef.current = selectedChatChannelId;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const notifyIncoming = useCallback(
    (title: string, body: string, channelId?: string, senderUuid?: string) => {
      const openCh = selectedChannelRef.current.toLowerCase();
      const targetCh = (channelId || '').toLowerCase();
      const isViewingThis =
        currentRef.current.section === 'social' &&
        Boolean(targetCh) &&
        (openCh === targetCh || (senderUuid ? openCh === `dm:${senderUuid.toLowerCase()}` : false));

      if (!isViewingThis && senderUuid) {
        setFriends((prev) =>
          prev.map((f) =>
            (f.uuid || f.id).toLowerCase() === senderUuid.toLowerCase()
              ? { ...f, unreadCount: (f.unreadCount || 0) + 1 }
              : f
          )
        );
      }

      if (isViewingThis) return;

      playSound(channelId?.startsWith('dm:') ? 'dmReceive' : channelId?.startsWith('group:') ? 'groupInvite' : 'notify');
      setIncomingToast({ title, body, channelId });
      if (incomingToastTimerRef.current) {
        window.clearTimeout(incomingToastTimerRef.current);
      }
      incomingToastTimerRef.current = window.setTimeout(
        () => setIncomingToast(null),
        4500
      );
    },
    []
  );

  // Apply color theme & language immediately
  useEffect(() => {
    applyThemeConfig(theme);
  }, [theme]);

  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop?.getProfileId) return;
    let active = true;
    void desktop.getProfileId().then((id) => {
      if (active && id) setProfileId(id);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title =
      profileId && profileId !== '1'
        ? `Frostlauncher (Account #${profileId})`
        : 'Frostlauncher';
  }, [language, profileId]);

  // Active playtime ticker + periodic minute flushing so playtime is never lost
  useEffect(() => {
    if (!runningInstanceId) {
      runningStartMsRef.current = null;
      lastFlushedMsRef.current = null;
      pendingPlaytimeSecRef.current = 0;
      setActiveSessionSeconds(0);
      return;
    }
    const now = Date.now();
    if (!runningStartMsRef.current) runningStartMsRef.current = now;
    if (!lastFlushedMsRef.current) lastFlushedMsRef.current = now;
    const currentInstId = runningInstanceId;
    const currentSrvId = runningServerId;
    const timer = window.setInterval(() => {
      const tNow = Date.now();
      if (runningStartMsRef.current) {
        setActiveSessionSeconds(
          Math.floor((tNow - runningStartMsRef.current) / 1000)
        );
      }
      if (lastFlushedMsRef.current) {
        const deltaSec = Math.floor((tNow - lastFlushedMsRef.current) / 1000);
        if (deltaSec >= 60) {
          lastFlushedMsRef.current += deltaSec * 1000;
          if (currentSrvId) {
            setServers((prev) =>
              prev.map((s) =>
                s.id === currentSrvId
                  ? {
                      ...s,
                      totalPlaytimeSeconds:
                        (s.totalPlaytimeSeconds || 0) + deltaSec,
                      lastPlayedTimestamp: tNow,
                    }
                  : s
              )
            );
          }
          pendingPlaytimeSecRef.current += deltaSec;
          const addMins = Math.floor(pendingPlaytimeSecRef.current / 60);
          if (addMins > 0) {
            pendingPlaytimeSecRef.current -= addMins * 60;
            setInstances((prev) =>
              prev.map((i) =>
                i.id === currentInstId
                  ? { ...i, playtimeMinutes: i.playtimeMinutes + addMins }
                  : i
              )
            );
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runningInstanceId, runningServerId]);

  // Desktop permanent disk hydration (%APPDATA%/.frostlauncher/profiles/<id>/launcher-state.json)
  // Runs ONCE before allowing disk writes so updates/version bumps NEVER wipe instances, friends, or skins.
  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop?.loadState) {
      diskHydratedRef.current = true;
      return;
    }
    let active = true;

    const buildRecoveredInstance = (d: {
      id: string;
      name: string;
      mcVersion: string;
      loader: ModLoader;
      loaderVersion: string;
      lastPlayed: string;
      modsCount: number;
    }): Instance => {
      const ts = Date.parse(d.lastPlayed) || Date.now();
      return {
        id: d.id,
        name: d.name || d.id,
        group: '復元済み',
        mcVersion: d.mcVersion || '1.21.4',
        loader: d.loader || 'fabric',
        loaderVersion: d.loaderVersion || 'latest',
        iconPreset: 'frost',
        lastPlayedLabel: '保存フォルダから復元',
        lastPlayedTimestamp: ts,
        playtimeMinutes: 0,
        autoInstallDeps: true,
        mods: [],
        resourcePacks: [],
        shaderPacks: [],
        worlds: [],
        screenshots: [],
        settings: {
          javaPath: 'auto',
          minRamMb: 1024,
          maxRamMb: 4096,
          jvmArgs: '',
          jvmPreset: 'default',
          windowWidth: 1280,
          windowHeight: 720,
          fullscreen: false,
          preLaunchCommand: '',
          postExitCommand: '',
          closeLauncherOnPlay: false,
        },
        logs: [],
        pinned: false,
      };
    };

    const hydrate = async () => {
      let resolvedInstances: Instance[] = initial.instances;
      let loadedFromDisk = false;
      try {
        const res = await desktop.loadState?.();
        if (!active) return;
        const disk = res?.ok && res.state ? (res.state as Partial<PersistedState>) : null;
        if (disk && typeof disk === 'object') {
          const hasAnyDiskData =
            (Array.isArray(disk.instances) && disk.instances.length > 0) ||
            (Array.isArray(disk.friends) && disk.friends.length > 0) ||
            (Array.isArray(disk.skins) && disk.skins.length > 0) ||
            (Array.isArray(disk.servers) && disk.servers.length > 0) ||
            (Array.isArray(disk.chatMessages) && disk.chatMessages.length > 0);
          if (hasAnyDiskData) {
            loadedFromDisk = true;
            if (Array.isArray(disk.instances)) {
              resolvedInstances = disk.instances;
              setInstances(disk.instances);
            }
            if (Array.isArray(disk.servers)) setServers(disk.servers);
            if (Array.isArray(disk.accounts)) {
              const valid = disk.accounts.filter((a) => a && a.type === 'microsoft');
              if (valid.length > 0) setAccounts(valid);
            }
            if (disk.discordRpc) setDiscordRpc(disk.discordRpc);
            if (Array.isArray(disk.skins)) setSkins(disk.skins);
            if (Array.isArray(disk.friends)) setFriends(disk.friends);
            if (Array.isArray(disk.friendRequests)) setFriendRequests(disk.friendRequests);
            if (Array.isArray(disk.chatMessages)) setChatMessages(disk.chatMessages.slice(-250));
            if (Array.isArray(disk.stickers)) setStickers(disk.stickers.slice(0, 10));
            if (disk.audioDevices) setAudioDevices(disk.audioDevices);
            if (typeof disk.shareCurrentServer === 'boolean') {
              setShareCurrentServer(disk.shareCurrentServer);
            }
            if (typeof disk.persistDmHistory === 'boolean') {
              setPersistDmHistory(disk.persistDmHistory);
            }
            if (disk.theme?.accent && disk.theme?.surface) setTheme(disk.theme);
            if (disk.layout) setLayout({ ...DEFAULT_LAYOUT_CONFIG, ...disk.layout });
            if (
              disk.language &&
              (
                [
                  'ja', 'en', 'de-CH', 'de-DE', 'fr', 'it', 'pt-BR', 'pl', 'ru',
                  'zh-TW', 'zh-CN', 'ko', 'es-419', 'es-ES', 'zh', 'es',
                ] as readonly string[]
              ).includes(disk.language)
            ) {
              setLanguage(disk.language);
            }
            if (disk.dateOverride) setDateOverride({ ...DEFAULT_DATE_OVERRIDE, ...disk.dateOverride });
            if (disk.clientModeConfig) {
              setClientModeConfig({
                ...DEFAULT_CLIENT_MODE_CONFIG,
                ...disk.clientModeConfig,
                modules: {
                  ...DEFAULT_CLIENT_MODE_CONFIG.modules,
                  ...(disk.clientModeConfig.modules || {}),
                },
              });
            }
            if (Array.isArray(disk.groups)) setGroups(disk.groups);
            if (Array.isArray(disk.blockedUsers)) setBlockedUsers(disk.blockedUsers);
            if (Array.isArray(disk.soundboard)) setSoundboard(disk.soundboard);
            if (disk.vcPeerVolumes && typeof disk.vcPeerVolumes === 'object') {
              setVcPeerVolumes(disk.vcPeerVolumes);
            }
          }
        }

        // If instances are still empty, recover existing folders from %APPDATA%/.frostlauncher/instances/
        if (resolvedInstances.length === 0 && desktop.discoverDiskInstances) {
          const found = await desktop.discoverDiskInstances();
          if (active && found?.ok && Array.isArray(found.instances) && found.instances.length > 0) {
            const recovered = found.instances.map(buildRecoveredInstance);
            setInstances(recovered);
            notify(`保存済みインスタンスを ${recovered.length} 件復元しました`);
          }
        }
      } catch {
        // Leave localStorage data intact on read failure
      } finally {
        if (active) {
          diskHydratedRef.current = true;
          // Immediately persist localStorage/recovered data to disk if disk file didn't exist yet
          if (!loadedFromDisk && latestDiskPayloadRef.current && desktop.saveState) {
            void desktop.saveState(latestDiskPayloadRef.current as unknown as Record<string, unknown>);
          }
        }
      }
    };

    void hydrate();

    const flushOnExit = () => {
      if (diskHydratedRef.current && latestDiskPayloadRef.current && desktop.saveState) {
        void desktop.saveState(latestDiskPayloadRef.current as unknown as Record<string, unknown>);
      }
    };
    window.addEventListener('beforeunload', flushOnExit);
    return () => {
      active = false;
      window.removeEventListener('beforeunload', flushOnExit);
      if (diskSaveTimerRef.current !== null) {
        window.clearTimeout(diskSaveTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist state (localStorage cache + permanent disk file on Electron)
  useEffect(() => {
    const rawPersistedMessages = persistDmHistory
      ? chatMessages.slice(-250)
      : chatMessages.filter((m) => !m.channelId.startsWith('dm:'));
    // Strip oversized video base64 payloads & transient blob: URLs so persistence stays compact & clean
    const persistedMessages = rawPersistedMessages.map((m) =>
      m.attachment?.kind === 'video' &&
      (m.attachment.dataUrl.startsWith('blob:') || m.attachment.dataUrl.length > 1_000_000)
        ? { ...m, attachment: { ...m.attachment, dataUrl: '' } }
        : m
    );
    const payload: PersistedState = {
      instances,
      servers,
      accounts,
      discordRpc,
      skins,
      vcRooms,
      friends,
      friendRequests,
      chatMessages: persistedMessages,
      stickers: stickers.slice(0, 10),
      audioDevices,
      shareCurrentServer,
      persistDmHistory,
      theme,
      layout,
      language,
      dateOverride,
      clientModeConfig,
      groups,
      blockedUsers,
      soundboard,
      vcPeerVolumes,
    };
    latestDiskPayloadRef.current = payload;

    const desktop = getFrostDesktop();
    if (!desktop?.saveState || diskHydratedRef.current) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore quota errors
      }
    }

    if (desktop?.saveState && diskHydratedRef.current) {
      if (diskSaveTimerRef.current !== null) {
        window.clearTimeout(diskSaveTimerRef.current);
      }
      diskSaveTimerRef.current = window.setTimeout(() => {
        diskSaveTimerRef.current = null;
        if (latestDiskPayloadRef.current) {
          void desktop.saveState?.(latestDiskPayloadRef.current as unknown as Record<string, unknown>);
        }
      }, 250);
    }
  }, [
    instances,
    servers,
    accounts,
    discordRpc,
    skins,
    vcRooms,
    friends,
    friendRequests,
    chatMessages,
    stickers,
    audioDevices,
    shareCurrentServer,
    persistDmHistory,
    theme,
    layout,
    language,
    dateOverride,
    clientModeConfig,
    groups,
    blockedUsers,
    soundboard,
    vcPeerVolumes,
  ]);

  useEffect(() => {
    if (
      instances.length > 0 &&
      !instances.some((i) => i.id === discoverTargetId)
    ) {
      setDiscoverTargetId(instances[0].id);
    } else if (instances.length === 0 && discoverTargetId) {
      setDiscoverTargetId('');
    }
  }, [instances, discoverTargetId]);

  useEffect(() => {
    const startTs = runningInstanceId
      ? runningStartMsRef.current || Date.now()
      : launcherStartMsRef.current;
    syncDiscordPresence(discordRpc, runningInstance, startTs);
  }, [discordRpc, runningInstance, runningInstanceId]);

  // Live Discord IPC connection status (desktop only)
  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop) return;
    let active = true;
    if (desktop.getDiscordStatus) {
      desktop
        .getDiscordStatus()
        .then((s) => {
          if (active && s) setDiscordStatus(s);
        })
        .catch(() => {});
    }
    const unsub = desktop.onDiscordStatus
      ? desktop.onDiscordStatus((s) => {
          if (active && s) setDiscordStatus(s);
        })
      : () => {};
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Direct-launch from Windows/macOS Desktop shortcut (--launch=<instanceId> [--world=<name>])
  const autoLaunchRef = useRef<(instId: string, world?: string) => void>(() => {});
  useEffect(() => {
    autoLaunchRef.current = (instId: string, world?: string) => {
      navigate('instance', instId);
      void handleLaunch(instId, world);
    };
  });
  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop?.onAutoLaunch) return;
    return desktop.onAutoLaunch((payload) => {
      if (payload?.instanceId) {
        autoLaunchRef.current(payload.instanceId, payload.worldName);
      }
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('frost-groups-v1', JSON.stringify(groups));
    } catch {
      // ignore
    }
  }, [groups]);

  useEffect(() => {
    try {
      localStorage.setItem('frost-blocked-users-v1', JSON.stringify(blockedUsers));
    } catch {
      // ignore
    }
  }, [blockedUsers]);

  useEffect(() => {
    try {
      localStorage.setItem('frost-soundboard-v1', JSON.stringify(soundboard));
    } catch {
      // ignore
    }
  }, [soundboard]);

  useEffect(() => {
    try {
      localStorage.setItem('frost-vc-peer-volumes-v1', JSON.stringify(vcPeerVolumes));
    } catch {
      // ignore
    }
  }, [vcPeerVolumes]);

  useEffect(() => {
    if (audioDevices.speakerDeviceId) {
      void applyOutputDevice(audioDevices.speakerDeviceId);
      rtcSessionRef.current?.setSpeakerDevice(audioDevices.speakerDeviceId);
    }
    micHandleRef.current?.updateConfig(audioDevices);
  }, [audioDevices]);

  const clearRingtone = useCallback(() => {
    if (ringTimerRef.current) {
      window.clearInterval(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!incomingCall) {
      clearRingtone();
      return;
    }
    playSound('ring');
    ringTimerRef.current = window.setInterval(() => {
      playSound('ring');
    }, 2400);
    ringTimeoutRef.current = window.setTimeout(() => {
      setIncomingCall(null);
      notify('着信がタイムアウトしました');
    }, 30000);
    return clearRingtone;
  }, [incomingCall, clearRingtone, notify]);

  // Initialize E2EE identity key for Settings display
  useEffect(() => {
    let active = true;
    void getOrCreateIdentityKey().then((rec) => {
      if (active) setIdentityKey(rec);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!activeAccount?.uuid) {
      setMyMailboxTopic('');
      return;
    }
    void deriveMailboxTopic(activeAccount.uuid).then((t) => {
      if (active) setMyMailboxTopic(t);
    });
    return () => {
      active = false;
    };
  }, [activeAccount?.uuid]);

  // Serverless ntfy.sh relay event handler (zero user server required)
  const handleRelayEvent = useCallback(
    async (ev: IncomingRelayEvent) => {
      const acc = activeAccountRef.current;
      if (!acc) return;
      if (seenRelayIdsRef.current.has(ev.id)) return;
      seenRelayIdsRef.current.add(ev.id);

      if (ev.type === 'dm_test') {
        if (Date.now() - (ev.ts || 0) < 120000) {
          playSound('reaction');
          notify('DM送受信テスト成功！(ntfy.sh 疎通OK)');
        }
        return;
      }

      if (ev.type === 'encrypted_att') {
        const fetched = await fetchEncryptedAttachmentJson(ev.url);
        if (
          fetched &&
          fetched.type === 'encrypted' &&
          typeof fetched.senderPubKey === 'string' &&
          typeof fetched.ivB64 === 'string' &&
          typeof fetched.ctB64 === 'string'
        ) {
          await handleRelayEvent({
            type: 'encrypted',
            id: typeof fetched.id === 'string' ? fetched.id : ev.id,
            senderUuid: typeof fetched.senderUuid === 'string' ? fetched.senderUuid : '',
            senderName: typeof fetched.senderName === 'string' ? fetched.senderName : 'Unknown',
            senderPubKey: fetched.senderPubKey,
            alg: fetched.alg === 'P-256' ? 'P-256' : 'X25519',
            ivB64: fetched.ivB64,
            ctB64: fetched.ctB64,
            ts: typeof fetched.ts === 'number' ? fetched.ts : ev.ts,
          });
        }
        return;
      }

      if (ev.type === 'vc_invite') {
        if (ev.callerUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        if (
          ev.callerUuid &&
          blockedUsersRef.current.some(
            (b) => b.uuid.toLowerCase() === ev.callerUuid.toLowerCase()
          )
        ) {
          return;
        }
        if (Date.now() - (ev.ts || 0) > 45000) return;
        setIncomingCall({
          id: ev.id,
          roomId: ev.roomId,
          callerUuid: ev.callerUuid,
          callerName: ev.callerName,
          isGroup: ev.isGroup,
          groupName: ev.groupName,
          receivedAt: Date.now(),
        });
        return;
      }

      if (ev.type === 'vc_decline') {
        if (ev.senderUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        playSound('toggleOff');
        notify(`${ev.senderName} さんが通話を拒否しました`);
        return;
      }

      if (ev.type === 'vc_cancel') {
        if (ev.senderUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        setIncomingCall((prev) => (prev && prev.roomId === ev.roomId ? null : prev));
        return;
      }

      if (ev.type === 'group_invite') {
        if (ev.creatorUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        if (
          ev.creatorUuid &&
          blockedUsersRef.current.some(
            (b) => b.uuid.toLowerCase() === ev.creatorUuid.toLowerCase()
          )
        ) {
          return;
        }
        setGroups((prev) => {
          const exists = prev.find((g) => g.id === ev.groupId);
          if (exists) {
            return prev.map((g) =>
              g.id === ev.groupId ? { ...g, name: ev.groupName, members: ev.members } : g
            );
          }
          notifyIncoming('グループに追加されました', `${ev.creatorName} が「${ev.groupName}」に招待しました`, `group:${ev.groupId}`);
          return [
            {
              id: ev.groupId,
              name: ev.groupName,
              creatorUuid: ev.creatorUuid,
              members: ev.members,
              unreadCount: 1,
              createdAt: new Date(ev.ts || Date.now()).toISOString(),
            },
            ...prev,
          ];
        });
        return;
      }

      if (ev.type === 'group_msg') {
        if (ev.senderUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        if (
          ev.senderUuid &&
          blockedUsersRef.current.some(
            (b) => b.uuid.toLowerCase() === ev.senderUuid.toLowerCase()
          )
        ) {
          return;
        }
        const chId = `group:${ev.groupId}`;
        setGroups((prev) => {
          if (prev.some((g) => g.id === ev.groupId)) return prev;
          return [
            {
              id: ev.groupId,
              name: ev.groupName || 'グループ',
              creatorUuid: ev.senderUuid,
              members: [
                { uuid: acc.uuid, name: acc.username },
                { uuid: ev.senderUuid, name: ev.senderName },
              ],
              createdAt: new Date(ev.ts || Date.now()).toISOString(),
            },
            ...prev,
          ];
        });
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === ev.id)) return prev;
          const incoming: ChatMessage = {
            id: ev.id,
            channelId: chId,
            senderMcid: ev.senderName,
            senderUuid: ev.senderUuid,
            isSelf: false,
            content: ev.content || '',
            timestamp: ev.timestamp || formatNowTime(),
            reactions: [],
            sticker: ev.sticker,
            attachment: ev.imageDataUrl
              ? {
                  id: `att-${ev.id}`,
                  name: ev.imageName || 'image.png',
                  mimeType: 'image/png',
                  sizeBytes: Math.round(ev.imageDataUrl.length * 0.75),
                  kind: 'image',
                  dataUrl: ev.imageDataUrl,
                }
              : undefined,
            shareCard: ev.shareCard as unknown as ShareCard | undefined,
          };
          const openCh = selectedChannelRef.current.toLowerCase();
          const isViewing = currentRef.current.section === 'social' && openCh === chId.toLowerCase();
          if (!isViewing) {
            setGroups((gprev) =>
              gprev.map((g) =>
                g.id === ev.groupId ? { ...g, unreadCount: (g.unreadCount || 0) + 1 } : g
              )
            );
            notifyIncoming(ev.groupName ? `${ev.groupName} (${ev.senderName})` : ev.senderName, ev.content || 'メッセージが届きました', chId);
          }
          return [...prev, incoming];
        });
        return;
      }

      if (ev.type === 'group_leave') {
        if (ev.senderUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
        setGroups((prev) =>
          prev.map((g) =>
            g.id === ev.groupId
              ? {
                  ...g,
                  members: g.members.filter(
                    (m) => m.uuid.toLowerCase() !== ev.senderUuid.toLowerCase()
                  ),
                }
              : g
          )
        );
        return;
      }

      if (ev.senderUuid?.toLowerCase() === acc.uuid.toLowerCase()) return;
      if (
        ev.senderUuid &&
        blockedUsersRef.current.some(
          (b) => b.uuid.toLowerCase() === ev.senderUuid.toLowerCase()
        )
      ) {
        return;
      }

      if (ev.type === 'msg_react') {
        const senderKey = (ev.senderUuid || '').toLowerCase();
        setChatMessages((prev) =>
          prev.map((m) => {
            if (m.id !== ev.messageId) return m;
            const list = [...(m.reactions || [])];
            const idx = list.findIndex((r) => r.emoji === ev.emoji);
            if (ev.action === 'add') {
              if (idx >= 0) {
                const cur = list[idx];
                const reactors = new Set(cur.reactors || []);
                if (!reactors.has(senderKey)) {
                  reactors.add(senderKey);
                  list[idx] = {
                    ...cur,
                    count: Math.max(cur.count + 1, reactors.size),
                    reactors: Array.from(reactors),
                  };
                }
              } else {
                list.push({
                  emoji: ev.emoji,
                  count: 1,
                  reactedByMe: false,
                  reactors: senderKey ? [senderKey] : [],
                });
              }
            } else if (idx >= 0) {
              const cur = list[idx];
              const reactors = (cur.reactors || []).filter((u) => u !== senderKey);
              const nextCount = Math.max(0, cur.count - 1);
              if (nextCount === 0) {
                list.splice(idx, 1);
              } else {
                list[idx] = { ...cur, count: nextCount, reactors };
              }
            }
            return { ...m, reactions: list };
          })
        );
        if (ev.action === 'add' && Date.now() - (ev.ts || 0) < 30000) {
          playSound('reaction');
        }
        return;
      }

      const verifyAndPinKey = (uuid: string, pubKey?: string): boolean => {
        if (!uuid || !pubKey) return false;
        const mismatch = checkKeyMismatch(uuid, pubKey);
        if (!mismatch) {
          pinTrustedKey(uuid, pubKey);
        }
        return mismatch;
      };

      if (ev.type === 'friend_req') {
        const mismatch = verifyAndPinKey(ev.senderUuid, ev.senderPubKey);
        if (mismatch) {
          notify(`⚠ ${ev.senderName} の公開鍵が以前と異なります（なりすまし注意）`);
        }
        const alreadyFriend = friendsRef.current.some(
          (f) => (f.uuid || f.id).toLowerCase() === ev.senderUuid.toLowerCase()
        );
        if (alreadyFriend) return;
        const reqId = `req-${ev.senderUuid.toLowerCase()}`;
        setFriendRequests((prev) => {
          if (prev.some((r) => r.id === reqId || r.uuid?.toLowerCase() === ev.senderUuid.toLowerCase())) {
            return prev;
          }
          notifyIncoming('フレンド申請が届きました', `${ev.senderName} さんから申請が届いています`);
          return [
            {
              id: reqId,
              direction: 'incoming',
              mcid: ev.senderName,
              uuid: ev.senderUuid,
              pubKey: ev.senderPubKey,
              alg: ev.alg,
              gradient: ev.gradient,
              createdAt: new Date(ev.ts || Date.now()).toISOString(),
            },
            ...prev,
          ];
        });
        return;
      }

      if (ev.type === 'friend_accept') {
        const mismatch = verifyAndPinKey(ev.senderUuid, ev.senderPubKey);
        setFriendRequests((prev) =>
          prev.filter((r) => r.uuid?.toLowerCase() !== ev.senderUuid.toLowerCase())
        );
        setFriends((prev) => {
          if (prev.some((f) => (f.uuid || f.id).toLowerCase() === ev.senderUuid.toLowerCase())) {
            return prev;
          }
          notifyIncoming('フレンドが承認されました', `${ev.senderName} さんとチャットできます`);
          return [
            {
              id: ev.senderUuid,
              uuid: ev.senderUuid,
              mcid: ev.senderName,
              status: 'online',
              activity: 'オンライン',
              pubKey: ev.senderPubKey,
              alg: ev.alg,
              gradient: ev.gradient,
              keyMismatch: mismatch,
              addedAt: new Date(ev.ts || Date.now()).toISOString(),
            },
            ...prev,
          ];
        });
        return;
      }

      if (ev.type === 'friend_decline') {
        setFriendRequests((prev) =>
          prev.filter((r) => r.uuid?.toLowerCase() !== ev.senderUuid.toLowerCase())
        );
        return;
      }

      if (ev.type === 'dm_plain') {
        const chId = canonicalDmKey(acc.uuid, ev.senderUuid);
        const senderKey = ev.senderUuid.toLowerCase();
        setFriends((prev) => {
          if (prev.some((f) => (f.uuid || f.id).toLowerCase() === senderKey)) return prev;
          return [
            {
              id: ev.senderUuid,
              uuid: ev.senderUuid,
              mcid: ev.senderName,
              status: 'online',
              activity: 'オンライン',
              addedAt: new Date(ev.ts || Date.now()).toISOString(),
            },
            ...prev,
          ];
        });
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === ev.id)) return prev;
          const incoming: ChatMessage = {
            id: ev.id,
            channelId: chId,
            senderMcid: ev.senderName,
            senderUuid: ev.senderUuid,
            isSelf: false,
            content: ev.content || '',
            timestamp: ev.timestamp || formatNowTime(),
            reactions: [],
            sticker: ev.sticker,
            attachment: ev.imageDataUrl
              ? {
                  id: `att-${ev.id}`,
                  name: ev.imageName || 'image.png',
                  mimeType: 'image/png',
                  sizeBytes: Math.round(ev.imageDataUrl.length * 0.75),
                  kind: 'image',
                  dataUrl: ev.imageDataUrl,
                }
              : undefined,
            shareCard: ev.shareCard as unknown as ShareCard | undefined,
          };
          notifyIncoming(
            ev.senderName,
            ev.content || (ev.sticker ? 'スタンプが届きました' : '画像が届きました'),
            chId,
            ev.senderUuid
          );
          return [...prev, incoming];
        });
        return;
      }

      if (ev.type === 'encrypted' && identityKeyRef.current) {
        try {
          const dec = await decryptEnvelope(
            identityKeyRef.current,
            ev.senderPubKey,
            ev.alg,
            ev.ivB64,
            ev.ctB64
          );
          const keyWarning = verifyAndPinKey(dec.senderUuid, ev.senderPubKey);
          const chId = canonicalDmKey(acc.uuid, dec.senderUuid);
          setFriends((prev) => {
            const exists = prev.some((f) => (f.uuid || f.id).toLowerCase() === dec.senderUuid.toLowerCase());
            if (!exists) {
              return [
                {
                  id: dec.senderUuid,
                  uuid: dec.senderUuid,
                  mcid: dec.senderName,
                  status: 'online',
                  activity: 'オンライン',
                  pubKey: ev.senderPubKey,
                  alg: ev.alg,
                  keyMismatch: keyWarning,
                  addedAt: new Date(ev.ts || Date.now()).toISOString(),
                },
                ...prev,
              ];
            }
            return prev.map((f) =>
              (f.uuid || f.id).toLowerCase() === dec.senderUuid.toLowerCase()
                ? { ...f, keyMismatch: keyWarning || f.keyMismatch, pubKey: f.pubKey || ev.senderPubKey, alg: f.alg || ev.alg }
                : f
            );
          });
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === ev.id)) return prev;
            const incoming: ChatMessage = {
              id: ev.id,
              channelId: chId,
              senderMcid: dec.senderName,
              senderUuid: dec.senderUuid,
              isSelf: false,
              content: dec.text || '',
              timestamp: formatNowTime(),
              reactions: [],
              encrypted: true,
              keyWarning,
              attachment:
                dec.kind === 'dm_img' && dec.fileB64
                  ? {
                      id: `att-${ev.id}`,
                      name: dec.fileName || ((dec.mimeType || '').startsWith('video/') ? 'video.mp4' : 'image.png'),
                      mimeType: dec.mimeType || 'image/png',
                      sizeBytes: Math.round(dec.fileB64.length * 0.75),
                      kind: (dec.mimeType || '').startsWith('video/') ? 'video' : 'image',
                      dataUrl: `data:${dec.mimeType || 'image/png'};base64,${dec.fileB64}`,
                    }
                  : undefined,
            };
            notifyIncoming(
              keyWarning ? `⚠ ${dec.senderName} (鍵不一致)` : dec.senderName,
              dec.text ||
                (dec.kind === 'dm_img'
                  ? (dec.mimeType || '').startsWith('video/')
                    ? '暗号化動画を受信'
                    : '暗号化画像を受信'
                  : '暗号化メッセージを受信'),
              chId,
              dec.senderUuid
            );
            return [...prev, incoming];
          });
        } catch {
          // ignore undecryptable packet
        }
      }
    },
    [notify, notifyIncoming]
  );

  // Derived primitive server string so heartbeat effect doesn't fire on every server ping/array re-render!
  const effectiveSharedServerName = shareCurrentServer
    ? (runningServerId
        ? servers.find((s) => s.id === runningServerId)?.address
        : undefined) ||
      runningInstance?.settings.quickServerAddress?.trim() ||
      ''
    : '';
  const activeAccountUuid = activeAccount?.uuid || '';
  const activeAccountName = activeAccount?.username || '';
  const activeAccountGradientKey = activeAccount?.gradient?.join(',') || '';
  const identityReadyKey = identityKey?.publicKeyB64 || '';

  const refreshOnlinePeersNow = useCallback(async (forceHeartbeat = false) => {
    const acc = activeAccountRef.current;
    if (!acc) {
      setOnlinePeers([]);
      return;
    }
    const idKey = identityKeyRef.current;
    const serverName = effectiveSharedServerName || undefined;
    const sig = `${acc.uuid.toLowerCase()}|${acc.username}|${serverName || ''}`;
    const now = Date.now();
    const shouldSendHb =
      Boolean(idKey) &&
      (forceHeartbeat ||
        sig !== lastHeartbeatSigRef.current ||
        now - lastHeartbeatSentAtRef.current >= HEARTBEAT_INTERVAL_MS - 5000);

    if (shouldSendHb && idKey && now - lastHeartbeatSentAtRef.current >= 12_000) {
      lastHeartbeatSentAtRef.current = now;
      lastHeartbeatSigRef.current = sig;
      void publishHeartbeat({
        uuid: acc.uuid,
        name: acc.username,
        identity: idKey,
        gradient: acc.gradient,
        serverName,
      });
    }

    const peers = await fetchOnlinePeers();
    setOnlinePeers(peers);
    const byUuid = new Map(peers.map((p) => [p.uuid.toLowerCase(), p]));
    const prevOnline = prevOnlineUuidsRef.current;
    const nextOnline = new Set<string>();
    let friendCameOnline = false;

    for (const f of friendsRef.current) {
      if (f.isAi || !f.uuid) continue;
      const k = f.uuid.toLowerCase();
      if (byUuid.has(k)) {
        nextOnline.add(k);
        if (prevOnline.size > 0 && !prevOnline.has(k)) {
          friendCameOnline = true;
        }
      }
    }
    prevOnlineUuidsRef.current = nextOnline;
    void friendCameOnline;

    setFriends((prev) =>
      prev.map((f) => {
        if (f.isAi) return f;
        const p = f.uuid ? byUuid.get(f.uuid.toLowerCase()) : undefined;
        if (p) {
          return {
            ...f,
            status: p.server ? 'playing' : 'online',
            serverName: p.server,
            pubKey: p.pubKey || f.pubKey,
            alg: p.alg || f.alg,
          };
        }
        return { ...f, status: 'offline', serverName: undefined };
      })
    );
  }, [effectiveSharedServerName]);

  // Sync online board over multi-relay (ntfy.sh + backup failover), strictly throttled to prevent 429!
  useEffect(() => {
    if (!activeAccountUuid) {
      setOnlinePeers([]);
      return;
    }
    let active = true;
    void refreshOnlinePeersNow(false);
    const hbTimer = window.setInterval(() => {
      if (active) void refreshOnlinePeersNow(false);
    }, HEARTBEAT_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(hbTimer);
    };
  }, [activeAccountUuid, activeAccountName, activeAccountGradientKey, identityReadyKey, refreshOnlinePeersNow]);

  useEffect(() => {
    if (!activeAccountUuid || !myMailboxTopic) return;
    let active = true;
    void pollMailbox(myMailboxTopic, '2h').then((events) => {
      if (!active) return;
      const clearedAt = getDmClearedAtMs();
      for (const ev of events) {
        if (
          clearedAt > 0 &&
          (ev.ts || 0) > 0 &&
          (ev.ts || 0) < clearedAt &&
          (ev.type === 'dm_plain' || ev.type === 'encrypted' || ev.type === 'group_msg')
        ) {
          continue;
        }
        void handleRelayEvent(ev);
      }
    });
    const unsub = subscribeMailbox(myMailboxTopic, (ev) => {
      if (active) void handleRelayEvent(ev);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [activeAccountUuid, myMailboxTopic, handleRelayEvent]);

  const handleClearChannelHistory = useCallback((channelId: string) => {
    const targetLower = channelId.toLowerCase();
    const acc = activeAccountRef.current;
    setChatMessages((prev) =>
      prev.filter((m) => {
        const mc = m.channelId.toLowerCase();
        if (mc === targetLower) return false;
        if (acc && targetLower.startsWith('dm:') && mc.startsWith('dm:')) {
          const tRaw = targetLower.slice(3);
          const mRaw = mc.slice(3);
          const mCanon = mRaw.includes('__') ? mRaw : canonicalDmKey(acc.uuid, mRaw).slice(3).toLowerCase();
          if (mCanon === tRaw) return false;
        }
        return true;
      })
    );
    if (channelId.startsWith('group:')) {
      const gid = channelId.slice(6);
      setGroups((prev) => prev.map((g) => (g.id === gid ? { ...g, unreadCount: 0 } : g)));
    }
    playSound('toggleOff');
    notify('このチャンネルの履歴をクリアしました');
  }, [notify]);

  const handleClearAllDmHistory = useCallback(() => {
    setDmClearedAtMs(Date.now());
    seenRelayIdsRef.current.clear();
    setChatMessages([]);
    setFriends((prev) => prev.map((f) => ({ ...f, unreadCount: 0 })));
    setGroups((prev) => prev.map((g) => ({ ...g, unreadCount: 0 })));
    playSound('toggleOff');
    notify('DM・グループの全履歴をクリアしました');
  }, [notify]);

  // Also keep optional sync with local dev server when running in web mode
  const syncSocialFromServer = useCallback(async () => {
    if (isFileProtocol()) return;
    const acc = activeAccountRef.current;
    if (!acc) return;
    try {
      const stateRes = await fetch(apiUrl(`/api/social/state?uuid=${encodeURIComponent(acc.uuid)}`));
      if (!stateRes.ok) return;
      const data = (await stateRes.json()) as {
        friends?: ServerSocialFriend[];
        requests?: ServerSocialRequest[];
        messages?: ServerSocialMessage[];
      };
      if (Array.isArray(data.friends) && data.friends.length > 0) {
        setFriends((prev) => {
          const byUuid = new Map<string, FriendEntry>();
          for (const old of prev) byUuid.set((old.uuid || old.id).toLowerCase(), old);
          for (const sf of data.friends!) {
            const k = sf.uuid.toLowerCase();
            if (!byUuid.has(k)) {
              byUuid.set(k, {
                id: sf.uuid,
                uuid: sf.uuid,
                mcid: sf.name,
                isAi: Boolean(sf.isAi || sf.uuid === FROST_AI_FRIEND_UUID),
                status: sf.status,
                activity: sf.isAi
                  ? 'AIサポート・自動診断'
                  : sf.serverName
                  ? `${sf.serverName} でプレイ中`
                  : sf.status === 'online'
                  ? 'オンライン'
                  : 'オフライン',
                serverName: sf.serverName,
                instanceName: sf.instanceName,
                addedAt: sf.createdAt,
              });
            }
          }
          return Array.from(byUuid.values());
        });
      }
      if (Array.isArray(data.messages) && data.messages.length > 0) {
        setChatMessages((prev) => {
          const byId = new Map<string, ChatMessage>();
          for (const m of prev) byId.set(m.id, m);
          for (const sm of data.messages!) {
            if (!byId.has(sm.id)) {
              byId.set(sm.id, {
                id: sm.id,
                channelId: sm.channelId,
                senderMcid: sm.senderName,
                senderUuid: sm.senderUuid,
                isSelf: sm.senderUuid.toLowerCase() === acc.uuid.toLowerCase(),
                content: sm.content,
                timestamp: sm.timestamp,
                reactions: [],
                attachment: sm.attachment,
                sticker: sm.sticker,
                youtubeId: sm.youtubeId,
                shareCard: sm.shareCard,
                recommendedConfig: sm.recommendedConfig,
              });
            }
          }
          return Array.from(byId.values());
        });
      }
    } catch {
      // Serverless ntfy.sh remains primary
    }
  }, []);

  // Electron desktop logs, download progress, exit events
  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop) return;
    const unsubLog = desktop.onLog((entry) => {
      const log: LaunchLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatNowTimeWithSec(),
        level: entry.level,
        source: entry.source,
        message: entry.message,
      };
      setInstances((prev) =>
        prev.map((i) =>
          i.id === entry.instanceId
            ? { ...i, logs: [...i.logs.slice(-199), log] }
            : i
        )
      );
    });
    const unsubProg = desktop.onDownloadProgress((prog) => {
      setDownloadProgress(prog.done >= prog.total ? null : prog);
    });
    const unsubExit = desktop.onInstanceExit(() => {
      commitSessionPlaytimeRef.current();
      setRunningInstanceId(null);
      setRunningServerId(null);
    });
    return () => {
      unsubLog();
      unsubProg();
      unsubExit();
    };
  }, []);

  // Silent Microsoft session restore on desktop startup (no emailed code every launch)
  useEffect(() => {
    const desktop = getFrostDesktop();
    if (!desktop?.restoreMicrosoft) return;
    let active = true;
    void desktop
      .restoreMicrosoft()
      .then((res) => {
        if (!active || !res.ok || !res.username || !res.uuid) return;
        setAccounts((prev) => {
          const exists = prev.find(
            (a) => a.uuid.toLowerCase() === res.uuid!.toLowerCase()
          );
          if (exists) {
            return prev.map((a) => ({
              ...a,
              username: res.username!,
              active: a.id === exists.id,
            }));
          }
          return [
            ...prev.map((a) => ({ ...a, active: false })),
            {
              id: `acc-${Date.now()}`,
              username: res.username!,
              uuid: res.uuid!,
              type: 'microsoft',
              skinColor: '#151922',
              accentColor: '#2F8CFF',
              cape: 'none',
              gradient: ['#38BDF8', '#2563EB'],
              active: true,
            },
          ];
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rtcSessionRef.current) {
        rtcSessionRef.current.stop();
        rtcSessionRef.current = null;
      }
      if (rafRef.current) window.clearInterval(rafRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
      launchTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const navigate = useCallback(
    (section: NavSection, instanceId?: string) => {
      playSound('tab');
      setHistory((prev) => {
        const next = prev.slice(0, historyIdx + 1);
        const top = next[next.length - 1];
        if (top && top.section === section && top.instanceId === instanceId) {
          return prev;
        }
        next.push({ section, instanceId });
        setHistoryIdx(next.length - 1);
        return next;
      });
    },
    [historyIdx]
  );

  const appendLog = useCallback(
    (instanceId: string, entry: Omit<LaunchLogEntry, 'id' | 'timestamp'>) => {
      const log: LaunchLogEntry = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatNowTimeWithSec(),
      };
      setInstances((prev) =>
        prev.map((i) =>
          i.id === instanceId
            ? { ...i, logs: [...i.logs.slice(-199), log] }
            : i
        )
      );
    },
    []
  );

  const commitSessionPlaytime = useCallback(() => {
    const flushBase = lastFlushedMsRef.current || runningStartMsRef.current;
    if (!flushBase) return;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - flushBase) / 1000));
    runningStartMsRef.current = null;
    lastFlushedMsRef.current = null;
    setActiveSessionSeconds(0);

    const totalRemaining = pendingPlaytimeSecRef.current + elapsedSec;
    pendingPlaytimeSecRef.current = 0;
    if (elapsedSec > 0 && runningServerId) {
      const srvId = runningServerId;
      setServers((prev) =>
        prev.map((s) =>
          s.id === srvId
            ? {
                ...s,
                totalPlaytimeSeconds:
                  (s.totalPlaytimeSeconds || 0) + elapsedSec,
                lastPlayedTimestamp: Date.now(),
              }
            : s
        )
      );
    }
    if (runningInstanceId && totalRemaining >= 60) {
      const addMins = Math.floor(totalRemaining / 60);
      setInstances((prev) =>
        prev.map((i) =>
          i.id === runningInstanceId
            ? { ...i, playtimeMinutes: i.playtimeMinutes + addMins }
            : i
        )
      );
    }
  }, [runningServerId, runningInstanceId]);

  useEffect(() => {
    commitSessionPlaytimeRef.current = commitSessionPlaytime;
  }, [commitSessionPlaytime]);

  useEffect(() => {
    const onUnload = () => commitSessionPlaytimeRef.current();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const handleLaunch = useCallback(
    async (
      instanceId: string,
      worldName?: string,
      serverAddress?: string,
      serverEntryId?: string,
      overrideClientDisplayName?: string
    ) => {
      const target = instances.find((i) => i.id === instanceId);
      if (!target) return;
      if (!activeAccount || activeAccount.type !== 'microsoft') {
        setShowLoginModal(true);
        notify('Microsoftアカウントでログインしてから起動してください');
        return;
      }

      commitSessionPlaytime();
      launchTimersRef.current.forEach((id) => window.clearTimeout(id));
      launchTimersRef.current = [];
      const launchNow = Date.now();
      runningStartMsRef.current = launchNow;
      lastFlushedMsRef.current = launchNow;
      pendingPlaytimeSecRef.current = 0;
      setActiveSessionSeconds(0);
      setRunningInstanceId(instanceId);
      setRunningServerId(serverEntryId || null);

      if (serverEntryId) {
        setServers((prev) =>
          prev.map((s) =>
            s.id === serverEntryId
              ? {
                  ...s,
                  sessionCount: (s.sessionCount || 0) + 1,
                  lastPlayedTimestamp: Date.now(),
                }
              : s
          )
        );
      }

      setInstances((prev) =>
        prev.map((i) =>
          i.id === instanceId
            ? {
                ...i,
                lastPlayedLabel: 'たった今',
                lastPlayedTimestamp: Date.now(),
                recentWorld: worldName || i.recentWorld,
              }
            : i
        )
      );

      const effectiveClientMode =
        target.clientModeEnabled || clientModeConfig.enabled
          ? clientModeConfig
          : undefined;

      const clientDisplayName = overrideClientDisplayName || undefined;
      const desktop = getFrostDesktop();
      if (desktop) {
        notify(t(language, 'launching'));
        const res = await desktop.launchInstance({
          instanceId: target.id,
          name: clientDisplayName || target.name,
          mcVersion: target.mcVersion,
          loader: target.loader,
          loaderVersion: target.loaderVersion,
          minRamMb: target.settings.minRamMb,
          maxRamMb: target.settings.maxRamMb,
          jvmArgs: target.settings.jvmArgs,
          javaPath: target.settings.javaPath,
          windowWidth: target.settings.windowWidth,
          windowHeight: target.settings.windowHeight,
          fullscreen: target.settings.fullscreen,
          preLaunchCommand: target.settings.preLaunchCommand,
          postExitCommand: target.settings.postExitCommand,
          worldName,
          serverAddress,
          accountType: 'microsoft',
          username: activeAccount.username,
          minimizeOnPlay: true,
          closeLauncherOnPlay: Boolean(target.settings.closeLauncherOnPlay),
          clientDisplayName,
          clientModeConfig: effectiveClientMode
            ? (effectiveClientMode as unknown as Record<string, unknown>)
            : undefined,
        });
        if (!res.ok) {
          playSound('error');
          runningStartMsRef.current = null;
          setRunningInstanceId(null);
          setRunningServerId(null);
          notify(res.error || '起動に失敗しました');
        } else {
          playSound('launch');
          notify(`${target.name} のゲームプロセスを開始しました`);
        }
        return;
      }

      playSound('launch');
      appendLog(instanceId, {
        level: 'FROST',
        source: 'Launcher',
        message: `${target.name} (${target.loader} ${target.loaderVersion || target.mcVersion})${effectiveClientMode ? ` [${effectiveClientMode.editionName}]` : ''} を起動中...`,
      });
      const t1 = window.setTimeout(() => {
        appendLog(instanceId, {
          level: 'INFO',
          source: 'Game',
          message: serverAddress
            ? `サーバー直接接続 (${serverAddress})`
            : worldName
            ? `ワールド直接起動 (${worldName})`
            : `準備完了 (${activeAccount.username})`,
        });
      }, 300);
      launchTimersRef.current = [t1];
      notify(
        serverAddress
          ? `${serverAddress} に参加して起動しました`
          : clientDisplayName
          ? `${clientDisplayName} を起動しました`
          : effectiveClientMode
          ? `${target.name}（${effectiveClientMode.editionName}）を起動しました`
          : `${target.name} を起動しました`
      );
    },
    [
      instances,
      activeAccount,
      clientModeConfig,
      language,
      appendLog,
      commitSessionPlaytime,
      notify,
    ]
  );

  const handleStopRunning = useCallback(() => {
    if (!runningInstanceId) return;
    const prevInst = instances.find((i) => i.id === runningInstanceId);
    commitSessionPlaytime();
    const desktop = getFrostDesktop();
    if (desktop) void desktop.stopInstance();
    launchTimersRef.current.forEach((id) => window.clearTimeout(id));
    launchTimersRef.current = [];
    appendLog(runningInstanceId, {
      level: 'INFO',
      source: 'Launcher',
      message: 'プロセスを停止しました。',
    });
    setRunningInstanceId(null);
    setRunningServerId(null);
    playSound('stop');
    if (prevInst) notify(`${prevInst.name} を停止しました`);
  }, [runningInstanceId, instances, commitSessionPlaytime, appendLog, notify]);

  const handleForceKillRunning = useCallback(async () => {
    const targetId = runningInstanceId || current.instanceId;
    commitSessionPlaytime();
    const desktop = getFrostDesktop();
    if (desktop) await desktop.forceKillInstance();
    launchTimersRef.current.forEach((id) => window.clearTimeout(id));
    launchTimersRef.current = [];
    if (targetId) {
      appendLog(targetId, {
        level: 'WARN',
        source: 'ForceKill',
        message: '強制終了を実行しました。',
      });
    }
    setRunningInstanceId(null);
    setRunningServerId(null);
    playSound('forceKill');
    notify('Minecraft / Java を強制終了しました');
  }, [runningInstanceId, current.instanceId, commitSessionPlaytime, appendLog, notify]);

  const handleOpenFolder = async (instanceId: string, subFolder?: string) => {
    const desktop = getFrostDesktop();
    if (desktop) {
      await desktop.openInstanceFolder(instanceId, subFolder);
      return;
    }
    notify('デスクトップ版でフォルダを開きます');
  };

  const handleDetectJava = async (instanceId: string) => {
    const desktop = getFrostDesktop();
    if (desktop) {
      const res = await desktop.detectJava();
      if (res.paths.length > 0) {
        setInstances((prev) =>
          prev.map((i) =>
            i.id === instanceId
              ? { ...i, settings: { ...i.settings, javaPath: res.paths[0] } }
              : i
          )
        );
        notify(`Javaを検出しました: ${res.paths[0]}`);
      } else {
        notify('Java未検出 — 起動時にTemurin JREを自動インストールします');
      }
      return;
    }
    notify('デスクトップ版でPC内のJavaを自動検出・自動導入します');
  };

  const createInstanceRecord = (data: {
    name: string;
    mcVersion: string;
    loader: ModLoader;
    loaderVersion?: string;
    iconPreset: IconPreset;
    customIconDataUrl?: string;
    autoInstallDeps: boolean;
    mods?: Instance['mods'];
  }): Instance => {
    const id = `inst-${Date.now()}`;
    const loaderVersion =
      data.loaderVersion ||
      (data.loader === 'fabric'
        ? '0.16.10'
        : data.loader === 'neoforge'
        ? '21.1.92'
        : data.loader === 'forge'
        ? '49.0.50'
        : data.loader === 'quilt'
        ? '0.27.1'
        : data.mcVersion);

    return {
      id,
      name: data.name,
      group: '',
      mcVersion: data.mcVersion,
      loader: data.loader,
      loaderVersion,
      iconPreset: data.iconPreset,
      customIconDataUrl: data.customIconDataUrl,
      lastPlayedLabel: '未プレイ',
      lastPlayedTimestamp: Date.now(),
      playtimeMinutes: 0,
      autoInstallDeps: data.autoInstallDeps,
      pinned: true,
      mods: data.mods || [],
      worlds: [],
      screenshots: [],
      settings: {
        javaPath: '',
        minRamMb: 2048,
        maxRamMb: 4096,
        jvmArgs: JVM_PRESETS.default.args,
        jvmPreset: 'default',
        windowWidth: 1280,
        windowHeight: 720,
        fullscreen: false,
        preLaunchCommand: '',
        postExitCommand: '',
        closeLauncherOnPlay: false,
        quickServerAddress: '',
      },
      logs: [],
    };
  };

  const handleCreateInstance = (data: {
    name: string;
    mcVersion: string;
    loader: ModLoader;
    iconPreset: IconPreset;
    customIconDataUrl?: string;
    autoInstallDeps: boolean;
  }) => {
    const created = createInstanceRecord(data);
    setInstances((prev) => [created, ...prev]);
    setDiscoverTargetId(created.id);
    setShowNewInstance(false);
    navigate('instance', created.id);
    const desk = getFrostDesktop();
    if (desk?.renameInstanceFolder) {
      void desk.renameInstanceFolder({ instanceId: created.id, name: created.name });
    }
    playSound('click');
    notify(`${created.name} を作成しました`);
  };

  const handleDuplicateInstance = (id: string) => {
    const target = instances.find((i) => i.id === id);
    if (!target) return;
    const newId = `inst-${Date.now()}`;
    const copy: Instance = {
      ...target,
      id: newId,
      name: `${target.name} コピー`,
      lastPlayedLabel: '未プレイ',
      lastPlayedTimestamp: Date.now(),
      logs: [],
    };
    setInstances((prev) => [copy, ...prev]);
    const desktop = getFrostDesktop();
    if (desktop) {
      void desktop
        .duplicateInstance({ sourceInstanceId: id, targetInstanceId: newId })
        .then((res) => {
          if (!res.ok) {
            notify(`実フォルダの複製に失敗: ${res.error || ''}`);
          } else if (desktop.renameInstanceFolder) {
            void desktop.renameInstanceFolder({ instanceId: newId, name: copy.name });
          }
        });
    }
    playSound('click');
    notify(`${copy.name} を作成しました`);
  };

  const handleSyncDiskMods = useCallback(
    (instanceId: string) => {
      const desktop = getFrostDesktop();
      if (!desktop) {
        notify('デスクトップ版（.exe）でのみ実ファイルのダウンロードが可能です');
        return;
      }
      const inst = instances.find((i) => i.id === instanceId);
      if (!inst) return;

      const dlSpecs = inst.mods
        .map((m) => {
          const url =
            m.downloadUrl ||
            (/^https?:\/\//i.test(m.description || '')
              ? m.description
              : undefined);
          if (!url || !/^https?:\/\//i.test(url)) return null;
          if (
            !url.toLowerCase().includes('.jar') &&
            !url.toLowerCase().includes('.zip') &&
            !url.includes('cdn.modrinth.com')
          ) {
            return null;
          }
          const fn =
            m.filename || url.split('/').pop()?.split('?')[0] || `${m.slug}.jar`;
          const folder =
            m.projectType === 'resourcepack'
              ? 'resourcepacks'
              : m.projectType === 'shader'
              ? 'shaderpacks'
              : m.projectType === 'world'
              ? 'saves'
              : 'mods';
          const rel = m.relativePath || `${folder}/${fn}`;
          return { url, relativePath: rel, filename: fn };
        })
        .filter(
          (
            x
          ): x is { url: string; relativePath: string; filename: string } =>
            Boolean(x)
        );

      if (dlSpecs.length === 0) {
        notify('ダウンロード可能な直リンク付きファイルが見つかりませんでした');
        return;
      }

      notify(`${dlSpecs.length} 件の実ファイルを同期中...`);
      void desktop
        .downloadInstanceFiles({ instanceId, files: dlSpecs })
        .then((res) => {
          setDownloadProgress(null);
          if (res.failed.length > 0) {
            notify(
              `同期完了: 新規 ${res.downloaded}件 / 既存 ${res.skipped}件 / 失敗 ${res.failed.length}件`
            );
          } else {
            notify(
              `同期完了: 新規 ${res.downloaded}件 / 既存 ${res.skipped}件`
            );
          }
        });
    },
    [instances, notify]
  );

  const handleImportModpack = (
    mp: ImportedModpackResult,
    customIconDataUrl?: string
  ) => {
    const pureMods = mp.mods.filter(
      (m) =>
        m.projectType !== 'resourcepack' &&
        m.projectType !== 'shader' &&
        m.projectType !== 'world'
    );
    const resourcePacks = mp.mods.filter((m) => m.projectType === 'resourcepack');
    const shaderPacks = mp.mods.filter((m) => m.projectType === 'shader');

    const createdBase = createInstanceRecord({
      name: mp.name,
      mcVersion: mp.mcVersion,
      loader: mp.loader,
      loaderVersion: mp.loaderVersion,
      iconPreset: 'frost',
      autoInstallDeps: true,
      mods: pureMods,
    });
    const created: Instance = {
      ...createdBase,
      group: 'Modpacks',
      customIconDataUrl: customIconDataUrl || createdBase.customIconDataUrl,
      resourcePacks,
      shaderPacks,
      settings: {
        ...createdBase.settings,
        maxRamMb: Math.max(createdBase.settings.maxRamMb, 4096),
        jvmPreset: pureMods.length > 40 ? 'aikars' : 'default',
        jvmArgs: pureMods.length > 40 ? JVM_PRESETS.aikars.args : JVM_PRESETS.default.args,
      },
    };
    setInstances((prev) => [created, ...prev]);
    setDiscoverTargetId(created.id);
    navigate('instance', created.id);
    playSound('modInstall');
    notify(
      `Modpack「${mp.name}」を取り込みました（MOD ${pureMods.length} / リソパ ${resourcePacks.length} / シェーダー ${shaderPacks.length}）`
    );

    const desktop = getFrostDesktop();
    if (desktop) {
      if (mp.localFiles && mp.localFiles.length > 0) {
        void desktop
          .writeLocalModFiles({ instanceId: created.id, files: mp.localFiles })
          .then((res) => {
            if (res.ok && res.written > 0) {
              notify(`設定・オーバーライド ${res.written} 件を保存しました`);
            }
          });
      }
      const allPackFiles = [...pureMods, ...resourcePacks, ...shaderPacks];
      const dlSpecs = allPackFiles
        .map((m) => {
          const url = m.downloadUrl;
          if (!url || !/^https?:\/\//i.test(url)) return null;
          const folder =
            m.projectType === 'resourcepack'
              ? 'resourcepacks'
              : m.projectType === 'shader'
              ? 'shaderpacks'
              : m.projectType === 'world'
              ? 'saves'
              : 'mods';
          const fn =
            m.filename || url.split('/').pop()?.split('?')[0] || `${m.slug}.jar`;
          return {
            url,
            relativePath: m.relativePath || `${folder}/${fn}`,
            filename: fn,
          };
        })
        .filter(
          (
            x
          ): x is { url: string; relativePath: string; filename: string } =>
            Boolean(x)
        );

      if (dlSpecs.length > 0) {
        notify(`${dlSpecs.length} 件のModpackファイルをダウンロード中...`);
        void desktop
          .downloadInstanceFiles({ instanceId: created.id, files: dlSpecs })
          .then((res) => {
            setDownloadProgress(null);
            notify(
              res.failed.length > 0
                ? `Modpack DL完了: 成功 ${res.downloaded + res.skipped}件 / 失敗 ${res.failed.length}件`
                : `Modpackの全 ${res.downloaded + res.skipped} 件をフォルダに保存しました`
            );
          });
      }
    }
  };

  const handleRequestInstall = async (
    hit: ModrinthSearchHit,
    instance: Instance | null,
    explicitVersion?: ModrinthVersion
  ) => {
    // Modpacks are full instances — fetch the real .mrpack, parse modrinth.index.json + overrides, and download every file!
    if (hit.project_type === 'modpack' || !instance) {
      setResolvingProjectId(hit.project_id);
      try {
        notify(`Modpack「${hit.title}」の構成ファイル (.mrpack) を取得中...`);
        let ver: {
          versionNumber: string;
          fileUrl: string;
          filename: string;
        } | null = null;

        if (explicitVersion) {
          const files = Array.isArray(explicitVersion.files) ? explicitVersion.files : [];
          const pickedFile =
            files.find((f) => f.filename.toLowerCase().endsWith('.mrpack') && f.primary) ||
            files.find((f) => f.filename.toLowerCase().endsWith('.mrpack')) ||
            files.find((f) => f.primary) ||
            files[0];
          if (pickedFile?.url) {
            ver = {
              versionNumber: explicitVersion.version_number,
              fileUrl: pickedFile.url,
              filename: pickedFile.filename,
            };
          }
        }

        if (!ver) {
          const cats = [...(hit.categories || []), ...(hit.display_categories || [])].map((c) =>
            c.toLowerCase()
          );
          const preferredLoader = cats.includes('neoforge')
            ? 'neoforge'
            : cats.includes('forge')
            ? 'forge'
            : cats.includes('quilt')
            ? 'quilt'
            : cats.includes('fabric')
            ? 'fabric'
            : undefined;

          ver = await resolveBestModpackVersion(
            hit.project_id || hit.slug,
            preferredLoader
          );
        }

        if (!ver) {
          throw new Error('Modrinthにダウンロード可能な .mrpack バージョンが見つかりませんでした');
        }

        let mrpackBytes: Uint8Array | null = null;
        const desktop = getFrostDesktop();
        if (desktop?.fetchBinary) {
          const binRes = await desktop.fetchBinary(ver.fileUrl);
          if (binRes.ok && binRes.base64) {
            const binStr = atob(binRes.base64);
            const arr = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) arr[i] = binStr.charCodeAt(i);
            mrpackBytes = arr;
          }
        }
        if (!mrpackBytes) {
          const resp = await fetch(ver.fileUrl);
          if (!resp.ok) throw new Error(`.mrpack ダウンロード失敗 (HTTP ${resp.status})`);
          mrpackBytes = new Uint8Array(await resp.arrayBuffer());
        }

        notify(`Modpack「${hit.title}」(${ver.versionNumber}) を解析中...`);
        const parsed = await importModpackFromBuffer(mrpackBytes, ver.filename || `${hit.title}.mrpack`);
        if (parsed.mods.length === 0 && (!parsed.localFiles || parsed.localFiles.length === 0)) {
          throw new Error('Modpack内にMODまたはオーバーライドファイルが見つかりませんでした');
        }
        handleImportModpack(
          {
            ...parsed,
            name: hit.title.slice(0, 48) || parsed.name,
          },
          hit.icon_url || undefined
        );
      } catch (err) {
        playSound('error');
        notify(
          `Modpack導入に失敗: ${err instanceof Error ? err.message : '取得エラー'}`
        );
      } finally {
        setResolvingProjectId(null);
      }
      return;
    }

    setResolvingProjectId(hit.project_id);
    try {
      const plan = await resolveModWithDependencies(hit, instance, explicitVersion);
      if (instance.autoInstallDeps && plan.dependencies.length > 0) {
        setPendingInstallPlan(plan);
      } else {
        confirmInstallPlan({
          ...plan,
          dependencies: instance.autoInstallDeps ? plan.dependencies : [],
        });
      }
    } finally {
      setResolvingProjectId(null);
    }
  };

  const confirmInstallPlan = (plan: ResolvedInstallPlan) => {
    const targetInst = instances.find((i) => i.id === plan.instanceId);
    const pType = plan.targetMod.projectType || 'mod';
    setInstances((prev) =>
      prev.map((inst) => {
        if (inst.id !== plan.instanceId) return inst;
        if (pType === 'resourcepack') {
          const cur = inst.resourcePacks || [];
          if (cur.some((r) => r.id === plan.targetMod.id)) return inst;
          return { ...inst, resourcePacks: [plan.targetMod, ...cur] };
        }
        if (pType === 'shader') {
          const cur = inst.shaderPacks || [];
          if (cur.some((s) => s.id === plan.targetMod.id)) return inst;
          return { ...inst, shaderPacks: [plan.targetMod, ...cur] };
        }
        const existingIds = new Set(inst.mods.map((m) => m.id));
        const existingSlugs = new Set(
          inst.mods.map((m) => m.slug.toLowerCase())
        );
        const toAdd = [plan.targetMod, ...plan.dependencies].filter(
          (m) =>
            !existingIds.has(m.id) && !existingSlugs.has(m.slug.toLowerCase())
        );
        return { ...inst, mods: [...toAdd, ...inst.mods] };
      })
    );
    const depCount = plan.dependencies.length;
    setPendingInstallPlan(null);
    playSound('modInstall');

    const desktop = getFrostDesktop();
    if (desktop && targetInst) {
      notify(`${plan.targetMod.name} をフォルダへダウンロード中...`);
      void desktop
        .installModJar({
          instanceId: plan.instanceId,
          slug: plan.targetMod.slug,
          projectId: plan.targetMod.id,
          mcVersion: targetInst.mcVersion,
          loader: targetInst.loader,
          autoDeps: targetInst.autoInstallDeps,
          projectType: pType,
          directUrl:
            plan.dependencies.length === 0
              ? plan.targetMod.downloadUrl
              : undefined,
          filename:
            plan.dependencies.length === 0
              ? plan.targetMod.filename
              : undefined,
        })
        .then((res) => {
          if (res.ok) {
            notify(
              `${plan.targetMod.name} ほか ${res.installed.length} 件を保存しました`
            );
          } else {
            notify(`実ファイル保存に失敗: ${res.error || 'エラー'}`);
          }
        });
      return;
    }

    notify(
      depCount > 0
        ? `${plan.targetMod.name} と前提MOD ${depCount}件を導入しました（実ファイルDLは.exe版で実行）`
        : `${plan.targetMod.name} を導入しました（実ファイルDLは.exe版で実行）`
    );
  };

  // Social / Friend / AI Actions (Serverless ntfy.sh — works without any user server!)
  const handleSendFriendRequest = async (mcidRaw: string) => {
    const mcid = mcidRaw.trim();
    if (!mcid) return;
    if (!activeAccount) {
      setShowLoginModal(true);
      return;
    }

    // Special case: Frostlauncher AI auto-accepts immediately!
    if (mcid.toLowerCase() === FROST_AI_FRIEND_NAME.toLowerCase()) {
      const chKey = canonicalDmKey(activeAccount.uuid, FROST_AI_FRIEND_UUID);
      const aiFriend = makeAiFriendEntry(activeAccount.uuid);
      setFriends((prev) =>
        prev.some((f) => f.isAi || f.uuid === FROST_AI_FRIEND_UUID)
          ? prev
          : [aiFriend, ...prev]
      );
      setSelectedChatChannelId(chKey);
      playSound('reaction');
      notify('Frostlauncher（AI）がフレンド申請を自動承諾しました');
      return;
    }

    if (mcid.toLowerCase() === activeAccount.username.toLowerCase()) {
      notify('自分自身には申請できません');
      return;
    }

    // Match online peer directly if visible on board, else look up Mojang UUID
    let targetUuid = '';
    let targetName = mcid;
    const onlineMatch = onlinePeersRef.current.find(
      (p) => p.name.toLowerCase() === mcid.toLowerCase()
    );
    if (onlineMatch) {
      targetUuid = onlineMatch.uuid;
      targetName = onlineMatch.name;
    } else {
      try {
        const profile = await lookupMojangProfile(mcid);
        targetUuid = profile.uuid;
        targetName = profile.name;
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'MCIDが見つかりませんでした'
        );
        return;
      }
    }

    if (
      blockedUsersRef.current.some(
        (b) => b.uuid.toLowerCase() === targetUuid.toLowerCase()
      )
    ) {
      notify(`${targetName} さんはブロック中です（解除してから申請してください）`);
      return;
    }

    if (friendsRef.current.some((f) => (f.uuid || f.id).toLowerCase() === targetUuid.toLowerCase())) {
      notify(`${targetName} さんは既にフレンドです`);
      return;
    }

    const idKey = identityKeyRef.current || (await getOrCreateIdentityKey());
    const destTopic = await deriveMailboxTopic(targetUuid);
    const ok = await publishToNtfy(destTopic, {
      type: 'friend_req',
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderUuid: activeAccount.uuid,
      senderName: activeAccount.username,
      senderPubKey: idKey.publicKeyB64,
      alg: idKey.alg,
      gradient: activeAccount.gradient,
      ts: Date.now(),
    });

    if (!ok) {
      notify('ntfy.sh への送信に失敗しましたが、同一PC内のローカルP2Pでは送信済みです（時間をおいて再試行してください）');
    }

    setFriendRequests((prev) => {
      if (prev.some((r) => r.uuid?.toLowerCase() === targetUuid.toLowerCase())) return prev;
      return [
        {
          id: `out-${targetUuid.toLowerCase()}`,
          direction: 'outgoing',
          mcid: targetName,
          uuid: targetUuid,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });

    if (!isFileProtocol()) {
      void fetch(apiUrl('/api/social/friend-request'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromUuid: activeAccount.uuid,
          fromName: activeAccount.username,
          toUuid: targetUuid,
          toName: targetName,
        }),
      }).catch(() => {});
    }

    playSound('chatSend');
    notify(`${targetName} さんにフレンド申請を送りました (ntfy.sh)`);
  };

  const handleRespondRequest = async (requestId: string, accept: boolean) => {
    if (!activeAccount) return;
    const req = friendRequestsRef.current.find((r) => r.id === requestId);
    setFriendRequests((prev) => prev.filter((r) => r.id !== requestId));

    if (req?.uuid) {
      const idKey = identityKeyRef.current || (await getOrCreateIdentityKey());
      const destTopic = await deriveMailboxTopic(req.uuid);
      if (accept) {
        setFriends((prev) => {
          if (prev.some((f) => (f.uuid || f.id).toLowerCase() === req.uuid!.toLowerCase())) {
            return prev;
          }
          return [
            {
              id: req.uuid!,
              uuid: req.uuid!,
              mcid: req.mcid,
              status: 'online',
              activity: 'オンライン',
              pubKey: req.pubKey,
              alg: req.alg,
              gradient: req.gradient,
              addedAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
        await publishToNtfy(destTopic, {
          type: 'friend_accept',
          id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderUuid: activeAccount.uuid,
          senderName: activeAccount.username,
          senderPubKey: idKey.publicKeyB64,
          alg: idKey.alg,
          gradient: activeAccount.gradient,
          ts: Date.now(),
        });
      } else {
        await publishToNtfy(destTopic, {
          type: 'friend_decline',
          id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderUuid: activeAccount.uuid,
          senderName: activeAccount.username,
          ts: Date.now(),
        });
      }
    }

    if (!isFileProtocol()) {
      void fetch(apiUrl('/api/social/friend-respond'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, accept, userUuid: activeAccount.uuid }),
      }).catch(() => {});
    }

    playSound(accept ? 'reaction' : 'toggleOff');
    notify(accept ? 'フレンド申請を承認しました' : '申請を拒否しました');
    void syncSocialFromServer();
  };

  const handleTestDmRelay = async () => {
    if (!activeAccount) {
      setShowLoginModal(true);
      return;
    }
    const topic = myMailboxTopic || (await deriveMailboxTopic(activeAccount.uuid));
    const ok = await publishToNtfy(topic, {
      type: 'dm_test',
      id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderUuid: activeAccount.uuid,
      senderName: activeAccount.username,
      ts: Date.now(),
    });
    if (ok) {
      playSound('notify');
      notify('P2Pローカル通信 & ntfy.sh リレー接続 OK');
    } else {
      playSound('toggleOn');
      notify('ローカルP2P通信（サーバー不要）は利用可能です。外部リレー(ntfy.sh)は現在応答なし');
    }
  };

  const handleRemoveFriend = (friend: FriendEntry) => {
    const fKey = (friend.uuid || friend.id).toLowerCase();
    setFriends((prev) =>
      prev.filter((f) => (f.uuid || f.id).toLowerCase() !== fKey && f.id.toLowerCase() !== friend.id.toLowerCase())
    );
    if (activeAccount) {
      const canon = canonicalDmKey(activeAccount.uuid, friend.uuid || friend.id).toLowerCase();
      const sel = selectedChatChannelId.toLowerCase();
      if (sel === canon || sel === `dm:${fKey}` || sel === `dm:${friend.id.toLowerCase()}`) {
        setSelectedChatChannelId(canonicalDmKey(activeAccount.uuid, FROST_AI_FRIEND_UUID));
      }
    }
    playSound('toggleOff');
    notify(`${friend.mcid} さんをフレンドから削除しました`);
  };

  const handleBlockUser = (target: { uuid: string; name: string }) => {
    const key = target.uuid.toLowerCase();
    setBlockedUsers((prev) => {
      if (prev.some((b) => b.uuid.toLowerCase() === key)) return prev;
      return [
        { uuid: target.uuid, name: target.name, blockedAt: new Date().toISOString() },
        ...prev,
      ];
    });
    setFriends((prev) =>
      prev.filter((f) => (f.uuid || f.id).toLowerCase() !== key)
    );
    setFriendRequests((prev) =>
      prev.filter((r) => (r.uuid || '').toLowerCase() !== key)
    );
    setIncomingCall((prev) =>
      prev && prev.callerUuid.toLowerCase() === key ? null : prev
    );
    if (activeAccount) {
      const canon = canonicalDmKey(activeAccount.uuid, target.uuid).toLowerCase();
      const sel = selectedChatChannelId.toLowerCase();
      if (sel === canon || sel === `dm:${key}`) {
        setSelectedChatChannelId(canonicalDmKey(activeAccount.uuid, FROST_AI_FRIEND_UUID));
      }
    }
    playSound('toggleOff');
    notify(`${target.name} さんをブロックしました`);
  };

  const handleUnblockUser = (uuid: string) => {
    const key = uuid.toLowerCase();
    const found = blockedUsersRef.current.find((b) => b.uuid.toLowerCase() === key);
    setBlockedUsers((prev) => prev.filter((b) => b.uuid.toLowerCase() !== key));
    playSound('toggleOn');
    notify(found ? `${found.name} さんのブロックを解除しました` : 'ブロックを解除しました');
  };

  const handleToggleReaction = (channelId: string, messageId: string, emoji: string) => {
    if (!activeAccount) return;
    const myKey = activeAccount.uuid.toLowerCase();
    let action: 'add' | 'remove' = 'add';

    setChatMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const list = [...(m.reactions || [])];
        const idx = list.findIndex((r) => r.emoji === emoji);
        if (idx >= 0 && list[idx].reactedByMe) {
          action = 'remove';
          const cur = list[idx];
          const reactors = (cur.reactors || []).filter((u) => u !== myKey);
          const nextCount = Math.max(0, cur.count - 1);
          if (nextCount === 0) {
            list.splice(idx, 1);
          } else {
            list[idx] = { ...cur, count: nextCount, reactedByMe: false, reactors };
          }
        } else if (idx >= 0) {
          action = 'add';
          const cur = list[idx];
          const reactors = Array.from(new Set([...(cur.reactors || []), myKey]));
          list[idx] = {
            ...cur,
            count: cur.count + 1,
            reactedByMe: true,
            reactors,
          };
        } else {
          action = 'add';
          list.push({
            emoji,
            count: 1,
            reactedByMe: true,
            reactors: [myKey],
          });
        }
        return { ...m, reactions: list };
      })
    );
    playSound('reaction');

    // Sync reaction over ntfy.sh relay for DMs and Groups (skip AI chat)
    if (channelId.includes(FROST_AI_FRIEND_UUID)) return;
    const reactPacket = {
      type: 'msg_react' as const,
      id: `rct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      messageId,
      channelId,
      groupId: channelId.startsWith('group:') ? channelId.slice(6) : undefined,
      emoji,
      action,
      senderUuid: activeAccount.uuid,
      senderName: activeAccount.username,
      ts: Date.now(),
    };
    if (channelId.startsWith('group:')) {
      const grp = groupsRef.current.find((g) => g.id === channelId.slice(6));
      if (grp) {
        void Promise.allSettled(
          grp.members
            .filter((m) => m.uuid.toLowerCase() !== myKey)
            .map(async (m) => {
              const topic = await deriveMailboxTopic(m.uuid);
              await publishToNtfy(topic, reactPacket);
            })
        );
      }
    } else if (channelId.startsWith('dm:')) {
      const raw = channelId.slice(3).toLowerCase();
      const parts = raw.split('__');
      const peerUuid = parts.find((p) => p !== myKey) || raw;
      if (peerUuid && peerUuid !== FROST_AI_FRIEND_UUID) {
        void (async () => {
          const topic = await deriveMailboxTopic(peerUuid);
          await publishToNtfy(topic, reactPacket);
        })();
      }
    }
  };

  const handleSendMessage = async (
    channelId: string,
    content: string,
    options?: {
      sticker?: StickerEntry;
      imageDataUrl?: string;
      imageName?: string;
      videoDataUrl?: string;
      videoSendB64?: string;
      videoName?: string;
      videoMimeType?: string;
      videoSizeBytes?: number;
      shareCard?: ShareCard;
    }
  ) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      return;
    }
    const isAiChat =
      channelId.includes(FROST_AI_FRIEND_UUID) ||
      channelId === `dm:${FROST_AI_FRIEND_UUID}`;

    const rawKey = channelId.startsWith('dm:') ? channelId.slice(3) : '';
    const friend = !isAiChat && rawKey
      ? friendsRef.current.find(
          (f) =>
            f.id.toLowerCase() === rawKey.toLowerCase() ||
            (f.uuid || '').toLowerCase() === rawKey.toLowerCase() ||
            canonicalDmKey(activeAccount.uuid, f.uuid || f.id).toLowerCase() === channelId.toLowerCase()
        )
      : undefined;
    const peerUuid = friend?.uuid || (!rawKey.includes('__') ? rawKey : '');

    const canonicalChannel = isAiChat
      ? canonicalDmKey(activeAccount.uuid, FROST_AI_FRIEND_UUID)
      : peerUuid
      ? canonicalDmKey(activeAccount.uuid, peerUuid)
      : channelId;

    const attachment: ChatMessage['attachment'] = options?.videoDataUrl
      ? {
          id: `att-${Date.now()}`,
          name: options.videoName || 'video.mp4',
          mimeType: options.videoMimeType || 'video/mp4',
          sizeBytes:
            typeof options.videoSizeBytes === 'number'
              ? options.videoSizeBytes
              : Math.round(options.videoDataUrl.length * 0.75),
          kind: 'video',
          dataUrl: options.videoDataUrl,
        }
      : options?.imageDataUrl
      ? {
          id: `att-${Date.now()}`,
          name: options.imageName || 'image.png',
          mimeType: 'image/png',
          sizeBytes: Math.round(options.imageDataUrl.length * 0.75),
          kind: 'image',
          dataUrl: options.imageDataUrl,
        }
      : undefined;

    const localId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localMsg: ChatMessage = {
      id: localId,
      channelId: canonicalChannel,
      senderMcid: activeAccount.username,
      senderUuid: activeAccount.uuid,
      isSelf: true,
      content,
      timestamp: formatNowTime(),
      reactions: [],
      encrypted: Boolean(!isAiChat && friend?.pubKey && identityKeyRef.current),
      attachment,
      sticker: options?.sticker
        ? {
            id: options.sticker.id,
            name: options.sticker.name,
            dataUrl: options.sticker.dataUrl,
          }
        : undefined,
      shareCard: options?.shareCard,
    };

    setChatMessages((prev) => [...prev, localMsg]);
    playSound('chatSend');

    // Broadcast group messages to every member's mailbox (serverless ntfy.sh + local P2P!)
    if (channelId.startsWith('group:')) {
      const gid = channelId.slice(6);
      const grp = groupsRef.current.find((g) => g.id === gid);
      if (grp) {
        const packet = {
          type: 'group_msg',
          id: localId,
          groupId: gid,
          groupName: grp.name,
          senderUuid: activeAccount.uuid,
          senderName: activeAccount.username,
          content,
          timestamp: localMsg.timestamp,
          sticker: localMsg.sticker,
          shareCard: options?.shareCard,
          ts: Date.now(),
        };
        if (JSON.stringify(packet).length <= 3900) {
          void Promise.allSettled(
            grp.members
              .filter((m) => m.uuid.toLowerCase() !== activeAccount.uuid.toLowerCase())
              .map(async (m) => {
                const topic = await deriveMailboxTopic(m.uuid);
                return publishToNtfy(topic, packet);
              })
          );
        } else {
          notify('大容量の画像・スタンプはグループ内の一部にのみ表示されます');
        }
      }
    }

    // Non-blocking YuiClient-style E2EE relay delivery (with <=1024px encrypted PNG attachment support!)
    if (!isAiChat && channelId.startsWith('dm:') && peerUuid && peerUuid !== FROST_AI_FRIEND_UUID) {
      void (async () => {
        const destTopic = await deriveMailboxTopic(peerUuid);
        const onlinePeer = onlinePeersRef.current.find(
          (p) => p.uuid.toLowerCase() === peerUuid.toLowerCase()
        );
        const peerPubKey = friend?.pubKey || onlinePeer?.pubKey;
        const peerAlg = friend?.alg || onlinePeer?.alg || 'X25519';
        const idKey = identityKeyRef.current || (await getOrCreateIdentityKey());

        if (peerPubKey && idKey && options?.imageDataUrl) {
          try {
            const resized = await resizeImageToPng1024(options.imageDataUrl);
            const { ivB64, ctB64 } = await encryptEnvelope(idKey, peerPubKey, peerAlg, {
              v: 1,
              kind: 'dm_img',
              senderUuid: activeAccount.uuid,
              senderName: activeAccount.username,
              senderPubKey: idKey.publicKeyB64,
              alg: idKey.alg,
              ts: Date.now(),
              text: content || undefined,
              fileName: options.imageName || 'image.png',
              mimeType: 'image/png',
              fileB64: bytesToBase64(resized.pngBytes),
            });
            const ok = await publishEncryptedAttachment(
              destTopic,
              {
                type: 'encrypted',
                id: localId,
                senderUuid: activeAccount.uuid,
                senderName: activeAccount.username,
                senderPubKey: idKey.publicKeyB64,
                alg: idKey.alg,
                ivB64,
                ctB64,
                ts: Date.now(),
              },
              `${localId}.frost.enc`
            );
            if (!ok) {
              notify('暗号化画像の送信に失敗しました（ntfy.sh 接続または制限を確認してください）');
            }
          } catch {
            notify('画像の暗号化に失敗しました');
          }
          return;
        }

        if (peerPubKey && idKey && options?.videoDataUrl) {
          const rawB64 =
            options.videoSendB64 ||
            (options.videoDataUrl.startsWith('data:')
              ? options.videoDataUrl.slice(options.videoDataUrl.indexOf(',') + 1)
              : '');
          if (!rawB64) {
            return;
          }
          try {
            notify('動画を暗号化して送信中...');
            const { ivB64, ctB64 } = await encryptEnvelope(idKey, peerPubKey, peerAlg, {
              v: 1,
              kind: 'dm_img',
              senderUuid: activeAccount.uuid,
              senderName: activeAccount.username,
              senderPubKey: idKey.publicKeyB64,
              alg: idKey.alg,
              ts: Date.now(),
              text: content || undefined,
              fileName: options.videoName || 'video.mp4',
              mimeType: options.videoMimeType || 'video/mp4',
              fileB64: rawB64,
            });
            const ok = await publishEncryptedAttachment(
              destTopic,
              {
                type: 'encrypted',
                id: localId,
                senderUuid: activeAccount.uuid,
                senderName: activeAccount.username,
                senderPubKey: idKey.publicKeyB64,
                alg: idKey.alg,
                ivB64,
                ctB64,
                ts: Date.now(),
              },
              `${localId}.frost.enc`
            );
            if (ok) {
              notify('暗号化動画を送信しました');
            } else {
              notify('暗号化動画の送信に失敗しました（サイズ超過または通信制限）');
            }
          } catch {
            notify('動画の暗号化に失敗しました');
          }
          return;
        }

        if (peerPubKey && idKey && !options?.sticker && !options?.shareCard && !options?.imageDataUrl && !options?.videoDataUrl) {
          try {
            const { ivB64, ctB64 } = await encryptEnvelope(idKey, peerPubKey, peerAlg, {
              v: 1,
              kind: 'dm',
              senderUuid: activeAccount.uuid,
              senderName: activeAccount.username,
              senderPubKey: idKey.publicKeyB64,
              alg: idKey.alg,
              ts: Date.now(),
              text: content,
            });
            const packet = {
              type: 'encrypted',
              id: localId,
              senderUuid: activeAccount.uuid,
              senderName: activeAccount.username,
              senderPubKey: idKey.publicKeyB64,
              alg: idKey.alg,
              ivB64,
              ctB64,
              ts: Date.now(),
            };
            const ok =
              JSON.stringify(packet).length <= 3900
                ? await publishToNtfy(destTopic, packet)
                : await publishEncryptedAttachment(destTopic, packet, `${localId}.frost.enc`);
            if (!ok) {
              notify('DM送信に失敗しました（ローカルP2Pのみ配送済み・ntfy.sh 制限/オフラインを確認）');
            }
          } catch {
            notify('暗号化DMの送信に失敗しました');
          }
        } else {
          const payload = {
            type: 'dm_plain',
            id: localId,
            channelId: canonicalChannel,
            senderUuid: activeAccount.uuid,
            senderName: activeAccount.username,
            content,
            timestamp: localMsg.timestamp,
            sticker: localMsg.sticker,
            shareCard: options?.shareCard,
            ts: Date.now(),
          };
          if (JSON.stringify(payload).length <= 3900) {
            const ok = await publishToNtfy(destTopic, payload);
            if (!ok) {
              notify('DM送信に失敗しました（ローカルP2Pのみ配送済み・ntfy.sh 接続を確認）');
            }
          } else {
            notify('大容量の画像・スタンプはこの端末にのみ保存しました');
          }
        }
      })();
    }

    // Best-effort optional mirror when running on web server
    if (!isFileProtocol()) {
      void fetch(apiUrl('/api/social/message'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: canonicalChannel,
          senderUuid: activeAccount.uuid,
          senderName: activeAccount.username,
          content,
          attachment: attachment?.kind === 'video' ? undefined : attachment,
          sticker: localMsg.sticker,
          shareCard: options?.shareCard,
        }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }

    // Instant non-blocking AI reply (local smart engine guaranteed in <100ms if server offline!)
    if (isAiChat && content.trim()) {
      const targetInst = activeInstance || runningInstance || instances[0] || undefined;
      const historyForAi = chatMessages
        .filter((m) => m.channelId === canonicalChannel)
        .slice(-8)
        .map((m) => ({
          role: m.isSelf ? ('user' as const) : ('assistant' as const),
          content: m.content,
        }));
      const navAny = navigator as Navigator & { deviceMemory?: number };
      const aiContext = {
        instances: instances.map((i) => ({
          id: i.id,
          name: i.name,
          mcVersion: i.mcVersion,
          loader: i.loader,
          maxRamMb: i.settings.maxRamMb,
          modsCount: i.mods.length,
        })),
        activeInstance: targetInst
          ? {
              id: targetInst.id,
              name: targetInst.name,
              mcVersion: targetInst.mcVersion,
              loader: targetInst.loader,
              loaderVersion: targetInst.loaderVersion,
              minRamMb: targetInst.settings.minRamMb,
              maxRamMb: targetInst.settings.maxRamMb,
              mods: targetInst.mods.slice(0, 40).map((m) => m.name),
              recentLogs: targetInst.logs.slice(-20).map((l) => `[${l.level}] ${l.message}`),
            }
          : undefined,
        deviceMemoryGb: navAny.deviceMemory || undefined,
        hardwareThreads: navigator.hardwareConcurrency || undefined,
      };

      void (async () => {
        let replyPayload: { reply: string; recommendedConfig?: RecommendedConfigPatch } | null = null;
        let serverErrorText: string | null = null;
        try {
          const ytMatch = content.match(
            /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
          );
          const hasMediaInspect = Boolean(options?.imageDataUrl || ytMatch);
          const res = await fetch(
            apiUrl(hasMediaInspect ? '/api/ai/inspect-media' : '/api/ai/chat'),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(
                hasMediaInspect
                  ? {
                      prompt: content,
                      imageDataUrl: options?.imageDataUrl,
                      youtubeUrl: ytMatch ? ytMatch[0] : undefined,
                      language,
                    }
                  : {
                      message: content,
                      history: historyForAi,
                      userUuid: activeAccount.uuid,
                      userName: activeAccount.username,
                      language,
                      context: aiContext,
                    }
              ),
              signal: AbortSignal.timeout(40000),
            }
          );
          if (res.ok) {
            replyPayload = (await res.json()) as {
              reply: string;
              recommendedConfig?: RecommendedConfigPatch;
            };
          } else {
            const errBody = (await res.json().catch(() => ({}))) as {
              error?: string;
              youtube?: { title?: string; author_name?: string } | null;
            };
            const localReply = generateLocalAiReply(content, language, aiContext);
            const ytNote = errBody.youtube?.title
              ? `\n📺 検出した動画: 「${errBody.youtube.title}」 (${errBody.youtube.author_name || 'YouTube'})`
              : '';
            const reason =
              res.status === 429
                ? 'オンラインAIの制限に到達したため'
                : 'オンラインAI未接続のため';
            replyPayload = {
              reply: `${localReply.reply}${ytNote}\n\n（※${reason}、ローカル診断エンジンで応答しました）`,
              recommendedConfig: localReply.recommendedConfig,
            };
          }
        } catch {
          // Truly offline / unreachable — use local diagnostic fallback clearly marked
        }
        const finalAi =
          replyPayload ||
          (serverErrorText
            ? { reply: `⚠ ${serverErrorText}` }
            : generateLocalAiReply(content, language, aiContext));
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          channelId: canonicalChannel,
          senderMcid: FROST_AI_FRIEND_NAME,
          senderUuid: FROST_AI_FRIEND_UUID,
          isSelf: false,
          content: finalAi.reply,
          timestamp: formatNowTime(),
          reactions: [],
          recommendedConfig: finalAi.recommendedConfig,
        };
        setChatMessages((prev) => [...prev, aiMsg]);
        playSound('notify');
      })();
    }
  };

  const handleApplyAiConfig = (patch: RecommendedConfigPatch) => {
    const targetId = patch.instanceId || instances[0]?.id;
    if (!targetId) {
      notify('適用先のインスタンスがありません');
      return;
    }
    setInstances((prev) =>
      prev.map((i) => {
        if (i.id !== targetId) return i;
        return {
          ...i,
          settings: {
            ...i.settings,
            minRamMb: patch.minRamMb ?? i.settings.minRamMb,
            maxRamMb: patch.maxRamMb ?? i.settings.maxRamMb,
            jvmPreset: patch.jvmPreset ?? i.settings.jvmPreset,
            jvmArgs: patch.jvmArgs ?? i.settings.jvmArgs,
          },
        };
      })
    );
    if (patch.fpsBoostProfile) {
      setClientModeConfig((prev) => ({
        ...prev,
        fpsBoostProfile: patch.fpsBoostProfile!,
      }));
    }
    playSound('modInstall');
    notify(`おすすめ設定を適用しました: ${patch.summary}`);
  };

  const handleApplyFpsPresetToInstance = (
    instanceId: string,
    profile: FpsBoostProfile
  ) => {
    const preset = FPS_BOOST_PRESETS.find((p) => p.id === profile);
    if (!preset) return;
    setInstances((prev) =>
      prev.map((i) =>
        i.id === instanceId
          ? {
              ...i,
              clientModeEnabled: true,
              settings: {
                ...i.settings,
                jvmArgs: preset.jvmArgs || i.settings.jvmArgs,
                jvmPreset: profile === 'high_spec' ? 'zgc' : 'aikars',
              },
            }
          : i
      )
    );
    playSound('toggleOn');
    notify(`FPSブースト「${preset.label}」をインスタンスへ適用しました`);
  };

  const handleImportSharedCard = (card: ShareCard) => {
    if (card.kind === 'game_invite') {
      const p = card.payload || {};
      const gameId = String(p.gameId || 'ninjahope');
      const roomId = String(p.roomId || '');
      const hostName = String(p.hostName || 'フレンド');
      const maxPlayers = typeof p.maxPlayers === 'number' ? p.maxPlayers : 2;
      if (!roomId) {
        notify('招待ルーム情報が見つかりませんでした');
        return;
      }
      setPendingGameInvite({
        gameId,
        gameTitle: card.title,
        roomId,
        hostName,
        maxPlayers,
        ts: Date.now(),
      });
      navigate('games');
      playSound('modInstall');
      notify(`「${card.title}」の招待を承諾しました！`);
      return;
    }
    if (card.kind === 'instance') {
      const created = createInstanceRecord({
        name: `${card.title} (共有)`,
        mcVersion: card.mcVersion || '26.4.1',
        loader: card.loader || 'fabric',
        iconPreset: 'frost',
        autoInstallDeps: true,
      });
      setInstances((prev) => [created, ...prev]);
      navigate('instance', created.id);
      playSound('modInstall');
      notify(`共有インスタンス「${card.title}」を取り込みました`);
    } else if (card.kind === 'mod') {
      navigate('discover');
      notify(`MOD「${card.title}」を検索タブで確認してください`);
    } else {
      navigate('worlds');
      notify(`ワールド「${card.title}」の情報を受け取りました`);
    }
  };

  const handleSendGameInvite = async (payload: GameInviteSendPayload) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      notify('招待を送信するにはMicrosoftアカウントでログインしてください');
      return;
    }
    const targetChannel =
      payload.targetType === 'group'
        ? `group:${payload.targetId}`
        : canonicalDmKey(activeAccount.uuid, payload.targetId);
    const card: ShareCard = {
      kind: 'game_invite',
      title: payload.gameTitle,
      subtitle: `${activeAccount.username} があなたを「${payload.gameTitle}」に招待しました（クリックして参加）`,
      payload: {
        gameId: payload.gameId,
        gameTitle: payload.gameTitle,
        roomId: payload.roomId,
        hostUuid: activeAccount.uuid,
        hostName: activeAccount.username,
        maxPlayers: payload.maxPlayers,
        targetType: payload.targetType,
        targetId: payload.targetId,
        targetName: payload.targetName,
      },
    };
    await handleSendMessage(
      targetChannel,
      `🎮 ${payload.gameTitle} の招待を送りました！（最大${payload.maxPlayers}人）`,
      { shareCard: card }
    );
  };

  const handleShareCard = (card: ShareCard) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      notify('共有するにはMicrosoftアカウントでログインしてください');
      return;
    }
    const targetChannel =
      selectedChatChannelId && selectedChatChannelId.startsWith('dm:')
        ? selectedChatChannelId
        : canonicalDmKey(activeAccount.uuid, FROST_AI_FRIEND_UUID);
    setSelectedChatChannelId(targetChannel);
    void handleSendMessage(
      targetChannel,
      `${card.title} を共有しました`,
      { shareCard: card }
    );
    navigate('social');
    notify(`「${card.title}」をチャットに共有しました`);
  };

  const handleDownloadFullZip = async () => {
    notify('デスクトップソースZIPを準備中...');
    try {
      const res = await fetch(apiUrl('/api/download-full-project'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: 'Frostlauncher',
          instances,
          discordRpc,
        }),
      });
      if (!res.ok) throw new Error('ZIP生成に失敗しました');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Frostlauncher-v2.1-source.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      playSound('downloadDone');
      notify('修正版ソースZIP（GitHub Actions付）をダウンロードしました');
    } catch {
      notify('ソースZIPの生成に失敗しました');
    }
  };

  // Voice Chat (1-on-1 direct call via WebRTC)
  const stopMicStream = useCallback(() => {
    if (rtcSessionRef.current) {
      rtcSessionRef.current.stop();
      rtcSessionRef.current = null;
    }
    setVcParticipants([]);
    if (rafRef.current) {
      window.clearInterval(rafRef.current);
      rafRef.current = null;
    }
    if (micHandleRef.current) {
      micHandleRef.current.dispose();
      micHandleRef.current = null;
      mediaStreamRef.current = null;
    } else if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVcMicLevel(0);
    setVcLocalScreenStream(null);
    setVcRemoteScreens([]);
  }, []);

  const joinVoiceRoom = async (
    roomId: string,
    label: string,
    notifyTargets: string[] = [],
    isGroup = false,
    groupName?: string
  ) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      notify('通話するにはログインしてください');
      return;
    }
    vcCalleeUuidsRef.current = notifyTargets;
    setActiveVcRoomId(roomId);
    setActiveVcLabel(label);
    playSound('vcJoin');

    if (notifyTargets.length > 0) {
      notify(`${label} に発信中...`);
      void Promise.allSettled(
        notifyTargets.map(async (targetUuid) => {
          const topic = await deriveMailboxTopic(targetUuid);
          await publishToNtfy(topic, {
            type: 'vc_invite',
            id: `vci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            roomId,
            callerUuid: activeAccount.uuid,
            callerName: activeAccount.username,
            isGroup,
            groupName,
            ts: Date.now(),
          });
        })
      );
    } else {
      notify(`${label} の通話に参加しました`);
    }

    stopMicStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('この環境ではマイク入力を利用できません');
      return;
    }
    try {
      const handle = await createProcessedMicHandle(audioDevices);
      micHandleRef.current = handle;
      const stream = handle.stream;
      stream.getAudioTracks().forEach((t) => (t.enabled = !vcMuted && !vcDeafened));
      mediaStreamRef.current = stream;

      const session = new RtcVcSession({
        roomId,
        localStream: stream,
        uuid: activeAccount.uuid,
        name: activeAccount.username,
        muted: vcMuted,
        deafened: vcDeafened,
        speakerDeviceId: audioDevices.speakerDeviceId || undefined,
        initialPeerVolumes: vcPeerVolumes,
        preferOffer: notifyTargets.length > 0,
        onParticipants: (list) => setVcParticipants(list),
        onError: (msg) => notify(msg),
        onMicLevel: (lvl) => setVcMicLevel(lvl),
        onLocalScreenStream: (s) => setVcLocalScreenStream(s),
        onRemoteScreenStream: (peerId, name, s) => {
          setVcRemoteScreens((prev) => {
            const filtered = prev.filter((item) => item.peerId !== peerId);
            return s ? [...filtered, { peerId, name, stream: s }] : filtered;
          });
        },
        onSoundboardPlayed: (senderName, soundName) => {
          notify(`🔊 ${senderName} がサウンド「${soundName}」を再生`);
        },
      });
      rtcSessionRef.current = session;
      session.start();
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        notify('マイクへのアクセスが許可されていません（OS/アプリ設定をご確認ください）');
      } else if (errName === 'NotFoundError') {
        notify('使用できるマイクが見つかりませんでした');
      } else {
        notify(`マイクを開始できませんでした${errName ? ` (${errName})` : ''}`);
      }
    }
  };

  const handleStartDirectCall = async (friendOrRoomId: FriendEntry | string) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      notify('通話するにはログインしてください');
      return;
    }
    if (typeof friendOrRoomId === 'string') {
      await joinVoiceRoom(friendOrRoomId, friendOrRoomId, []);
      return;
    }
    const targetUuid = friendOrRoomId.uuid || friendOrRoomId.id;
    const roomId = canonicalDmKey(activeAccount.uuid, targetUuid);
    await joinVoiceRoom(roomId, friendOrRoomId.mcid, targetUuid ? [targetUuid] : [], false);
  };

  const handleStartGroupCall = async (group: GroupEntry) => {
    if (!activeAccount) {
      setShowLoginModal(true);
      return;
    }
    const roomId = `group:${group.id}`;
    const targets = group.members
      .map((m) => m.uuid)
      .filter((u) => u.toLowerCase() !== activeAccount.uuid.toLowerCase());
    await joinVoiceRoom(roomId, group.name, targets, true, group.name);
  };

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall) return;
    const invite = incomingCall;
    setIncomingCall(null);
    clearRingtone();
    await joinVoiceRoom(
      invite.roomId,
      invite.isGroup && invite.groupName ? invite.groupName : invite.callerName,
      []
    );
  };

  const handleDeclineIncomingCall = () => {
    if (!incomingCall || !activeAccount) {
      setIncomingCall(null);
      return;
    }
    const invite = incomingCall;
    setIncomingCall(null);
    clearRingtone();
    playSound('toggleOff');
    void (async () => {
      const topic = await deriveMailboxTopic(invite.callerUuid);
      await publishToNtfy(topic, {
        type: 'vc_decline',
        id: `vcd-${Date.now()}`,
        roomId: invite.roomId,
        senderUuid: activeAccount.uuid,
        senderName: activeAccount.username,
        ts: Date.now(),
      });
    })();
  };

  const handleLeaveVc = () => {
    const leavingRoom = activeVcRoomId;
    const targets = [...vcCalleeUuidsRef.current];
    vcCalleeUuidsRef.current = [];
    if (leavingRoom && activeAccount && targets.length > 0 && vcParticipants.length <= 1) {
      void Promise.allSettled(
        targets.map(async (u) => {
          const topic = await deriveMailboxTopic(u);
          await publishToNtfy(topic, {
            type: 'vc_cancel',
            id: `vcc-${Date.now()}`,
            roomId: leavingRoom,
            senderUuid: activeAccount.uuid,
            senderName: activeAccount.username,
            ts: Date.now(),
          });
        })
      );
    }
    stopMicStream();
    setActiveVcRoomId(null);
    setActiveVcLabel('');
    playSound('vcLeave');
    notify('通話を終了しました');
  };

  const handleToggleMute = () => {
    setVcMuted((prev) => {
      const next = !prev;
      if (mediaStreamRef.current) {
        mediaStreamRef.current
          .getAudioTracks()
          .forEach((t) => (t.enabled = !next && !vcDeafened));
      }
      rtcSessionRef.current?.setMuted(next);
      playSound(next ? 'mute' : 'unmute');
      return next;
    });
  };

  const handleToggleDeafen = () => {
    setVcDeafened((prev) => {
      const next = !prev;
      if (next) {
        preDeafenMutedRef.current = vcMuted;
        setVcMuted(true);
        rtcSessionRef.current?.setDeafened(true);
        rtcSessionRef.current?.setMuted(true);
        playSound('deafen');
      } else {
        const restoreMute = preDeafenMutedRef.current;
        setVcMuted(restoreMute);
        rtcSessionRef.current?.setDeafened(false);
        rtcSessionRef.current?.setMuted(restoreMute);
        playSound('undeafen');
      }
      return next;
    });
  };

  const handleChangeMicDevice = async (deviceId: string) => {
    const nextCfg = { ...audioDevices, micDeviceId: deviceId };
    setAudioDevices(nextCfg);
    if (!rtcSessionRef.current || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const nextHandle = await createProcessedMicHandle(nextCfg);
      const prevHandle = micHandleRef.current;
      micHandleRef.current = nextHandle;
      await rtcSessionRef.current.replaceMicStream(nextHandle.stream);
      mediaStreamRef.current = nextHandle.stream;
      prevHandle?.dispose();
      notify('マイクを切り替えました');
    } catch {
      notify('選択したマイクに切り替えできませんでした');
    }
  };

  const handleChangeSpeakerDevice = (deviceId: string) => {
    setAudioDevices((prev) => ({ ...prev, speakerDeviceId: deviceId }));
    void applyOutputDevice(deviceId);
    rtcSessionRef.current?.setSpeakerDevice(deviceId);
    notify('スピーカーを切り替えました');
  };

  // Friend Groups (Discord-style Group DM + Group VC over serverless ntfy.sh)
  const handleCreateGroup = async (name: string, memberUuids: string[]) => {
    if (!activeAccount) return;
    const trimmed = name.trim().slice(0, 32);
    if (!trimmed) {
      notify('グループ名を入力してください');
      return;
    }
    const members = [
      { uuid: activeAccount.uuid, name: activeAccount.username },
      ...memberUuids
        .map((u) => {
          const f = friendsRef.current.find((fr) => (fr.uuid || fr.id).toLowerCase() === u.toLowerCase());
          return f ? { uuid: f.uuid || f.id, name: f.mcid } : null;
        })
        .filter((x): x is { uuid: string; name: string } => Boolean(x)),
    ];
    const groupId = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: GroupEntry = {
      id: groupId,
      name: trimmed,
      creatorUuid: activeAccount.uuid,
      members,
      unreadCount: 0,
      createdAt: new Date().toISOString(),
    };
    setGroups((prev) => [entry, ...prev]);
    setSelectedChatChannelId(`group:${groupId}`);
    playSound('modInstall');
    notify(`グループ「${trimmed}」を作成しました`);

    void Promise.allSettled(
      members
        .filter((m) => m.uuid.toLowerCase() !== activeAccount.uuid.toLowerCase())
        .map(async (m) => {
          const topic = await deriveMailboxTopic(m.uuid);
          await publishToNtfy(topic, {
            type: 'group_invite',
            id: `gi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            groupId,
            groupName: trimmed,
            creatorUuid: activeAccount.uuid,
            creatorName: activeAccount.username,
            members,
            ts: Date.now(),
          });
        })
    );
  };

  const handleAddGroupMember = async (groupId: string, friend: FriendEntry) => {
    if (!activeAccount) return;
    const grp = groupsRef.current.find((g) => g.id === groupId);
    if (!grp) return;
    const fUuid = friend.uuid || friend.id;
    if (grp.members.some((m) => m.uuid.toLowerCase() === fUuid.toLowerCase())) {
      notify(`${friend.mcid} さんは既に参加しています`);
      return;
    }
    const nextMembers = [...grp.members, { uuid: fUuid, name: friend.mcid }];
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, members: nextMembers } : g))
    );
    notify(`${friend.mcid} さんを「${grp.name}」に招待しました`);
    void Promise.allSettled(
      nextMembers
        .filter((m) => m.uuid.toLowerCase() !== activeAccount.uuid.toLowerCase())
        .map(async (m) => {
          const topic = await deriveMailboxTopic(m.uuid);
          await publishToNtfy(topic, {
            type: 'group_invite',
            id: `gi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            groupId,
            groupName: grp.name,
            creatorUuid: activeAccount.uuid,
            creatorName: activeAccount.username,
            members: nextMembers,
            ts: Date.now(),
          });
        })
    );
  };

  const handleLeaveGroup = (groupId: string) => {
    if (!activeAccount) return;
    const grp = groupsRef.current.find((g) => g.id === groupId);
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
    if (selectedChatChannelId === `group:${groupId}`) {
      setSelectedChatChannelId('');
    }
    if (grp) {
      void Promise.allSettled(
        grp.members
          .filter((m) => m.uuid.toLowerCase() !== activeAccount.uuid.toLowerCase())
          .map(async (m) => {
            const topic = await deriveMailboxTopic(m.uuid);
            await publishToNtfy(topic, {
              type: 'group_leave',
              id: `gl-${Date.now()}`,
              groupId,
              senderUuid: activeAccount.uuid,
              senderName: activeAccount.username,
              ts: Date.now(),
            });
          })
      );
      notify(`グループ「${grp.name}」から退出しました`);
    }
  };

  const handleLogin = (accData: {
    username: string;
    uuid: string;
    type: 'microsoft';
  }) => {
    const existing = accounts.find(
      (a) => a.uuid.toLowerCase() === accData.uuid.toLowerCase()
    );
    if (existing) {
      setAccounts((prev) =>
        prev.map((a) => ({ ...a, active: a.id === existing.id }))
      );
    } else {
      const created: MinecraftAccount = {
        id: `acc-${Date.now()}`,
        username: accData.username,
        uuid: accData.uuid,
        type: 'microsoft',
        skinColor: '#151922',
        accentColor: '#2F8CFF',
        cape: 'none',
        gradient: ['#38BDF8', '#2563EB'],
        active: true,
      };
      setAccounts((prev) => [
        ...prev.map((a) => ({ ...a, active: false })),
        created,
      ]);
    }
    setShowLoginModal(false);
    playSound('accountSwitch');
    notify(`${accData.username}（Microsoft認証）でログインしました`);
  };

  const handleLogout = () => {
    const desktop = getFrostDesktop();
    if (desktop) void desktop.logoutMicrosoft();
    setAccounts([]);
    setOnlinePeers([]);
    playSound('toggleOff');
    notify('ログアウトしました');
  };

  const handleResetAllData = () => {
    localStorage.removeItem(STORAGE_KEY);
    const desktop = getFrostDesktop();
    if (desktop) void desktop.logoutMicrosoft();
    setInstances([]);
    setServers([]);
    setAccounts([]);
    setDiscordRpc(INITIAL_DISCORD_RPC);
    setSkins([]);
    setVcRooms([]);
    setFriends([]);
    setFriendRequests([]);
    setChatMessages([]);
    setStickers([]);
    setOnlinePeers([]);
    setTheme(DEFAULT_THEME_CONFIG);
    setLayout(DEFAULT_LAYOUT_CONFIG);
    setLanguage('ja');
    setDateOverride(DEFAULT_DATE_OVERRIDE);
    setClientModeConfig(DEFAULT_CLIENT_MODE_CONFIG);
    setRunningInstanceId(null);
    setRunningServerId(null);
    navigate('home');
    notify('初期状態（ログアウト・空）にリセットしました');
  };

  const totalUnreadSocial =
    friends.reduce((sum, f) => sum + (f.unreadCount || 0), 0) +
    groups.reduce((sum, g) => sum + (g.unreadCount || 0), 0) +
    friendRequests.filter((r) => r.direction === 'incoming').length;

  const isSidebar =
    layout.navPosition === 'left' || layout.navPosition === 'right';

  const navBar = (
    <TitleBar
      section={current.section}
      activeInstance={activeInstance}
      runningInstance={runningInstance}
      activeAccount={activeAccount}
      activeSkin={skins.find((s) => s.active) || skins[0] || null}
      vcConnected={Boolean(activeVcRoomId)}
      unreadCount={totalUnreadSocial}
      soundEnabled={soundConfig.enabled}
      installQueueCount={resolvingProjectId ? 1 : 0}
      language={language}
      layout={layout}
      dateOverride={dateOverride}
      onNavigate={(sec) => navigate(sec)}
      onToggleSound={() => {
        const next = !soundConfig.enabled;
        updateSoundConfig({ ...soundConfig, enabled: next });
        if (next) playSound('toggleOn', true);
      }}
      onStopRunning={handleStopRunning}
      onForceKillRunning={() => void handleForceKillRunning()}
      onOpenRunning={() =>
        runningInstance && navigate('instance', runningInstance.id)
      }
      onOpenLogin={() => {
        playSound('click');
        setShowLoginModal(true);
      }}
      onOpenDownload={getFrostDesktop() ? undefined : () => navigate('download')}
      onOpenNewWindow={
        getFrostDesktop()?.openNewProfileWindow
          ? () => void getFrostDesktop()!.openNewProfileWindow!()
          : undefined
      }
    />
  );

  const isBrowserLanding = current.section === 'download' && !getFrostDesktop();

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex bg-frost-bg text-[#F2F5FA] ${
        isSidebar && !isBrowserLanding ? 'flex-row' : 'flex-col'
      }`}
    >
      {!isBrowserLanding && layout.navPosition !== 'right' && navBar}

      <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-frost-bg">
        {current.section === 'home' && (
          <HomeView
            instances={instances}
            runningInstanceId={runningInstanceId}
            accounts={accounts}
            activeAccount={activeAccount}
            friends={friends}
            pendingRequestCount={
              friendRequests.filter((r) => r.direction === 'incoming').length
            }
            discordRpc={discordRpc}
            discordStatus={discordStatus}
            activeSessionSeconds={activeSessionSeconds}
            vcRooms={vcRooms}
            activeVcRoomId={activeVcRoomId}
            vcMuted={vcMuted}
            vcMicLevel={vcMicLevel}
            language={language}
            layout={layout}
            dateOverride={dateOverride}
            onLaunch={(id) => void handleLaunch(id)}
            onStop={handleStopRunning}
            onForceKill={() => void handleForceKillRunning()}
            onOpenInstance={(id) => navigate('instance', id)}
            onOpenFolder={(id) => void handleOpenFolder(id)}
            onTogglePin={(id) =>
              setInstances((prev) =>
                prev.map((i) =>
                  i.id === id ? { ...i, pinned: !i.pinned } : i
                )
              )
            }
            onNewInstance={() => {
              playSound('click');
              setShowNewInstance(true);
            }}
            onOpenModpackModal={() => {
              playSound('click');
              setShowModpackModal(true);
            }}
            onDuplicateInstance={handleDuplicateInstance}
            onDeleteInstance={(id) => {
              const target = instances.find((i) => i.id === id);
              setInstances((prev) => prev.filter((i) => i.id !== id));
              const desktop = getFrostDesktop();
              if (desktop?.deleteInstance) {
                void desktop.deleteInstance(id);
              }
              if (runningInstanceId === id) setRunningInstanceId(null);
              if (current.instanceId === id) navigate('home');
              playSound('toggleOff');
              if (target) notify(`${target.name}（フォルダ含む）を削除しました`);
            }}
            onExportMrpack={(id) => {
              const inst = instances.find((i) => i.id === id);
              if (inst) {
                void exportInstanceMrpack(inst).then(() => {
                  playSound('modInstall');
                  notify(`${inst.name}.mrpack をダウンロードしました`);
                });
              }
            }}
            onSelectAccount={(id) => {
              setAccounts((prev) =>
                prev.map((a) => ({ ...a, active: a.id === id }))
              );
              playSound('accountSwitch');
            }}
            onLogout={handleLogout}
            onOpenAddAccount={() => setShowLoginModal(true)}
            onAddFriendPrompt={() => navigate('social')}
            onOpenFriendChat={(friendId) => {
              const f = friends.find((x) => x.id === friendId);
              if (activeAccount && f?.uuid) {
                setSelectedChatChannelId(
                  canonicalDmKey(activeAccount.uuid, f.uuid)
                );
              } else {
                setSelectedChatChannelId(`dm:${friendId}`);
              }
              navigate('social');
            }}
            onOpenSocialView={() => navigate('social')}
            onOpenSettings={() => navigate('settings')}
            onJoinVc={(id) => void handleStartDirectCall(id)}
            onLeaveVc={handleLeaveVc}
            onToggleMute={handleToggleMute}
          />
        )}

        {current.section === 'discover' && (
          <DiscoverView
            instances={instances}
            targetInstanceId={discoverTargetId}
            onChangeTargetInstance={setDiscoverTargetId}
            onInstallProject={(hit, inst, explicitVer) =>
              void handleRequestInstall(hit, inst, explicitVer)
            }
            onNewInstance={() => setShowNewInstance(true)}
            onImportLocalModpack={() => setShowModpackModal(true)}
            onShareCard={handleShareCard}
            resolvingProjectId={resolvingProjectId}
          />
        )}

        {current.section === 'servers' && (
          <ServersView
            servers={servers}
            instances={instances}
            runningServerId={runningServerId}
            runningInstanceId={runningInstanceId}
            activeSessionSeconds={activeSessionSeconds}
            onAddServer={(data) => {
              const entry: ServerEntry = {
                id: `srv-${Date.now()}`,
                name: data.name,
                address: data.address,
                instanceId: data.instanceId,
                notes: data.notes,
                totalPlaytimeSeconds: 0,
                sessionCount: 0,
                addedAt: new Date().toISOString(),
              };
              setServers((prev) => [entry, ...prev]);
              playSound('click');
              notify(`サーバー「${entry.name}」を追加しました`);
            }}
            onUpdateServer={(id, patch) => {
              setServers((prev) =>
                prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
              );
            }}
            onDeleteServer={(id) => {
              const target = servers.find((s) => s.id === id);
              if (runningServerId === id) setRunningServerId(null);
              setServers((prev) => prev.filter((s) => s.id !== id));
              playSound('toggleOff');
              if (target) notify(`サーバー「${target.name}」を削除しました`);
            }}
            onJoinServer={(srv) => {
              const instId = srv.instanceId || instances[0]?.id;
              if (!instId) {
                setShowNewInstance(true);
                notify('参加する前にインスタンスを作成してください');
                return;
              }
              void handleLaunch(instId, undefined, srv.address, srv.id);
            }}
            onStopRunning={handleStopRunning}
            onNewInstance={() => setShowNewInstance(true)}
            onNotify={notify}
          />
        )}

        {current.section === 'instance' && activeInstance && (
          <InstanceDetailView
            instance={activeInstance}
            isRunning={runningInstanceId === activeInstance.id}
            downloadProgress={downloadProgress}
            onSyncDiskMods={handleSyncDiskMods}
            onLaunch={(id, w, s) => void handleLaunch(id, w, s)}
            onStop={handleStopRunning}
            onForceKill={() => void handleForceKillRunning()}
            onOpenFolder={(id, sub) => void handleOpenFolder(id, sub)}
            onDetectJava={(id) => void handleDetectJava(id)}
            onUpdateInstance={(updated) => {
              const prevInst = instances.find((i) => i.id === updated.id);
              setInstances((prev) =>
                prev.map((i) => (i.id === updated.id ? updated : i))
              );
              const desktop = getFrostDesktop();
              if (
                prevInst &&
                prevInst.name !== updated.name &&
                desktop?.renameInstanceFolder
              ) {
                void desktop.renameInstanceFolder({
                  instanceId: updated.id,
                  name: updated.name,
                });
              }
            }}
            onToggleMod={(instId, modId) => {
              const targetInst = instances.find((i) => i.id === instId);
              const targetMod = targetInst?.mods.find((m) => m.id === modId);
              const nextEnabled = targetMod ? !targetMod.enabled : true;
              const desktop = getFrostDesktop();
              if (desktop && targetMod) {
                void desktop.toggleModFile({
                  instanceId: instId,
                  filename: targetMod.filename,
                  relativePath: targetMod.relativePath,
                  enabled: nextEnabled,
                });
              }
              setInstances((prev) =>
                prev.map((i) =>
                  i.id === instId
                    ? {
                        ...i,
                        mods: i.mods.map((m) =>
                          m.id === modId ? { ...m, enabled: nextEnabled } : m
                        ),
                      }
                    : i
                )
              );
            }}
            onToggleAllMods={(instId, enabled) => {
              const targetInst = instances.find((i) => i.id === instId);
              const desktop = getFrostDesktop();
              if (desktop && targetInst) {
                targetInst.mods.forEach((m) => {
                  void desktop.toggleModFile({
                    instanceId: instId,
                    filename: m.filename,
                    relativePath: m.relativePath,
                    enabled,
                  });
                });
              }
              setInstances((prev) =>
                prev.map((i) =>
                  i.id === instId
                    ? { ...i, mods: i.mods.map((m) => ({ ...m, enabled })) }
                    : i
                )
              );
              notify(
                enabled ? '全MODを有効化しました' : '全MODを無効化しました'
              );
            }}
            onRemoveMod={(instId, modId) => {
              const targetInst = instances.find((i) => i.id === instId);
              const targetMod = targetInst?.mods.find((m) => m.id === modId);
              const desktop = getFrostDesktop();
              if (desktop && targetMod) {
                void desktop.removeModFile({
                  instanceId: instId,
                  filename: targetMod.filename,
                  relativePath: targetMod.relativePath,
                  slug: targetMod.slug,
                });
              }
              setInstances((prev) =>
                prev.map((i) =>
                  i.id === instId
                    ? { ...i, mods: i.mods.filter((m) => m.id !== modId) }
                    : i
                )
              );
              notify('項目を削除しました');
            }}
            onClearLogs={(instId) =>
              setInstances((prev) =>
                prev.map((i) => (i.id === instId ? { ...i, logs: [] } : i))
              )
            }
            onAddMods={(instId) => {
              setDiscoverTargetId(instId);
              navigate('discover');
            }}
            onExportMrpack={(id) => {
              const inst = instances.find((i) => i.id === id);
              if (inst) {
                void exportInstanceMrpack(inst).then(() =>
                  notify(`${inst.name}.mrpack をダウンロードしました`)
                );
              }
            }}
            onDeleteInstance={(id) => {
              const target = instances.find((i) => i.id === id);
              setInstances((prev) => prev.filter((i) => i.id !== id));
              const desktop = getFrostDesktop();
              if (desktop?.deleteInstance) {
                void desktop.deleteInstance(id);
              }
              if (runningInstanceId === id) setRunningInstanceId(null);
              navigate('home');
              if (target) notify(`${target.name}（フォルダ含む）を削除しました`);
            }}
            onShareCard={handleShareCard}
            onDuplicateInstance={handleDuplicateInstance}
            onNotify={notify}
          />
        )}

        {current.section === 'social' && (
          <SocialHubView
            activeAccount={activeAccount}
            activeSkin={skins.find((s) => s.active) || skins[0] || null}
            friends={friends}
            groups={groups}
            blockedUsers={blockedUsers}
            friendRequests={friendRequests}
            onlinePeers={onlinePeers}
            messages={chatMessages}
            stickers={stickers}
            instances={instances}
            selectedChannelId={selectedChatChannelId}
            activeVcRoomId={activeVcRoomId}
            activeVcLabel={activeVcLabel}
            vcMuted={vcMuted}
            vcDeafened={vcDeafened}
            vcParticipants={vcParticipants}
            audioDevices={audioDevices}
            language={language}
            onSelectChannel={(chId) => {
              setSelectedChatChannelId(chId);
              if (chId.startsWith('group:')) {
                const gid = chId.slice(6);
                setGroups((prev) =>
                  prev.map((g) => (g.id === gid ? { ...g, unreadCount: 0 } : g))
                );
              } else if (activeAccount && chId.startsWith('dm:')) {
                const raw = chId.slice(3).toLowerCase();
                setFriends((prev) =>
                  prev.map((f) => {
                    const fuuid = (f.uuid || f.id).toLowerCase();
                    const canon = canonicalDmKey(activeAccount.uuid, f.uuid || f.id).slice(3).toLowerCase();
                    return raw === f.id.toLowerCase() || raw === fuuid || raw === canon
                      ? { ...f, unreadCount: 0 }
                      : f;
                  })
                );
              }
            }}
            onSendFriendRequest={(mcid) => void handleSendFriendRequest(mcid)}
            onRespondRequest={(reqId, accept) =>
              void handleRespondRequest(reqId, accept)
            }
            onRemoveFriend={handleRemoveFriend}
            onBlockUser={handleBlockUser}
            onUnblockUser={handleUnblockUser}
            onToggleReaction={handleToggleReaction}
            onSendMessage={handleSendMessage}
            onCreateGroup={(name, memberUuids) => void handleCreateGroup(name, memberUuids)}
            onAddGroupMember={(groupId, friend) => void handleAddGroupMember(groupId, friend)}
            onLeaveGroup={handleLeaveGroup}
            onStartGroupCall={(group) => void handleStartGroupCall(group)}
            onAddSticker={(st) => {
              setStickers((prev) => {
                if (prev.length >= 10) {
                  notify('スタンプは1人10個まで作成できます');
                  return prev;
                }
                playSound('modInstall');
                notify(`スタンプ「${st.name}」を追加しました`);
                return [...prev, st];
              });
            }}
            onDeleteSticker={(id) => {
              setStickers((prev) => prev.filter((s) => s.id !== id));
              notify('スタンプを削除しました');
            }}
            onApplyAiConfig={handleApplyAiConfig}
            onImportSharedCard={handleImportSharedCard}
            onStartDirectCall={(friend) => void handleStartDirectCall(friend)}
            onLeaveVc={handleLeaveVc}
            onToggleMute={handleToggleMute}
            onToggleDeafen={handleToggleDeafen}
            onChangeMicDevice={(id) => void handleChangeMicDevice(id)}
            onChangeSpeakerDevice={handleChangeSpeakerDevice}
            vcPeerVolumes={vcPeerVolumes}
            soundboard={soundboard}
            onChangePeerVolume={(key, vol) => {
              const clamped = Math.max(0, Math.min(2, vol));
              setVcPeerVolumes((prev) => ({ ...prev, [key.toLowerCase()]: clamped }));
              rtcSessionRef.current?.setPeerVolume(key, clamped);
            }}
            onAddSoundboard={(entry) => {
              setSoundboard((prev) => {
                if (prev.length >= 10) {
                  notify('サウンドボードは1人10個まで登録できます');
                  return prev;
                }
                playSound('modInstall');
                notify(`サウンド「${entry.name}」を追加しました`);
                return [...prev, entry];
              });
            }}
            onDeleteSoundboard={(id) => {
              setSoundboard((prev) => prev.filter((s) => s.id !== id));
              notify('サウンドを削除しました');
            }}
            onPlaySoundboard={(entry) => {
              if (!rtcSessionRef.current) {
                const a = new Audio(entry.dataUrl);
                a.volume = 0.85;
                void a.play().catch(() => notify('音声の再生に失敗しました'));
                return;
              }
              void rtcSessionRef.current.playSoundboard(entry.name, entry.dataUrl);
            }}
            onPlaySoundboardPreset={(preset: SoundboardPreset) => {
              if (rtcSessionRef.current) {
                void rtcSessionRef.current.playPresetSoundboard(preset.id, `${preset.emoji} ${preset.name}`);
              } else {
                playSoundboardPreset(preset.id, true);
              }
            }}
            onClearChannelHistory={handleClearChannelHistory}
            onClearAllDmHistory={handleClearAllDmHistory}
            onRefreshOnlinePeers={() => {
              void refreshOnlinePeersNow(true);
              notify('オンライン状況・リレーを再同期しました');
            }}
            onOpenLogin={() => setShowLoginModal(true)}
            onNotify={notify}
            onTestDmRelay={() => void handleTestDmRelay()}
            onCreateVcOffer={async () => {
              if (!rtcSessionRef.current) return null;
              return rtcSessionRef.current.createInviteOfferCode();
            }}
            onAcceptVcOffer={async (code) => {
              if (!rtcSessionRef.current) return null;
              return rtcSessionRef.current.acceptOfferCreateAnswerCode(code);
            }}
            onAcceptVcAnswer={async (code) => {
              if (!rtcSessionRef.current) return false;
              return rtcSessionRef.current.acceptAnswerCode(code);
            }}
            vcLocalScreenStream={vcLocalScreenStream}
            vcRemoteScreens={vcRemoteScreens}
            onStartScreenShare={async (opts) => {
              if (!rtcSessionRef.current) {
                notify('通話に参加してから画面共有を開始してください');
                return false;
              }
              return rtcSessionRef.current.startScreenShare(opts);
            }}
            onStopScreenShare={() => {
              rtcSessionRef.current?.stopScreenShare(true);
              setVcLocalScreenStream(null);
            }}
            onOpenNewWindow={
              getFrostDesktop()?.openNewProfileWindow
                ? () => void getFrostDesktop()!.openNewProfileWindow!()
                : undefined
            }
            profileId={profileId}
          />
        )}

        {current.section === 'games' && (
          <GamesView
            activeAccount={activeAccount}
            activeSkin={skins.find((s) => s.active) || skins[0] || null}
            friends={friends}
            groups={groups}
            pendingGameInvite={pendingGameInvite}
            onClearPendingGameInvite={() => setPendingGameInvite(null)}
            onSendGameInvite={handleSendGameInvite}
            onNotify={notify}
          />
        )}

        {current.section === 'skins' && (
          <SkinsView
            skins={skins}
            language={language}
            onNotify={notify}
            onAddSkin={(skin) => {
              setSkins((prev) => [
                { ...skin, active: true },
                ...prev.map((s) => ({ ...s, active: false })),
              ]);
              playSound('modInstall');
              notify(`スキン「${skin.name}」を追加しました`);
            }}
            onSelectSkin={(id) =>
              setSkins((prev) =>
                prev.map((s) => ({ ...s, active: s.id === id }))
              )
            }
            onUpdateSkin={(id, patch) =>
              setSkins((prev) =>
                prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
              )
            }
            onDeleteSkin={(id) =>
              setSkins((prev) => prev.filter((s) => s.id !== id))
            }
          />
        )}

        {current.section === 'worlds' && (
          <WorldsView
            instances={instances}
            onLaunchWorld={(instId, worldName) =>
              void handleLaunch(instId, worldName)
            }
            onOpenInstance={(instId) => navigate('instance', instId)}
            onUpdateInstance={(updated) =>
              setInstances((prev) =>
                prev.map((i) => (i.id === updated.id ? updated : i))
              )
            }
            onNotify={notify}
          />
        )}

        {current.section === 'download' && (
          <DownloadSiteView
            language={language}
            dateOverride={dateOverride}
            onOpenLauncher={() => navigate('home')}
            onDownloadFullZip={() => void handleDownloadFullZip()}
          />
        )}

        {current.section === 'settings' && (
          <SettingsView
            discordRpc={discordRpc}
            discordStatus={discordStatus}
            runningInstance={runningInstance}
            soundConfig={soundConfig}
            audioDevices={audioDevices}
            shareCurrentServer={shareCurrentServer}
            persistDmHistory={persistDmHistory}
            myMailboxTopic={myMailboxTopic}
            myAlg={identityKey?.alg || 'X25519'}
            myKeyFingerprint={keyFingerprint(identityKey?.publicKeyB64 || '')}
            theme={theme}
            layout={layout}
            language={language}
            dateOverride={dateOverride}
            onUpdateTheme={setTheme}
            onUpdateLayout={setLayout}
            onUpdateLanguage={setLanguage}
            onUpdateDateOverride={setDateOverride}
            onUpdateSoundConfig={updateSoundConfig}
            onUpdateAudioDevices={setAudioDevices}
            onUpdateShareCurrentServer={setShareCurrentServer}
            onUpdatePersistDmHistory={setPersistDmHistory}
            onUpdateDiscordRpc={setDiscordRpc}
            onResetAllData={handleResetAllData}
            onNotify={notify}
          />
        )}
      </main>

      {!isBrowserLanding && layout.navPosition === 'right' && navBar}

      {showNewInstance && (
        <NewInstanceModal
          onClose={() => setShowNewInstance(false)}
          onCreate={handleCreateInstance}
        />
      )}

      {showLoginModal && (
        <LoginModal
          accounts={accounts}
          activeAccount={activeAccount}
          onClose={() => setShowLoginModal(false)}
          onLogin={handleLogin}
          onSelectAccount={(id) =>
            setAccounts((prev) =>
              prev.map((a) => ({ ...a, active: a.id === id }))
            )
          }
          onLogout={handleLogout}
          onOpenExeDownload={() => {
            setShowLoginModal(false);
            navigate('download');
          }}
        />
      )}

      {showModpackModal && (
        <ModpackModal
          instances={instances}
          onClose={() => setShowModpackModal(false)}
          onImportModpack={handleImportModpack}
          onNotify={notify}
        />
      )}

      {pendingInstallPlan && (
        <DependencyConfirmModal
          plan={pendingInstallPlan}
          instanceName={
            instances.find((i) => i.id === pendingInstallPlan.instanceId)
              ?.name || ''
          }
          onClose={() => setPendingInstallPlan(null)}
          onConfirm={confirmInstallPlan}
        />
      )}

      {incomingToast && (
        <button
          onClick={() => {
            if (incomingToast.channelId) {
              setSelectedChatChannelId(incomingToast.channelId);
            }
            navigate('social');
            setIncomingToast(null);
          }}
          className="fixed top-16 right-4 z-50 w-72 text-left rounded-xl bg-frost-surface border border-frost-ice/40 p-3 shadow-2xl space-y-0.5 hover:bg-frost-surface-hover transition-colors"
        >
          <div className="text-xs font-bold text-white truncate">
            {incomingToast.title}
          </div>
          <div className="text-[11px] text-[#C5CEDD] truncate">
            {incomingToast.body}
          </div>
        </button>
      )}

      {/* Discord-style Floating Incoming Call Card */}
      {incomingCall && (
        <div
          role="alertdialog"
          aria-label="着信"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[340px] max-w-[92vw] rounded-2xl bg-[#111621]/95 backdrop-blur-md border border-emerald-400/50 shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-center text-emerald-300 animate-pulse">
                {incomingCall.isGroup ? <Users className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-emerald-300">
                {incomingCall.isGroup ? 'グループ通話の着信' : '音声通話の着信'}
              </div>
              <div className="text-sm font-bold text-white truncate">
                {incomingCall.isGroup && incomingCall.groupName
                  ? incomingCall.groupName
                  : incomingCall.callerName}
              </div>
              {incomingCall.isGroup && (
                <div className="text-[11px] text-[#9AA4B4] truncate">
                  発信: {incomingCall.callerName}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeclineIncomingCall}
              className="flex-1 h-9 rounded-xl bg-red-500/20 hover:bg-red-500/35 border border-red-400/40 text-xs font-bold text-red-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>拒否</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAcceptIncomingCall()}
              className="flex-1 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-[#05150E] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>承諾して参加</span>
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-frost-surface border border-[var(--frost-border-strong)] text-xs font-medium text-white shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
