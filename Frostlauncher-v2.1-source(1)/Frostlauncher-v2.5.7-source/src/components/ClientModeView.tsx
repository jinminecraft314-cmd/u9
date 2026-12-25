import React, { useMemo, useState } from 'react';
import {
  Crosshair,
  Gauge,
  MessageSquare,
  Mic,
  Play,
  Sliders,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import type { ClientModeConfig, FpsBoostProfile, Instance } from '../types/launcher';
import {
  CLIENT_MODULES,
  FPS_BOOST_PRESETS,
  type ClientModuleMeta,
} from '../data/clientModules';

interface ClientModeViewProps {
  config: ClientModeConfig;
  instances: Instance[];
  onChangeConfig: (next: ClientModeConfig) => void;
  onApplyFpsPresetToInstance: (instanceId: string, profile: FpsBoostProfile) => void;
  onLaunchClientInstance: (instanceId: string) => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: Array<{ key: 'all' | ClientModuleMeta['category']; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'hud', label: 'HUD' },
  { key: 'pvp', label: 'PvP / 1.8.9' },
  { key: 'visual', label: 'ビジュアル' },
  { key: 'utility', label: '便利機能' },
  { key: 'social', label: 'チャット / VC' },
];

export const ClientModeView: React.FC<ClientModeViewProps> = ({
  config,
  instances,
  onChangeConfig,
  onApplyFpsPresetToInstance,
  onLaunchClientInstance,
  onNotify,
}) => {
  const [category, setCategory] = useState<'all' | ClientModuleMeta['category']>('all');
  const [showOverlaySim, setShowOverlaySim] = useState(false);
  const [selectedInstId, setSelectedInstId] = useState<string>(instances[0]?.id || '');

  const filteredModules = useMemo(() => {
    if (category === 'all') return CLIENT_MODULES;
    return CLIENT_MODULES.filter((m) => m.category === category);
  }, [category]);

  const activePreset =
    FPS_BOOST_PRESETS.find((p) => p.id === config.fpsBoostProfile) || FPS_BOOST_PRESETS[1];

  const targetInstance =
    instances.find((i) => i.id === selectedInstId) || instances[0] || null;

  const toggleModule = (id: string) => {
    const prev = config.modules[id] || { id, enabled: false };
    onChangeConfig({
      ...config,
      modules: {
        ...config.modules,
        [id]: { ...prev, enabled: !prev.enabled },
      },
    });
  };

  const enabledCount = Object.values(config.modules).filter((m) => m.enabled).length;

  return (
    <div className="flex-1 min-w-0 overflow-y-auto bg-frost-bg">
      <div className="max-w-[1340px] mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Top Hero Header */}
        <div className="rounded-3xl bg-frost-surface border border-[var(--frost-border)] p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-frost-ice">
              <Zap className="w-4 h-4" />
              <span>Frost Edition · Client Mode（コスメなし・性能特化）</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              クライアントモード ({config.editionName})
            </h1>
            <p className="text-xs text-[#9AA4B4] leading-relaxed">
              OneClient / Lunar / Badlion 定番のHUD・PvP・1.8.9向け機能・見た目維持FPSブーストをまとめて設定できます。起動時は <span className="font-mono text-white">frost-edition.json</span> としてインスタンスへ出力されます。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() =>
                onChangeConfig({ ...config, enabled: !config.enabled })
              }
              className={`h-10 px-4 rounded-xl text-xs font-bold border transition-colors ${
                config.enabled
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4]'
              }`}
            >
              Client Mode: {config.enabled ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setShowOverlaySim((v) => !v)}
              className="h-10 px-4 rounded-xl bg-frost-surface-hover hover:bg-frost-surface-elevated border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-frost-ice" />
              <span>Right Shift HUDプレビュー</span>
            </button>

            {targetInstance && (
              <button
                onClick={() => {
                  onApplyFpsPresetToInstance(targetInstance.id, config.fpsBoostProfile);
                  onLaunchClientInstance(targetInstance.id);
                }}
                className="h-10 px-5 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Frost Edition で起動</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Right-Shift HUD Preview */}
        {showOverlaySim && (
          <div className="relative rounded-3xl overflow-hidden border border-frost-ice/40 bg-[#0b1220] aspect-[16/7] min-h-[260px] p-4 select-none">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_35%,rgba(56,189,248,0.16),transparent_60%)]" />
            <div className="relative w-full h-full">
              {CLIENT_MODULES.filter((m) => config.modules[m.id]?.enabled && m.sampleText).map(
                (m) => (
                  <div
                    key={m.id}
                    className="absolute px-2.5 py-1 rounded-lg bg-black/55 border border-white/15 text-[11px] font-mono text-white shadow-lg frost-keep-white"
                    style={{
                      left: `${m.defaultX ?? 10}%`,
                      top: `${m.defaultY ?? 10}%`,
                    }}
                  >
                    {m.sampleText}
                  </div>
                )
              )}

              {/* Center Crosshair Preview */}
              {config.modules.crosshair?.enabled && (
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                  {config.crosshairStyle === 'dot' && (
                    <div
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: config.crosshairColor }}
                    />
                  )}
                  {config.crosshairStyle === 'circle' && (
                    <div
                      className="w-4 h-4 rounded-full border-2"
                      style={{ borderColor: config.crosshairColor }}
                    />
                  )}
                  {(config.crosshairStyle === 'cross' || config.crosshairStyle === 'chevron') && (
                    <div className="relative w-5 h-5 flex items-center justify-center">
                      <div
                        className="absolute w-4 h-0.5"
                        style={{ backgroundColor: config.crosshairColor }}
                      />
                      <div
                        className="absolute h-4 w-0.5"
                        style={{ backgroundColor: config.crosshairColor }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* In-game Chat / VC Overlay Preview */}
              {config.inGameChatOverlay && (
                <div className="absolute left-3 bottom-3 w-56 rounded-xl bg-black/60 border border-white/15 p-2 space-y-1 text-[10px] text-white/90 frost-keep-white">
                  <div className="flex items-center gap-1 text-sky-300 font-semibold">
                    <MessageSquare className="w-3 h-3" />
                    <span>Frost Chat</span>
                  </div>
                  <div>Steve: 今からサーバー行く？</div>
                </div>
              )}

              {config.inGameVcOverlay && (
                <div className="absolute right-3 bottom-3 rounded-xl bg-black/60 border border-white/15 px-2.5 py-1.5 flex items-center gap-2 text-[10px] text-emerald-300 frost-keep-white">
                  <Mic className="w-3 h-3" />
                  <span>VC 接続中 · Speaking</span>
                </div>
              )}
            </div>
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-[10px] font-mono text-white/80 frost-keep-white">
              Right Shift メニュー プレビュー（有効モジュール {enabledCount}個）
            </div>
          </div>
        )}

        {/* Appearance-Preserving FPS Boost Selector (Low-Spec & High-Spec) */}
        <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Gauge className="w-4 h-4 text-frost-ice" />
                <span>見た目を変えない FPS ブースト設定</span>
              </h2>
              <p className="text-xs text-[#9AA4B4]">
                低スペPCでも高スペPCでも、画質や世界観を保ったまま最適なJVM引数と軽量化MOD構成を適用します。
              </p>
            </div>
            {instances.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={selectedInstId}
                  onChange={(e) => setSelectedInstId(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-frost-input border border-[var(--frost-border)] text-xs text-white"
                >
                  {instances.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.mcVersion})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    if (!targetInstance) return;
                    onApplyFpsPresetToInstance(targetInstance.id, config.fpsBoostProfile);
                    onNotify(`${targetInstance.name} に「${activePreset.label}」のJVM引数を適用しました`);
                  }}
                  className="h-9 px-3.5 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>適用する</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FPS_BOOST_PRESETS.map((preset) => {
              const selected = config.fpsBoostProfile === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() =>
                    onChangeConfig({ ...config, fpsBoostProfile: preset.id })
                  }
                  className={`rounded-2xl p-4 text-left border transition-colors space-y-1.5 ${
                    selected
                      ? 'bg-[var(--frost-blue-soft)] border-frost-ice'
                      : 'bg-frost-bg border-[var(--frost-border)] hover:border-frost-ice/40'
                  }`}
                >
                  <div className="text-sm font-bold text-white">{preset.label}</div>
                  <div className="text-[11px] font-semibold text-frost-ice">{preset.target}</div>
                  <p className="text-[11px] text-[#9AA4B4] leading-relaxed">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Crosshair, 1.8.9 Mode & Overlays Quick Bar */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Swords className="w-4 h-4 text-frost-ice" />
              <span>1.8.9 PvP 互換モード</span>
            </div>
            <label className="flex items-center justify-between gap-2 text-xs text-[#C5CEDD]">
              <span>旧アニメ・LowFire・NoHurtCam</span>
              <input
                type="checkbox"
                checked={config.oldPvp189Mode}
                onChange={(e) =>
                  onChangeConfig({ ...config, oldPvp189Mode: e.target.checked })
                }
                className="accent-frost-blue w-4 h-4"
              />
            </label>
          </div>

          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-frost-ice" />
              <span>クロスヘア設定</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={config.crosshairStyle}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    crosshairStyle: e.target.value as ClientModeConfig['crosshairStyle'],
                  })
                }
                className="flex-1 h-8 px-2 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="cross">十字 (Cross)</option>
                <option value="dot">ドット (Dot)</option>
                <option value="circle">サークル (Circle)</option>
              </select>
              <input
                type="color"
                value={config.crosshairColor}
                onChange={(e) =>
                  onChangeConfig({ ...config, crosshairColor: e.target.value })
                }
                className="w-9 h-8 rounded cursor-pointer border border-[var(--frost-border)] bg-transparent"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-2.5">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-frost-ice" />
              <span>ゲーム内チャット / VC オーバーレイ</span>
            </div>
            <label className="flex items-center justify-between text-xs text-[#C5CEDD]">
              <span>チャットオーバーレイ</span>
              <input
                type="checkbox"
                checked={config.inGameChatOverlay}
                onChange={(e) =>
                  onChangeConfig({ ...config, inGameChatOverlay: e.target.checked })
                }
                className="accent-frost-blue w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[#C5CEDD]">
              <span>VC発話オーバーレイ</span>
              <input
                type="checkbox"
                checked={config.inGameVcOverlay}
                onChange={(e) =>
                  onChangeConfig({ ...config, inGameVcOverlay: e.target.checked })
                }
                className="accent-frost-blue w-4 h-4"
              />
            </label>
          </div>
        </section>

        {/* Full Module Grid (No Cosmetics) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">
              モジュール一覧（有効 {enabledCount} / {CLIENT_MODULES.length}）
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCategory(c.key)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    category === c.key
                      ? 'bg-[var(--frost-blue-soft)] border-frost-ice text-frost-ice-light'
                      : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredModules.map((mod) => {
              const enabled = Boolean(config.modules[mod.id]?.enabled);
              return (
                <div
                  key={mod.id}
                  onClick={() => toggleModule(mod.id)}
                  className={`rounded-2xl p-4 border cursor-pointer transition-colors flex items-start justify-between gap-3 ${
                    enabled
                      ? 'bg-frost-surface border-frost-ice/45'
                      : 'bg-frost-surface/60 border-[var(--frost-border)] opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span className="truncate">{mod.name}</span>
                      {mod.supports189 && (
                        <span className="text-[10px] font-mono text-frost-ice shrink-0">
                          1.8.9+
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#9AA4B4] leading-relaxed">
                      {mod.description}
                    </p>
                  </div>
                  <div
                    className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                      enabled ? 'bg-frost-blue' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="rounded-xl bg-frost-surface border border-[var(--frost-border)] p-4 text-[11px] text-[#9AA4B4] leading-relaxed">
          ※ Client Mode の各モジュール設定は起動時にインスタンス内 <span className="font-mono text-white">config/frost-edition.json</span> および最適化JVM引数として書き出されます。ゲーム内Right Shiftオーバーレイの実体描画は専用Companion MOD連携が必要です（ブラウザ／デスクトップ上のプレビュー・プロファイル管理はそのまま動作します）。
        </div>
      </div>
    </div>
  );
};
