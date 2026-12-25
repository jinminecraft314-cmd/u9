import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Download,
  FolderOpen,
  Headphones,
  LogIn,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  OctagonX,
  PackagePlus,
  PhoneOff,
  Pin,
  Play,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Square,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  DateOverrideConfig,
  DiscordRpcConfig,
  FriendEntry,
  Instance,
  LanguageCode,
  LayoutConfig,
  MinecraftAccount,
  ModLoader,
  VcRoom,
} from '../types/launcher';
import { t } from '../data/i18n';
import { FROST_HERO_BG_PATH } from '../data/initialInstances';
import { FrostLogo } from './FrostLogo';
import { InstanceIcon } from './InstanceIcon';
import { McAvatar } from './McAvatar';

interface HomeViewProps {
  instances: Instance[];
  runningInstanceId: string | null;
  accounts: MinecraftAccount[];
  activeAccount: MinecraftAccount | null;
  friends: FriendEntry[];
  pendingRequestCount: number;
  discordRpc: DiscordRpcConfig;
  discordStatus?: { status: string; connected: boolean } | null;
  activeSessionSeconds?: number;
  vcRooms: VcRoom[];
  activeVcRoomId: string | null;
  vcMuted: boolean;
  vcMicLevel: number;
  language?: LanguageCode;
  layout?: LayoutConfig;
  dateOverride?: DateOverrideConfig;
  onLaunch: (instanceId: string) => void;
  onStop: () => void;
  onForceKill: () => void;
  onOpenInstance: (instanceId: string) => void;
  onOpenFolder: (instanceId: string) => void;
  onTogglePin: (instanceId: string) => void;
  onNewInstance: () => void;
  onOpenModpackModal: () => void;
  onDuplicateInstance: (instanceId: string) => void;
  onDeleteInstance: (instanceId: string) => void;
  onExportMrpack: (instanceId: string) => void;
  onSelectAccount: (id: string) => void;
  onLogout: () => void;
  onOpenAddAccount: () => void;
  onAddFriendPrompt: () => void;
  onOpenFriendChat: (friendId: string) => void;
  onOpenSocialView: () => void;
  onOpenSettings: () => void;
  onJoinVc: (roomId: string) => void;
  onLeaveVc: () => void;
  onToggleMute: () => void;
}

type SortKey = 'lastPlayed' | 'name' | 'version' | 'mods';

export const HomeView: React.FC<HomeViewProps> = ({
  instances,
  runningInstanceId,
  accounts,
  activeAccount,
  friends,
  pendingRequestCount,
  discordRpc,
  discordStatus,
  activeSessionSeconds = 0,
  vcRooms,
  activeVcRoomId,
  vcMuted,
  vcMicLevel,
  language = 'ja',
  layout,
  dateOverride,
  onLaunch,
  onStop,
  onForceKill,
  onOpenInstance,
  onOpenFolder,
  onTogglePin,
  onNewInstance,
  onOpenModpackModal,
  onDuplicateInstance,
  onDeleteInstance,
  onExportMrpack,
  onSelectAccount,
  onLogout,
  onOpenAddAccount,
  onAddFriendPrompt,
  onOpenFriendChat,
  onOpenSocialView,
  onOpenSettings,
  onJoinVc,
  onLeaveVc,
  onToggleMute,
}) => {
  const [spotlightId, setSpotlightId] = useState<string>(
    () =>
      [...instances].sort((a, b) => b.lastPlayedTimestamp - a.lastPlayedTimestamp)[0]
        ?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('lastPlayed');
  const [loaderFilter, setLoaderFilter] = useState<'all' | ModLoader>('all');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const recentInstances = useMemo(() => {
    return [...instances]
      .sort((a, b) => b.lastPlayedTimestamp - a.lastPlayedTimestamp)
      .slice(0, 6);
  }, [instances]);

  const spotlight = useMemo(() => {
    return (
      instances.find((i) => i.id === spotlightId) ||
      recentInstances[0] ||
      instances[0]
    );
  }, [instances, spotlightId, recentInstances]);

  const runningInstance = runningInstanceId
    ? instances.find((i) => i.id === runningInstanceId)
    : undefined;

  const activeVcRoom = activeVcRoomId
    ? vcRooms.find((r) => r.id === activeVcRoomId)
    : undefined;

  const filteredInstances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = instances.filter((inst) => {
      if (q) {
        const hay = `${inst.name} ${inst.mcVersion} ${inst.loader}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (loaderFilter !== 'all') return inst.loader === loaderFilter;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'ja');
      if (sortBy === 'lastPlayed') return b.lastPlayedTimestamp - a.lastPlayedTimestamp;
      if (sortBy === 'version') return b.mcVersion.localeCompare(a.mcVersion);
      return b.mods.length - a.mods.length;
    });
  }, [instances, searchQuery, sortBy, loaderFilter]);

  const renderContextMenu = (inst: Instance) => {
    const isRunning = runningInstanceId === inst.id;
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-2 bottom-11 z-40 w-52 rounded-xl bg-[#1F2532] border border-[var(--frost-border-strong)] p-1.5 shadow-2xl"
      >
        <button
          onClick={() => {
            setMenuOpenId(null);
            onOpenInstance(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-neutral-100 hover:bg-white/10 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5 text-[#9AA4B4]" />
          詳細・設定を開く
        </button>
        <button
          onClick={() => {
            setMenuOpenId(null);
            onOpenFolder(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-neutral-100 hover:bg-white/10 transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#9AA4B4]" />
          フォルダを開く
        </button>
        <button
          onClick={() => {
            setMenuOpenId(null);
            onTogglePin(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-neutral-100 hover:bg-white/10 transition-colors"
        >
          <Pin className="w-3.5 h-3.5 text-[#9AA4B4]" />
          {inst.pinned ? 'お気に入り解除' : 'お気に入りに追加'}
        </button>
        <button
          onClick={() => {
            setMenuOpenId(null);
            onDuplicateInstance(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-neutral-100 hover:bg-white/10 transition-colors"
        >
          <Copy className="w-3.5 h-3.5 text-[#9AA4B4]" />
          インスタンスを複製
        </button>
        <button
          onClick={() => {
            setMenuOpenId(null);
            onExportMrpack(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-neutral-100 hover:bg-white/10 transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[#9AA4B4]" />
          .mrpack 書き出し
        </button>
        {isRunning && (
          <>
            <div className="h-px bg-[var(--frost-border)] my-1" />
            <button
              onClick={() => {
                setMenuOpenId(null);
                onForceKill();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/20 transition-colors"
            >
              <OctagonX className="w-3.5 h-3.5" />
              強制終了
            </button>
          </>
        )}
        <div className="h-px bg-[var(--frost-border)] my-1" />
        <button
          onClick={() => {
            setMenuOpenId(null);
            onDeleteInstance(inst.id);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          削除
        </button>
      </div>
    );
  };

  const formatSessionTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const discordStatusLabel = !discordRpc.enabled
    ? 'オフ'
    : !discordRpc.clientId.trim()
    ? 'Client ID未設定'
    : discordStatus?.connected
    ? 'オンライン（接続済み）'
    : discordStatus?.status === 'connecting'
    ? '接続中…'
    : discordStatus?.status === 'waiting-discord'
    ? 'Discord起動待ち（自動接続）'
    : 'デスクトップ版で自動接続';

  return (
    <div
      className="flex-1 min-w-0 w-full overflow-y-auto overflow-x-hidden bg-frost-bg"
      onClick={() => {
        if (menuOpenId) setMenuOpenId(null);
        if (accountMenuOpen) setAccountMenuOpen(false);
      }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6 space-y-7">
        {/* Top Command Deck */}
        {layout?.showHeroBanner !== false && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left: Spotlight Launch Card or Welcome Card */}
          <div className="lg:col-span-8 relative rounded-2xl overflow-hidden border border-[var(--frost-border)] bg-frost-surface flex flex-col justify-between min-h-[250px]">
            <img
              src={FROST_HERO_BG_PATH}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-70 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-frost-bg/95 via-frost-bg/78 to-frost-bg/40 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-frost-bg/95 via-transparent to-frost-bg/25 pointer-events-none"
            />

            {spotlight ? (
              <div className="relative p-5 sm:p-6 flex flex-col justify-between flex-1 gap-5">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="shrink-0 ring-1 ring-white/15 rounded-xl overflow-hidden shadow-xl">
                    <InstanceIcon
                      preset={spotlight.iconPreset}
                      customSrc={spotlight.customIconDataUrl}
                      size="lg"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="text-xs font-medium text-frost-ice-light">
                      {t(language, 'quickLaunch')}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                      {spotlight.name}
                    </h1>
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#C5CEDD]">
                      <span className="capitalize">{spotlight.loader}</span>
                      <span className="tabular-nums">{spotlight.mcVersion}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">MOD {spotlight.mods.length}件</span>
                      <span aria-hidden="true">·</span>
                      <span>最終プレイ {spotlight.lastPlayedLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {runningInstanceId === spotlight.id ? (
                    <>
                      <button
                        onClick={onStop}
                        className="h-11 px-6 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>{t(language, 'stop')}</span>
                      </button>
                      <button
                        onClick={onForceKill}
                        className="h-11 px-5 rounded-xl bg-red-500/20 hover:bg-red-500/35 border border-red-400/35 text-sm font-semibold text-red-100 inline-flex items-center gap-2 transition-colors"
                      >
                        <OctagonX className="w-4 h-4" />
                        <span>{t(language, 'forceKill')}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => onLaunch(spotlight.id)}
                      className="h-11 px-7 rounded-xl frost-primary-btn text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-[#2F8CFF]/20"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{t(language, 'play')}</span>
                    </button>
                  )}

                  <button
                    onClick={() => onOpenInstance(spotlight.id)}
                    className="h-11 px-4 rounded-xl bg-frost-surface/90 hover:bg-[#1E2432] border border-white/12 text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#9AA4B4]" />
                    <span>{t(language, 'detailAndMods')}</span>
                  </button>

                  <button
                    onClick={() => onOpenFolder(spotlight.id)}
                    className="h-11 px-4 rounded-xl bg-frost-surface/90 hover:bg-[#1E2432] border border-white/12 text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#9AA4B4]" />
                    <span>{t(language, 'folder')}</span>
                  </button>
                </div>

                {recentInstances.length > 1 && (
                  <div className="pt-3 border-t border-white/10 flex items-center gap-2 overflow-x-auto pb-0.5">
                    {recentInstances.map((inst) => {
                      const selected = inst.id === spotlight.id;
                      return (
                        <button
                          key={inst.id}
                          onClick={() => setSpotlightId(inst.id)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 border ${
                            selected
                              ? 'bg-white/12 border-frost-ice/50 text-white font-semibold'
                              : 'bg-black/30 border-white/8 text-[#B6C0D2] hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate max-w-[110px]">{inst.name}</span>
                          <span className="text-[10px] font-mono opacity-75 tabular-nums">
                            {inst.mcVersion}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative p-6 sm:p-8 flex flex-col justify-center flex-1 gap-4">
                <div className="flex items-center gap-3">
                  <FrostLogo size={48} dateOverride={dateOverride} />
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      {t(language, 'welcomeTitle')}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#C5CEDD] mt-0.5">
                      {t(language, 'welcomeSub')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    onClick={onNewInstance}
                    className="h-11 px-6 rounded-xl frost-primary-btn text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t(language, 'newInstance')}</span>
                  </button>
                  <button
                    onClick={onOpenModpackModal}
                    className="h-11 px-5 rounded-xl bg-frost-surface/90 hover:bg-[#1E2432] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
                  >
                    <PackagePlus className="w-4 h-4 text-frost-ice-light" />
                    <span>{t(language, 'importModpack')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Account + Discord + Quick Friends/VC */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
            {/* Account Card */}
            <div className="relative rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-3.5">
              {activeAccount ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAccountMenuOpen((v) => !v);
                    }}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <McAvatar mcid={activeAccount.username} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {activeAccount.username}
                        </div>
                        <div className="text-[11px] text-[#9AA4B4]">
                          {activeAccount.type === 'microsoft'
                            ? 'MCID認証（実UUID）'
                            : 'オフラインアカウント'}
                        </div>
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-[#9AA4B4] shrink-0" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-2 right-2 top-[calc(100%+6px)] z-40 rounded-xl bg-[#1F2532] border border-[var(--frost-border-strong)] p-1.5 shadow-2xl space-y-1"
                    >
                      {accounts.map((acc) => (
                        <button
                          key={acc.id}
                          onClick={() => {
                            onSelectAccount(acc.id);
                            setAccountMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            acc.id === activeAccount.id
                              ? 'bg-frost-ice/15 text-white font-semibold'
                              : 'text-[#C5CEDD] hover:bg-white/10'
                          }`}
                        >
                          <McAvatar mcid={acc.username} size="sm" />
                          <span className="truncate">{acc.username}</span>
                        </button>
                      ))}
                      <div className="h-px bg-[var(--frost-border)] my-1" />
                      <button
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenAddAccount();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-frost-ice-light hover:bg-white/10"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>アカウントを追加</span>
                      </button>
                      <button
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>ログアウト</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">{t(language, 'notLoggedIn')}</div>
                    <div className="text-[11px] text-[#8E99AD]">
                      {t(language, 'loginHint')}
                    </div>
                  </div>
                  <button
                    onClick={onOpenAddAccount}
                    className="h-9 px-3.5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{t(language, 'login')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Discord Presence Compact Card (honest status) */}
            <button
              onClick={onOpenSettings}
              className="rounded-2xl bg-frost-surface hover:bg-[#191F2B] border border-[var(--frost-border)] p-3.5 flex items-center gap-3 text-left transition-colors"
            >
              <FrostLogo size={44} dateOverride={dateOverride} className="shrink-0" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[11px] text-[#9AA4B4]">
                  Discord ステータス · {discordStatusLabel}
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {discordRpc.appName}
                </div>
                <div className="text-xs text-[#8E99AD] truncate tabular-nums">
                  {!discordRpc.clientId.trim()
                    ? 'クリックしてClient IDを設定'
                    : runningInstance
                    ? `${runningInstance.name} をプレイ中${
                        discordRpc.showElapsedTime !== false && activeSessionSeconds > 0
                          ? ` · ${formatSessionTimer(activeSessionSeconds)}`
                          : ''
                      }`
                    : discordRpc.customState}
                </div>
              </div>
            </button>

            {/* Quick Friends & VC */}
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-3.5 flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-white">フレンド & VC</span>
                  {pendingRequestCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-frost-blue text-[10px] font-bold text-white tabular-nums">
                      申請 {pendingRequestCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={onAddFriendPrompt}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-[#C5CEDD] hover:text-white transition-colors"
                    title="MCIDでフレンド申請"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onOpenSocialView}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/12 text-[11px] font-medium text-[#C5CEDD] hover:text-white inline-flex items-center gap-1 transition-colors"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>開く</span>
                  </button>
                </div>
              </div>

              {friends.length === 0 ? (
                <p className="text-[11px] text-[#8E99AD] leading-relaxed">
                  {activeAccount
                    ? 'MCIDでフレンド申請を送り、承認されると暗号化DMが使えます。'
                    : 'ログインするとオンライン一覧・暗号化DM・フレンド機能が使えます。'}
                </p>
              ) : (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {friends.slice(0, 6).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => onOpenFriendChat(f.id)}
                      className="relative flex flex-col items-center gap-1 shrink-0 group"
                      title={`${f.mcid} とDM`}
                    >
                      <McAvatar mcid={f.mcid} size="sm" />
                      {(f.unreadCount || 0) > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-frost-blue text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                          {f.unreadCount}
                        </span>
                      )}
                      <span className="text-[10px] text-[#9AA4B4] group-hover:text-white max-w-[48px] truncate">
                        {f.mcid}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {activeVcRoom ? (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--frost-border)]">
                  <div className="min-w-0 flex items-center gap-2">
                    <Headphones className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-xs font-medium text-white truncate">
                      {activeVcRoom.name}
                    </span>
                    <div className="w-10 h-1 rounded-full bg-white/10 overflow-hidden shrink-0">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${vcMuted ? 0 : Math.round(vcMicLevel)}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={onToggleMute}
                      className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-white"
                      title={vcMuted ? 'ミュート解除' : 'ミュート'}
                    >
                      {vcMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-300" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={onLeaveVc}
                      className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200"
                      title="VC退出"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : vcRooms.length > 0 ? (
                <button
                  onClick={() => onJoinVc(vcRooms[0].id)}
                  className="w-full h-8 rounded-lg bg-frost-surface-hover hover:bg-[#232A38] border border-white/8 text-[11px] font-medium text-[#D8E0EE] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Headphones className="w-3.5 h-3.5 text-frost-ice" />
                  <span>{vcRooms[0].name} のVCに参加</span>
                </button>
              ) : (
                <button
                  onClick={onOpenSocialView}
                  className="w-full h-8 rounded-lg bg-frost-surface-hover hover:bg-[#232A38] border border-white/8 text-[11px] font-medium text-[#D8E0EE] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-frost-ice" />
                  <span>{t(language, 'openSocial')}</span>
                </button>
              )}
            </div>
          </div>
        </section>
        )}

        {/* Bottom: Instances Deck */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-bold text-white">{t(language, 'instancesTitle')}</h2>
              <span className="text-xs text-[#8E99AD] tabular-nums">
                {filteredInstances.length} / {instances.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onOpenModpackModal}
                className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#D8E0EE] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <PackagePlus className="w-3.5 h-3.5 text-frost-ice-light" />
                <span>{t(language, 'importModpack')}</span>
              </button>
              <button
                onClick={onNewInstance}
                className="h-9 px-3.5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t(language, 'newInstance')}</span>
              </button>
            </div>
          </div>

          {instances.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(language, 'searchPlaceholder')}
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-frost-surface border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-sm text-white placeholder:text-[#6B7485]"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-frost-rail border border-[var(--frost-border)] overflow-x-auto">
                {(
                  [
                    ['all', t(language, 'all')],
                    ['fabric', 'Fabric'],
                    ['neoforge', 'NeoForge'],
                    ['forge', 'Forge'],
                    ['vanilla', 'Vanilla'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setLoaderFilter(key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      loaderFilter === key
                        ? 'bg-[#222836] text-white'
                        : 'text-[#8E99AD] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="並び替え"
                className="h-9 px-2.5 rounded-lg bg-frost-surface border border-[var(--frost-border)] text-xs text-[#D8E0EE]"
              >
                <option value="lastPlayed">{t(language, 'sortLastPlayed')}</option>
                <option value="name">{t(language, 'sortName')}</option>
                <option value="version">{t(language, 'sortVersion')}</option>
                <option value="mods">{t(language, 'sortMods')}</option>
              </select>
            </div>
          )}

          {instances.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-dashed border-[var(--frost-border-strong)] p-12 text-center space-y-4">
              <div className="space-y-1">
                <p className="text-base font-semibold text-white">
                  {t(language, 'emptyInstances')}
                </p>
                <p className="text-xs text-[#8E99AD]">
                  {t(language, 'welcomeSub')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={onNewInstance}
                  className="h-10 px-5 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t(language, 'newInstance')}</span>
                </button>
                <button
                  onClick={onOpenModpackModal}
                  className="h-10 px-5 rounded-xl bg-[#1E2432] hover:bg-[#262E40] border border-white/10 text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5"
                >
                  <PackagePlus className="w-4 h-4 text-frost-ice-light" />
                  <span>{t(language, 'importModpack')}</span>
                </button>
              </div>
            </div>
          ) : filteredInstances.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-10 text-center space-y-3">
              <p className="text-sm text-[#C5CEDD]">
                条件に一致するインスタンスが見つかりませんでした。
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setLoaderFilter('all');
                }}
                className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-frost-ice-light"
              >
                フィルターをリセット
              </button>
            </div>
          ) : (
            <div
              className={`grid gap-3.5 ${
                layout?.gridColumns === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : layout?.gridColumns === 4
                  ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {filteredInstances.map((inst) => {
                const isRunning = runningInstanceId === inst.id;
                const isSpotlight = spotlight?.id === inst.id;
                return (
                  <div
                    key={inst.id}
                    onClick={() => setSpotlightId(inst.id)}
                    onDoubleClick={() => onOpenInstance(inst.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSpotlightId(inst.id);
                      setMenuOpenId(`deck-${inst.id}`);
                    }}
                    className={`relative rounded-xl p-3.5 flex flex-col justify-between gap-3.5 border transition-colors cursor-pointer ${
                      isSpotlight
                        ? 'bg-[#191F2B] border-frost-ice/40'
                        : 'bg-frost-surface hover:bg-[#1A202C] border-[var(--frost-border)]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="shrink-0">
                        <InstanceIcon
                          preset={inst.iconPreset}
                          customSrc={inst.customIconDataUrl}
                          size="md"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-bold text-white truncate">
                            {inst.name}
                          </span>
                          {inst.pinned && (
                            <Pin className="w-3 h-3 text-frost-ice-light shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-[#9AA4B4] truncate">
                          <span className="capitalize">{inst.loader}</span>{' '}
                          <span className="tabular-nums">{inst.mcVersion}</span>
                        </div>
                        <div className="text-[11px] text-[#6B7485] truncate">
                          <span className="tabular-nums">MOD {inst.mods.length}件</span>
                          <span className="mx-1">·</span>
                          <span>スクショ {(inst.screenshots || []).length}</span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/6"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        {isRunning ? (
                          <>
                            <button
                              onClick={onStop}
                              className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white inline-flex items-center gap-1"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>停止</span>
                            </button>
                            <button
                              onClick={onForceKill}
                              className="h-8 px-2.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200"
                              title="強制終了"
                            >
                              <OctagonX className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => onLaunch(inst.id)}
                            className="h-8 px-3.5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>プレイ</span>
                          </button>
                        )}
                        <button
                          onClick={() => onOpenInstance(inst.id)}
                          className="h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/12 text-xs text-[#C5CEDD] hover:text-white transition-colors"
                        >
                          詳細
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onOpenFolder(inst.id)}
                          className="w-8 h-8 rounded-lg text-[#8E99AD] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
                          title="フォルダを開く"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpenId((prev) =>
                              prev === `deck-${inst.id}` ? null : `deck-${inst.id}`
                            );
                          }}
                          className="w-8 h-8 rounded-lg text-[#8E99AD] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
                          aria-label="メニュー"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {menuOpenId === `deck-${inst.id}` && renderContextMenu(inst)}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
