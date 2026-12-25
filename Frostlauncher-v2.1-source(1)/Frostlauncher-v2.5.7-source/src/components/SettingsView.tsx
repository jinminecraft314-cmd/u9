import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Download,
  Globe,
  Headphones,
  Layout,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioDeviceConfig,
  DateOverrideConfig,
  DiscordRpcConfig,
  Instance,
  LanguageCode,
  LayoutConfig,
  ThemeConfig,
} from '../types/launcher';
import { ACCENT_THEMES, SURFACE_THEMES } from '../data/themes';
import { LANGUAGE_OPTIONS, t } from '../data/i18n';
import { apiUrl } from '../services/apiBase';
import { createProcessedMicHandle, type ProcessedMicHandle } from '../services/micAudio';
import { detectSeason, FrostLogo, getEffectiveDate, getSeasonLabel } from './FrostLogo';
import {
  playSound,
  playSoundboardPreset,
  SOUNDBOARD_PRESETS,
  type FrostSoundId,
  type SoundConfig,
  type SoundPackId,
} from '../services/sounds';

interface SettingsViewProps {
  discordRpc: DiscordRpcConfig;
  discordStatus?: { status: string; connected: boolean } | null;
  runningInstance?: Instance;
  soundConfig: SoundConfig;
  audioDevices: AudioDeviceConfig;
  shareCurrentServer: boolean;
  persistDmHistory: boolean;
  myMailboxTopic: string;
  myAlg: string;
  myKeyFingerprint: string;
  theme: ThemeConfig;
  layout: LayoutConfig;
  language: LanguageCode;
  dateOverride: DateOverrideConfig;
  onUpdateTheme: (theme: ThemeConfig) => void;
  onUpdateLayout: (layout: LayoutConfig) => void;
  onUpdateLanguage: (lang: LanguageCode) => void;
  onUpdateDateOverride: (override: DateOverrideConfig) => void;
  onUpdateSoundConfig: (cfg: SoundConfig) => void;
  onUpdateAudioDevices: (cfg: AudioDeviceConfig) => void;
  onUpdateShareCurrentServer: (val: boolean) => void;
  onUpdatePersistDmHistory: (val: boolean) => void;
  onUpdateDiscordRpc: (cfg: DiscordRpcConfig) => void;
  onResetAllData: () => void;
  onNotify: (msg: string) => void;
}

const SOUND_PACKS: Array<{ id: SoundPackId; label: string }> = [
  { id: 'frost', label: 'Frost (氷結晶)' },
  { id: 'crystal', label: 'Crystal (オーロラ)' },
  { id: 'cyber', label: 'Cyber (ネオン)' },
  { id: 'mechanical', label: 'Mechanical (打鍵)' },
  { id: 'retro', label: 'Retro (8-bit)' },
  { id: 'minimal', label: 'Minimal (静音)' },
];

const SOUND_PREVIEWS: Array<{ id: FrostSoundId; label: string }> = [
  { id: 'click', label: 'Click' },
  { id: 'hover', label: 'Hover' },
  { id: 'tab', label: 'Tab' },
  { id: 'launch', label: 'Launch' },
  { id: 'modInstall', label: 'Install' },
  { id: 'accountSwitch', label: 'Account' },
  { id: 'chatSend', label: 'Send' },
  { id: 'dmReceive', label: 'DM受信' },
  { id: 'friendOnline', label: 'オンライン' },
  { id: 'groupInvite', label: 'グループ招待' },
  { id: 'notify', label: 'Notify' },
  { id: 'vcJoin', label: 'VC参加' },
  { id: 'vcLeave', label: 'VC退出' },
  { id: 'ring', label: '着信' },
  { id: 'levelUp', label: 'LevelUp' },
  { id: 'coin', label: 'Coin' },
  { id: 'iceCrack', label: 'IceCrack' },
  { id: 'bell', label: 'Bell' },
  { id: 'pop', label: 'Pop' },
  { id: 'forceKill', label: 'Kill' },
  { id: 'error', label: 'Error' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  discordRpc,
  discordStatus,
  soundConfig,
  audioDevices,
  shareCurrentServer,
  persistDmHistory,
  theme,
  layout,
  language,
  dateOverride,
  onUpdateTheme,
  onUpdateLayout,
  onUpdateLanguage,
  onUpdateDateOverride,
  onUpdateSoundConfig,
  onUpdateAudioDevices,
  onUpdateShareCurrentServer,
  onUpdatePersistDmHistory,
  onUpdateDiscordRpc,
  onResetAllData,
  onNotify,
}) => {
  const [aiLayoutPrompt, setAiLayoutPrompt] = useState('');
  const [aiLayoutBusy, setAiLayoutBusy] = useState(false);
  const [langQuery, setLangQuery] = useState('');

  // Voice & Mic Test state
  const [micList, setMicList] = useState<MediaDeviceInfo[]>([]);
  const [speakerList, setSpeakerList] = useState<MediaDeviceInfo[]>([]);
  const [testingMic, setTestingMic] = useState(false);
  const [monitorEnabled, setMonitorEnabled] = useState(false);
  const [rawLevel, setRawLevel] = useState(0);
  const [processedLevel, setProcessedLevel] = useState(0);
  const [gateOpen, setGateOpen] = useState(true);
  const [recordingSample, setRecordingSample] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const micHandleRef = useRef<ProcessedMicHandle | null>(null);
  const monitorAudioRef = useRef<HTMLAudioElement | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const refreshAudioDeviceLists = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      setMicList(devs.filter((d) => d.kind === 'audioinput'));
      setSpeakerList(devs.filter((d) => d.kind === 'audiooutput'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void refreshAudioDeviceLists();
    return () => {
      if (levelRafRef.current) window.clearInterval(levelRafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {}
      }
      if (monitorAudioRef.current) {
        monitorAudioRef.current.srcObject = null;
      }
      micHandleRef.current?.dispose();
      micHandleRef.current = null;
    };
  }, []);

  useEffect(() => {
    micHandleRef.current?.updateConfig(audioDevices);
  }, [audioDevices]);

  useEffect(() => {
    const el = monitorAudioRef.current;
    if (!el) return;
    if (testingMic && monitorEnabled && micHandleRef.current) {
      el.srcObject = micHandleRef.current.stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [monitorEnabled, testingMic]);

  const stopMicTest = () => {
    if (levelRafRef.current) {
      window.clearInterval(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    setRecordingSample(false);
    if (monitorAudioRef.current) monitorAudioRef.current.srcObject = null;
    micHandleRef.current?.dispose();
    micHandleRef.current = null;
    setTestingMic(false);
    setRawLevel(0);
    setProcessedLevel(0);
  };

  const startMicTest = async () => {
    stopMicTest();
    try {
      const handle = await createProcessedMicHandle(audioDevices);
      micHandleRef.current = handle;
      setTestingMic(true);
      void refreshAudioDeviceLists();
      levelRafRef.current = window.setInterval(() => {
        if (!micHandleRef.current) return;
        setRawLevel(micHandleRef.current.getRawLevel());
        setProcessedLevel(micHandleRef.current.getProcessedLevel());
        setGateOpen(micHandleRef.current.isGateOpen());
      }, 45);
      if (monitorEnabled && monitorAudioRef.current) {
        monitorAudioRef.current.srcObject = handle.stream;
        void monitorAudioRef.current.play().catch(() => {});
      }
    } catch {
      onNotify('マイクにアクセスできませんでした（権限または接続を確認してください）');
    }
  };

  const toggleRecordSample = () => {
    if (!micHandleRef.current) {
      onNotify('先に「マイクテスト開始」を押してください');
      return;
    }
    if (recordingSample && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingSample(false);
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      onNotify('この環境では録音プレビューを利用できません');
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(micHandleRef.current.stream);
    recorderRef.current = rec;
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setRecordingSample(false);
    };
    rec.start();
    setRecordingSample(true);
    window.setTimeout(() => {
      if (rec.state === 'recording') rec.stop();
    }, 5000);
  };

  const effectiveSeason = useMemo(
    () => detectSeason(getEffectiveDate(dateOverride)),
    [dateOverride]
  );

  const handleAiLayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = aiLayoutPrompt.trim();
    if (!prompt || aiLayoutBusy) return;
    setAiLayoutBusy(true);
    try {
      const res = await fetch(apiUrl('/api/ai/layout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          currentLayout: layout,
          currentTheme: theme,
          language,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        explanation?: string;
        navPosition?: LayoutConfig['navPosition'];
        cardDensity?: LayoutConfig['cardDensity'];
        gridColumns?: 2 | 3 | 4;
        showHeroBanner?: boolean;
        roundedStyle?: LayoutConfig['roundedStyle'];
        mode?: 'dark' | 'light';
        accent?: ThemeConfig['accent'];
        customAccentHex?: string;
        customBgHex?: string;
        customSurfaceHex?: string;
      };
      if (!res.ok) throw new Error(data.error || 'AI error');

      onUpdateLayout({
        navPosition: data.navPosition || layout.navPosition,
        cardDensity: data.cardDensity || layout.cardDensity,
        gridColumns: data.gridColumns || layout.gridColumns,
        showHeroBanner:
          typeof data.showHeroBanner === 'boolean'
            ? data.showHeroBanner
            : layout.showHeroBanner,
        roundedStyle: data.roundedStyle || layout.roundedStyle,
      });

      const nextMode = data.mode || theme.mode;
      onUpdateTheme({
        ...theme,
        mode: nextMode,
        surface:
          nextMode === 'light'
            ? theme.surface === 'ice-paper'
              ? 'ice-paper'
              : 'snow'
            : theme.surface === 'snow' || theme.surface === 'ice-paper'
            ? 'obsidian'
            : theme.surface,
        accent: data.accent || theme.accent,
        customAccentHex: data.customAccentHex || theme.customAccentHex,
        customBgHex: data.customBgHex || theme.customBgHex,
        customSurfaceHex: data.customSurfaceHex || theme.customSurfaceHex,
      });

      playSound('modInstall');
      onNotify(data.explanation || 'Updated layout & theme');
      setAiLayoutPrompt('');
    } catch {
      onNotify(t(language, 'aiOfflineNote'));
    } finally {
      setAiLayoutBusy(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 overflow-y-auto bg-frost-bg">
      <div className="max-w-[980px] mx-auto px-5 sm:px-8 py-6 space-y-6 pb-16">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {t(language, 'settingsTitle')}
          </h1>
          <p className="text-xs text-[#9AA4B4] mt-0.5">
            {t(language, 'settingsSub')}
          </p>
        </div>

        {/* AI Layout Customizer */}
        <section className="rounded-2xl bg-frost-surface border border-frost-ice/35 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="w-4 h-4 text-frost-ice" />
            <span>{t(language, 'aiLayoutTitle')}</span>
          </div>
          <p className="text-xs text-[#9AA4B4]">{t(language, 'aiLayoutSub')}</p>
          <form onSubmit={(e) => void handleAiLayout(e)} className="flex flex-wrap gap-2">
            <input
              value={aiLayoutPrompt}
              onChange={(e) => setAiLayoutPrompt(e.target.value)}
              placeholder={t(language, 'aiLayoutPlaceholder')}
              className="flex-1 min-w-[240px] h-10 px-3.5 rounded-xl bg-frost-input border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-xs text-white"
            />
            <button
              type="submit"
              disabled={aiLayoutBusy || !aiLayoutPrompt.trim()}
              className="h-10 px-5 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {aiLayoutBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{t(language, 'aiApply')}</span>
            </button>
          </form>
        </section>

        {/* Appearance: Dark/Light + Palette Picker */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Palette className="w-4 h-4 text-frost-ice" />
              <span>{t(language, 'themeTitle')}</span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-frost-input border border-[var(--frost-border)]">
              <button
                onClick={() =>
                  onUpdateTheme({
                    ...theme,
                    mode: 'dark',
                    surface:
                      theme.surface === 'snow' || theme.surface === 'ice-paper'
                        ? 'obsidian'
                        : theme.surface,
                  })
                }
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  theme.mode !== 'light'
                    ? 'bg-frost-surface-elevated text-white'
                    : 'text-[#9AA4B4]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>{t(language, 'darkMode')}</span>
              </button>
              <button
                onClick={() =>
                  onUpdateTheme({
                    ...theme,
                    mode: 'light',
                    surface:
                      theme.surface === 'ice-paper' ? 'ice-paper' : 'snow',
                  })
                }
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  theme.mode === 'light'
                    ? 'bg-frost-surface-elevated text-white'
                    : 'text-[#9AA4B4]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{t(language, 'lightMode')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#C5CEDD]">
              {t(language, 'accentColor')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACCENT_THEMES.map((ac) => {
                const selected = theme.accent === ac.id;
                return (
                  <button
                    key={ac.id}
                    onClick={() => onUpdateTheme({ ...theme, accent: ac.id })}
                    className={`h-10 px-3 rounded-xl border flex items-center justify-between text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-frost-ice bg-frost-blue-soft text-white'
                        : 'border-[var(--frost-border)] bg-frost-bg text-[#C5CEDD] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ background: ac.primary }}
                      />
                      <span className="truncate">
                        {language === 'ja' ? ac.label : ac.labelEn}
                      </span>
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-frost-ice shrink-0" />}
                  </button>
                );
              })}
              <button
                onClick={() => onUpdateTheme({ ...theme, accent: 'custom' })}
                className={`h-10 px-3 rounded-xl border flex items-center justify-between text-xs font-semibold transition-colors ${
                  theme.accent === 'custom'
                    ? 'border-frost-ice bg-frost-blue-soft text-white'
                    : 'border-[var(--frost-border)] bg-frost-bg text-[#C5CEDD] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ background: theme.customAccentHex || '#2f8cff' }}
                  />
                  <span className="truncate">{t(language, 'customColor')}</span>
                </span>
                {theme.accent === 'custom' && (
                  <Check className="w-3.5 h-3.5 text-frost-ice shrink-0" />
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-frost-bg border border-[var(--frost-border)] p-3.5">
            {(
              [
                ['pickerAccent', 'customAccentHex', '#2f8cff'],
                ['pickerBg', 'customBgHex', '#0d0f14'],
                ['pickerSurface', 'customSurfaceHex', '#151922'],
              ] as const
            ).map(([labelKey, field, fallback]) => (
              <label key={field} className="space-y-1.5 block cursor-pointer">
                <span className="text-[11px] font-semibold text-[#9AA4B4]">
                  {t(language, labelKey)}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme[field] || fallback}
                    onChange={(e) =>
                      onUpdateTheme({
                        ...theme,
                        accent: field === 'customAccentHex' ? 'custom' : theme.accent,
                        [field]: e.target.value,
                      })
                    }
                    className="w-9 h-8 rounded border border-[var(--frost-border)] bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-white">
                    {theme[field] || fallback}
                  </span>
                </div>
              </label>
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#C5CEDD]">
              {t(language, 'surfaceTone')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SURFACE_THEMES.map((sf) => {
                const selected = theme.surface === sf.id;
                return (
                  <button
                    key={sf.id}
                    onClick={() =>
                      onUpdateTheme({
                        ...theme,
                        mode: sf.mode,
                        surface: sf.id,
                        customBgHex: sf.bg,
                        customSurfaceHex: sf.surface,
                      })
                    }
                    className={`h-10 px-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                      selected
                        ? 'border-frost-ice bg-frost-blue-soft text-white'
                        : 'border-[var(--frost-border)] bg-frost-bg text-[#C5CEDD] hover:text-white'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded border border-white/20 shrink-0"
                      style={{ background: sf.bg }}
                    />
                    <span className="truncate">
                      {language === 'ja' ? sf.label : sf.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Navigation & Layout */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Layout className="w-4 h-4 text-frost-ice" />
            <span>{t(language, 'navLayoutTitle')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#9AA4B4]">
                {t(language, 'menuPosition')}
              </span>
              <select
                value={layout.navPosition}
                onChange={(e) =>
                  onUpdateLayout({
                    ...layout,
                    navPosition: e.target.value as LayoutConfig['navPosition'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="top">{t(language, 'posTop')}</option>
                <option value="left">{t(language, 'posLeft')}</option>
                <option value="right">{t(language, 'posRight')}</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#9AA4B4]">
                {t(language, 'cardDensity')}
              </span>
              <select
                value={layout.cardDensity}
                onChange={(e) =>
                  onUpdateLayout({
                    ...layout,
                    cardDensity: e.target.value as LayoutConfig['cardDensity'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="compact">{t(language, 'densityCompact')}</option>
                <option value="normal">{t(language, 'densityNormal')}</option>
                <option value="spacious">{t(language, 'densitySpacious')}</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#9AA4B4]">
                {t(language, 'gridCols')}
              </span>
              <select
                value={layout.gridColumns}
                onChange={(e) =>
                  onUpdateLayout({
                    ...layout,
                    gridColumns: Number(e.target.value) as 2 | 3 | 4,
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value={2}>2{t(language, 'colsSuffix')}</option>
                <option value={3}>3{t(language, 'colsSuffix')}</option>
                <option value={4}>4{t(language, 'colsSuffix')}</option>
              </select>
            </label>
          </div>
        </section>

        {/* Language (5 Languages) & Date Override */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Globe className="w-4 h-4 text-frost-ice" />
                <span>{t(language, 'langTitle')}</span>
              </div>
              <span className="text-[11px] text-[#8E99AD] tabular-nums">
                {LANGUAGE_OPTIONS.length} 言語
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={langQuery}
                onChange={(e) => setLangQuery(e.target.value)}
                placeholder="言語を検索... (例: 日本語, English, 中文, Deutsch)"
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto pr-1 space-y-1.5">
              {LANGUAGE_OPTIONS.filter((opt) => {
                const q = langQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  opt.native.toLowerCase().includes(q) ||
                  opt.label.toLowerCase().includes(q) ||
                  opt.jpLabel.toLowerCase().includes(q) ||
                  opt.code.toLowerCase().includes(q)
                );
              }).map((opt) => {
                const active =
                  language === opt.code ||
                  (language === 'zh' && opt.code === 'zh-CN') ||
                  (language === 'es' && opt.code === 'es-ES');
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => onUpdateLanguage(opt.code)}
                    className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'bg-[#122620] border-emerald-400/70'
                        : 'bg-frost-bg border-[var(--frost-border)] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-emerald-400' : 'border-[#475569]'
                        }`}
                      >
                        {active && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                      </span>
                      <span className="text-base shrink-0">{opt.flag}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span>{opt.native}</span>
                          {opt.jpLabel !== opt.native && (
                            <span className="text-[11px] font-normal text-[#8E99AD] truncate">
                              ({opt.jpLabel})
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#7D91AA] tabular-nums">
                          {opt.coverage}% 翻訳済み · {opt.code}
                        </div>
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Calendar className="w-4 h-4 text-frost-ice" />
                <span>{t(language, 'dateTitle')}</span>
              </div>
              <FrostLogo size={36} dateOverride={dateOverride} />
            </div>
            <div className="text-[11px] text-[#9AA4B4]">
              {t(language, 'currentSeason')}:{' '}
              <span className="font-semibold text-white">
                {getSeasonLabel(effectiveSeason, language)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  [t(language, 'seasonAuto'), false, ''],
                  [t(language, 'seasonHalloween'), true, '2026-10-31T20:00'],
                  [t(language, 'seasonChristmas'), true, '2026-12-25T20:00'],
                  [t(language, 'seasonNewyear'), true, '2027-01-01T00:00'],
                  [t(language, 'seasonSakura'), true, '2026-04-05T12:00'],
                  [t(language, 'seasonValentine'), true, '2026-02-14T18:00'],
                ] as const
              ).map(([label, enabled, iso]) => (
                <button
                  key={label}
                  onClick={() =>
                    onUpdateDateOverride({
                      enabled,
                      isoDate: iso || new Date().toISOString().slice(0, 16),
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                    dateOverride.enabled === enabled &&
                    (!enabled || dateOverride.isoDate.startsWith(iso.slice(0, 10)))
                      ? 'bg-frost-blue-soft border-frost-ice text-white'
                      : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] text-[#8E99AD]">
                {t(language, 'dateOverrideLabel')}
              </span>
              <input
                type="datetime-local"
                value={dateOverride.isoDate}
                onChange={(e) =>
                  onUpdateDateOverride({
                    enabled: true,
                    isoDate: e.target.value,
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              />
            </label>
          </section>
        </div>

        {/* Sound Effects */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              {soundConfig.enabled ? (
                <Volume2 className="w-4 h-4 text-frost-ice" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#8E99AD]" />
              )}
              <span>{t(language, 'soundTitle')}</span>
            </div>
            <button
              onClick={() =>
                onUpdateSoundConfig({ ...soundConfig, enabled: !soundConfig.enabled })
              }
              className={`h-8 px-3 rounded-lg text-xs font-semibold border ${
                soundConfig.enabled
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4]'
              }`}
            >
              {soundConfig.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-frost-bg border border-[var(--frost-border)]">
              {SOUND_PACKS.map((pk) => {
                const active = (soundConfig.pack || 'frost') === pk.id;
                return (
                  <button
                    key={pk.id}
                    type="button"
                    onClick={() => {
                      onUpdateSoundConfig({ ...soundConfig, pack: pk.id });
                      setTimeout(() => playSound('toggleOn', true), 20);
                    }}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-frost-surface-elevated text-white'
                        : 'text-[#9AA4B4] hover:text-white'
                    }`}
                  >
                    {pk.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !(soundConfig.reverb ?? true);
                onUpdateSoundConfig({ ...soundConfig, reverb: next });
                setTimeout(() => playSound('dmReceive', true), 20);
              }}
              className={`h-8 px-3 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${
                (soundConfig.reverb ?? true)
                  ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                  : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4]'
              }`}
            >
              残響リバーブ {(soundConfig.reverb ?? true) ? 'ON' : 'OFF'}
            </button>
            <label className="flex items-center gap-2 text-[11px] text-[#9AA4B4]">
              <span>音量</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundConfig.volume}
                onChange={(e) =>
                  onUpdateSoundConfig({
                    ...soundConfig,
                    volume: parseFloat(e.target.value),
                  })
                }
                className="w-28 accent-[#38BDF8]"
              />
              <span className="font-mono tabular-nums w-8 text-right text-white">
                {Math.round(soundConfig.volume * 100)}%
              </span>
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#9AA4B4]">システム・通知音プレビュー</div>
            <div className="flex flex-wrap gap-1.5">
              {SOUND_PREVIEWS.map((sp) => (
                <button
                  key={sp.id}
                  onClick={() => playSound(sp.id, true)}
                  className="h-8 px-2.5 rounded-lg bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[11px] font-medium text-[#C5CEDD] inline-flex items-center gap-1"
                >
                  <Play className="w-3 h-3 text-frost-ice" />
                  <span>{sp.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-[var(--frost-border)]">
            <div className="text-[11px] font-semibold text-[#9AA4B4]">内蔵サウンドボード（VC通話・単体再生対応 / {SOUNDBOARD_PRESETS.length}種）</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
              {SOUNDBOARD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => playSoundboardPreset(preset.id, true)}
                  className={`h-9 px-2 rounded-lg bg-gradient-to-br ${preset.color} hover:brightness-125 border border-white/10 text-[11px] font-semibold text-white inline-flex items-center justify-center gap-1 truncate transition-transform active:scale-95`}
                >
                  <span>{preset.emoji}</span>
                  <span className="truncate">{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Voice Chat: Noise Cancellation & Live Mic Test */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Mic className="w-4 h-4 text-frost-ice" />
              <span>ボイスチャット・ノイズキャンセル・マイクテスト</span>
            </div>
            <button
              type="button"
              onClick={() => (testingMic ? stopMicTest() : void startMicTest())}
              className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                testingMic
                  ? 'bg-red-500/20 border-red-400/40 text-red-200 hover:bg-red-500/30'
                  : 'frost-primary-btn border-transparent'
              }`}
            >
              {testingMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{testingMic ? 'テスト停止' : 'マイクテスト開始'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[#9AA4B4]">入力マイク</span>
              <select
                value={audioDevices.micDeviceId}
                onChange={(e) =>
                  onUpdateAudioDevices({ ...audioDevices, micDeviceId: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="">既定のマイク</option>
                {micList.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `マイク ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[#9AA4B4]">出力スピーカー</span>
              <select
                value={audioDevices.speakerDeviceId}
                onChange={(e) =>
                  onUpdateAudioDevices({ ...audioDevices, speakerDeviceId: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="">既定のスピーカー</option>
                {speakerList.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `スピーカー ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['noiseSuppression', 'ノイズキャンセル (環境音・ヒス低減)'],
                ['echoCancellation', 'エコーキャンセル (ハウリング防止)'],
                ['autoGainControl', '自動音量調整 (AGC)'],
                ['highPassFilter', 'ローカット (空調・ファン低音低減)'],
                ['noiseGateEnabled', 'ノイズゲート (無言時の雑音カット)'],
              ] as const
            ).map(([key, label]) => {
              const checked = audioDevices[key] !== false;
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-frost-bg border border-[var(--frost-border)] text-xs text-[#C5CEDD] cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      onUpdateAudioDevices({ ...audioDevices, [key]: e.target.checked })
                    }
                    className="accent-[#38BDF8]"
                  />
                </label>
              );
            })}
          </div>

          {audioDevices.noiseGateEnabled !== false && (
            <label className="block space-y-1.5 px-3 py-2.5 rounded-xl bg-frost-bg border border-[var(--frost-border)]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#C5CEDD]">ノイズゲート感度（しきい値）</span>
                <span className="font-mono text-white tabular-nums">
                  {audioDevices.noiseGateThreshold ?? 14}%
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={60}
                value={audioDevices.noiseGateThreshold ?? 14}
                onChange={(e) =>
                  onUpdateAudioDevices({
                    ...audioDevices,
                    noiseGateThreshold: Number(e.target.value),
                  })
                }
                className="w-full accent-[#38BDF8]"
              />
            </label>
          )}

          {/* Live meter + record/playback */}
          <div className="rounded-xl bg-frost-bg border border-[var(--frost-border)] p-3.5 space-y-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#C5CEDD]">
                入力レベル {testingMic ? (gateOpen ? '（音声通過中）' : '（ゲートで無音化）') : '（停止中）'}
              </span>
              <span className="font-mono text-[#9AA4B4] tabular-nums">
                Raw {rawLevel}% / 出力 {processedLevel}%
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-white/8 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-white/20 transition-all duration-75"
                style={{ width: `${rawLevel}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-75 ${
                  gateOpen ? 'bg-emerald-400' : 'bg-sky-500/40'
                }`}
                style={{ width: `${processedLevel}%` }}
              />
              {audioDevices.noiseGateEnabled !== false && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                  style={{ left: `${audioDevices.noiseGateThreshold ?? 14}%` }}
                  title="ノイズゲートしきい値"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMonitorEnabled((v) => !v)}
                className={`h-8 px-3 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 ${
                  monitorEnabled
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/50 text-frost-ice-light'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>リアルタイム試聴 {monitorEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={toggleRecordSample}
                disabled={!testingMic}
                className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[11px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {recordingSample ? (
                  <Square className="w-3 h-3 text-red-400 fill-current" />
                ) : (
                  <Play className="w-3 h-3 text-frost-ice" />
                )}
                <span>{recordingSample ? '録音停止' : '5秒録音して再生'}</span>
              </button>
            </div>
            {recordedUrl && (
              <audio controls src={recordedUrl} className="w-full h-8 mt-1" />
            )}
            <audio ref={monitorAudioRef} autoPlay className="hidden" />
          </div>
        </section>

        {/* Frostmod (F12 rounded glass overlay mod) */}
        <section className="rounded-2xl bg-frost-surface border border-frost-ice/30 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-sm font-bold text-white">Frostmod（F12 軽量化＆角丸 Frostchat MOD）</h2>
            <p className="text-xs text-[#9AA4B4] leading-relaxed">
              Fabric 1.21.11 向けの角丸ダークガラス UI オーバーレイ MOD ソース一式をダウンロードできます（F12 で開閉・見た目維持の FPS 最適化・HUD・内蔵 Frostchat）。※実行環境の制約上、.jar はローカルの Java 21 環境で <span className="font-mono text-white">./gradlew build</span> を実行して生成してください。
            </p>
          </div>
          <a
            href={apiUrl('/api/frostmod/project-zip')}
            download="frostmod-1.0.0+1.21.11-src.zip"
            className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Frostmod ソース (.zip)</span>
          </a>
        </section>

        {/* Privacy & Discord */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white">{t(language, 'privacyTitle')}</h2>
            <label className="flex items-center justify-between gap-2 text-xs text-[#C5CEDD] cursor-pointer">
              <span>{t(language, 'shareServerLabel')}</span>
              <input
                type="checkbox"
                checked={shareCurrentServer}
                onChange={(e) => onUpdateShareCurrentServer(e.target.checked)}
                className="accent-[#2F8CFF]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-[#C5CEDD] cursor-pointer">
              <span>{t(language, 'persistDmLabel')}</span>
              <input
                type="checkbox"
                checked={persistDmHistory}
                onChange={(e) => onUpdatePersistDmHistory(e.target.checked)}
                className="accent-[#2F8CFF]"
              />
            </label>
          </section>

          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">{t(language, 'discordTitle')}</h2>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                  !discordRpc.enabled
                    ? 'bg-white/5 text-[#8E99AD]'
                    : discordStatus?.connected
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : !discordRpc.clientId.trim()
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {!discordRpc.enabled
                  ? 'オフ'
                  : !discordRpc.clientId.trim()
                  ? 'Client ID未設定'
                  : discordStatus?.connected
                  ? 'オンライン'
                  : discordStatus?.status === 'waiting-discord'
                  ? 'Discord起動待ち'
                  : '自動接続待機'}
              </span>
            </div>
            <label className="flex items-center justify-between gap-2 text-xs text-[#C5CEDD] cursor-pointer">
              <span>{t(language, 'discordEnable')}</span>
              <input
                type="checkbox"
                checked={discordRpc.enabled}
                onChange={(e) =>
                  onUpdateDiscordRpc({ ...discordRpc, enabled: e.target.checked })
                }
                className="accent-[#2F8CFF]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-[#C5CEDD] cursor-pointer">
              <span>プレイ経過時間をカウント表示</span>
              <input
                type="checkbox"
                checked={discordRpc.showElapsedTime !== false}
                onChange={(e) =>
                  onUpdateDiscordRpc({ ...discordRpc, showElapsedTime: e.target.checked })
                }
                className="accent-[#2F8CFF]"
              />
            </label>
            <input
              type="text"
              value={discordRpc.clientId}
              onChange={(e) =>
                onUpdateDiscordRpc({ ...discordRpc, clientId: e.target.value })
              }
              placeholder="Discord Application ID（17〜20桁の数字）"
              className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white font-mono"
            />
            <p className="text-[11px] leading-relaxed text-[#8E99AD]">
              一度 Application ID を保存すると、デスクトップ版では起動時や Discord 再起動時に自動でオンライン接続され、Minecraft のプレイ時間も途中でリセットされずカウントされます。
            </p>
          </section>
        </div>

        {/* Reset */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-white">{t(language, 'resetTitle')}</div>
          <button
            onClick={() => {
              if (window.confirm(t(language, 'resetConfirm'))) {
                onResetAllData();
              }
            }}
            className="h-9 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-xs font-bold text-red-200 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(language, 'resetBtn')}</span>
          </button>
        </section>
      </div>
    </div>
  );
};
