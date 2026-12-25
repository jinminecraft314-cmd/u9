import React from 'react';
import {
  CopyPlus,
  Download,
  LogIn,
  OctagonX,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DateOverrideConfig,
  Instance,
  LanguageCode,
  LayoutConfig,
  MinecraftAccount,
  NavSection,
  SkinEntry,
} from '../types/launcher';
import { t } from '../data/i18n';
import { FrostLogo } from './FrostLogo';
import { McAvatar } from './McAvatar';
import { SkinHeadThumb } from './SkinsView';

interface TitleBarProps {
  section: NavSection;
  activeInstance?: Instance;
  runningInstance?: Instance;
  activeAccount: MinecraftAccount | null;
  activeSkin?: SkinEntry | null;
  vcConnected: boolean;
  unreadCount: number;
  soundEnabled: boolean;
  installQueueCount: number;
  language: LanguageCode;
  layout: LayoutConfig;
  dateOverride?: DateOverrideConfig;
  onNavigate: (section: NavSection) => void;
  onToggleSound: () => void;
  onStopRunning: () => void;
  onForceKillRunning: () => void;
  onOpenRunning: () => void;
  onOpenLogin: () => void;
  onOpenDownload?: () => void;
  onOpenNewWindow?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  section,
  activeInstance,
  runningInstance,
  activeAccount,
  activeSkin,
  vcConnected,
  unreadCount,
  soundEnabled,
  installQueueCount,
  language,
  layout,
  dateOverride,
  onNavigate,
  onToggleSound,
  onStopRunning,
  onForceKillRunning,
  onOpenRunning,
  onOpenLogin,
  onOpenDownload,
  onOpenNewWindow,
}) => {
  // Clean navigation: NO Client tab and NO Download Site tab inside the launcher app!
  const navItems: Array<{ key: NavSection; label: string }> = [
    { key: 'home', label: t(language, 'navHome') },
    { key: 'discover', label: t(language, 'navDiscover') },
    { key: 'servers', label: t(language, 'navServers') },
    { key: 'social', label: t(language, 'navSocial') },
    { key: 'games', label: t(language, 'navGames') },
    { key: 'worlds', label: t(language, 'navWorlds') },
    { key: 'skins', label: t(language, 'navSkins') },
    { key: 'settings', label: t(language, 'navSettings') },
  ];

  const isSidebar = layout.navPosition === 'left' || layout.navPosition === 'right';

  if (isSidebar) {
    return (
      <aside
        className={`w-52 shrink-0 bg-frost-rail ${
          layout.navPosition === 'right'
            ? 'border-l border-[var(--frost-border)]'
            : 'border-r border-[var(--frost-border)]'
        } flex flex-col justify-between p-3 select-none`}
      >
        <div className="space-y-4">
          <button
            onClick={() => onNavigate('home')}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-white/5 transition-colors text-left"
          >
            <FrostLogo size={28} dateOverride={dateOverride} />
            <span className="text-sm font-bold tracking-tight text-white truncate">
              Frostlauncher
            </span>
          </button>

          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active =
                section === item.key ||
                (item.key === 'home' && section === 'instance');
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigate(item.key)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-frost-blue-soft text-frost-ice-light'
                      : 'text-[#9AA4B4] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.key === 'social' && unreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-frost-blue text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-3 border-t border-[var(--frost-border)]">
          {runningInstance && (
            <div className="rounded-lg bg-emerald-500/12 border border-emerald-400/25 p-2 space-y-1.5">
              <button
                onClick={onOpenRunning}
                className="w-full text-left text-[11px] font-semibold text-emerald-200 truncate"
              >
                {runningInstance.name}
              </button>
              <div className="flex items-center gap-1">
                <button
                  onClick={onStopRunning}
                  className="flex-1 h-7 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white font-semibold"
                >
                  {t(language, 'stop')}
                </button>
                <button
                  onClick={onForceKillRunning}
                  className="h-7 px-2 rounded bg-red-500/20 hover:bg-red-500/35 text-red-200"
                  title={t(language, 'forceKill')}
                >
                  <OctagonX className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              onClick={onOpenLogin}
              className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] transition-colors"
            >
              {activeAccount ? (
                <>
                  {activeSkin?.customDataUrl || activeSkin?.skinUrl ? (
                    <div className="w-6 h-6 rounded-md overflow-hidden shrink-0 border border-white/15">
                      <SkinHeadThumb skin={activeSkin} fallbackLabel={activeAccount.username} />
                    </div>
                  ) : (
                    <McAvatar mcid={activeAccount.username} size="xs" />
                  )}
                  <span className="text-[11px] font-semibold text-white truncate">
                    {activeAccount.username}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5 text-frost-ice shrink-0" />
                  <span className="text-[11px] font-semibold text-white truncate">
                    {t(language, 'login')}
                  </span>
                </>
              )}
            </button>
            {onOpenNewWindow && (
              <button
                onClick={onOpenNewWindow}
                className="w-8 h-8 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] flex items-center justify-center text-[#9AA4B4] hover:text-white shrink-0"
                title="別アカウント用ウィンドウを開く"
              >
                <CopyPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onToggleSound}
              className="w-8 h-8 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] flex items-center justify-center text-[#9AA4B4] hover:text-white shrink-0"
              aria-label="Toggle SFX"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          {onOpenDownload && (
            <button
              onClick={onOpenDownload}
              className="w-full h-8 rounded-lg frost-primary-btn text-[11px] font-semibold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Windows (.exe)</span>
            </button>
          )}
        </div>
      </aside>
    );
  }

  return (
    <header className="h-14 shrink-0 bg-frost-rail border-b border-[var(--frost-border)] flex items-center justify-between px-4 sm:px-5 gap-3 select-none">
      {/* Left: Brand */}
      <button
        onClick={() => onNavigate('home')}
        className="flex items-center gap-2.5 shrink-0 hover:opacity-90 transition-opacity"
      >
        <FrostLogo size={28} dateOverride={dateOverride} />
        <span className="text-sm font-bold tracking-tight text-white">
          Frostlauncher
        </span>
      </button>

      {/* Center: Navigation */}
      <nav className="flex items-center gap-1 overflow-x-auto overflow-y-hidden no-scrollbar min-w-0 h-full">
        {navItems.map((item) => {
          const active =
            section === item.key ||
            (item.key === 'home' && section === 'instance');
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`relative h-full px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'text-white'
                  : 'text-[#9AA4B4] hover:text-white'
              }`}
            >
              <span>{item.label}</span>
              {item.key === 'social' && unreadCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-frost-blue text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
              {item.key === 'social' && vcConnected && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
              {active && (
                <span className="absolute left-2.5 right-2.5 bottom-0 h-0.5 rounded-full bg-frost-ice" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Running status + SFX + Account */}
      <div className="flex items-center gap-2 shrink-0">
        {installQueueCount > 0 && (
          <span className="hidden md:inline text-[11px] text-frost-ice-light font-medium tabular-nums">
            DL {installQueueCount}
          </span>
        )}
        {runningInstance && (
          <div className="hidden sm:flex items-center gap-1 bg-emerald-500/12 border border-emerald-400/30 rounded-lg px-2 py-1">
            <button
              onClick={onOpenRunning}
              className="text-[11px] font-semibold text-emerald-200 max-w-[110px] truncate hover:underline"
              title={activeInstance?.name || runningInstance.name}
            >
              {runningInstance.name}
            </button>
            <button
              onClick={onStopRunning}
              className="p-1 rounded hover:bg-white/15 text-emerald-100"
              title={t(language, 'stop')}
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              onClick={onForceKillRunning}
              className="p-1 rounded hover:bg-red-500/30 text-red-200"
              title={t(language, 'forceKill')}
            >
              <OctagonX className="w-3 h-3" />
            </button>
          </div>
        )}

        {onOpenDownload && (
          <button
            onClick={onOpenDownload}
            className="hidden sm:inline-flex h-9 px-3 rounded-lg frost-primary-btn text-xs font-semibold items-center gap-1.5 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.exe DL</span>
          </button>
        )}

        {onOpenNewWindow && (
          <button
            onClick={onOpenNewWindow}
            className="w-9 h-9 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] flex items-center justify-center text-[#9AA4B4] hover:text-white transition-colors"
            title="別アカウント用ウィンドウを開く"
          >
            <CopyPlus className="w-4 h-4" />
          </button>
        )}

        <button
          onClick={onToggleSound}
          className="w-9 h-9 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] flex items-center justify-center text-[#9AA4B4] hover:text-white transition-colors"
          title={soundEnabled ? 'SFX ON' : 'SFX OFF'}
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4" />
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
        </button>

        <button
          onClick={onOpenLogin}
          className="h-9 pl-1.5 pr-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] flex items-center gap-2 transition-colors"
        >
          {activeAccount ? (
            <>
              {activeSkin?.customDataUrl || activeSkin?.skinUrl ? (
                <div className="w-6 h-6 rounded-md overflow-hidden shrink-0 border border-white/15">
                  <SkinHeadThumb skin={activeSkin} fallbackLabel={activeAccount.username} />
                </div>
              ) : (
                <McAvatar mcid={activeAccount.username} size="xs" />
              )}
              <span className="text-xs font-semibold text-white max-w-[110px] truncate">
                {activeAccount.username}
              </span>
            </>
          ) : (
            <>
              <LogIn className="w-3.5 h-3.5 text-frost-ice ml-1" />
              <span className="text-xs font-semibold text-white">
                {t(language, 'login')}
              </span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
