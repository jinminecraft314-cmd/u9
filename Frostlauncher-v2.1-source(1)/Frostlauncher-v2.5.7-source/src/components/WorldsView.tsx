import React, { useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  FolderOpen,
  Globe,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Instance, WorldSave } from '../types/launcher';
import { InstanceIcon } from './InstanceIcon';
import { getFrostDesktop } from '../services/desktopBridge';

interface WorldsViewProps {
  instances: Instance[];
  onLaunchWorld: (instanceId: string, worldName: string) => void;
  onOpenInstance: (instanceId: string) => void;
  onUpdateInstance?: (updated: Instance) => void;
  onNotify?: (msg: string) => void;
}

const MODE_LABELS: Record<number, WorldSave['mode']> = {
  0: 'サバイバル',
  1: 'クリエイティブ',
  2: 'アドベンチャー',
  3: 'スペクテイター',
};

const MODE_TO_TYPE: Record<WorldSave['mode'], number> = {
  'サバイバル': 0,
  'クリエイティブ': 1,
  'アドベンチャー': 2,
  'スペクテイター': 3,
  'ハードコア': 0,
};

export const WorldsView: React.FC<WorldsViewProps> = ({
  instances,
  onLaunchWorld,
  onOpenInstance,
  onUpdateInstance,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [selectedInstId, setSelectedInstId] = useState<string>('all');
  const [scanning, setScanning] = useState(false);

  const scanAllWorlds = async (silent = false) => {
    const desk = getFrostDesktop();
    if (!desk?.scanInstance || !onUpdateInstance) return;
    setScanning(true);
    try {
      let updatedCount = 0;
      for (const inst of instances) {
        try {
          const res = await desk.scanInstance(inst.id);
          if (!res.ok) continue;
          const mapped: WorldSave[] = (res.worlds || []).map((w) => {
            const gt = typeof w.gameType === 'number' ? w.gameType : 0;
            return {
              id: `world-${w.name}`,
              name: w.name,
              mode: w.hardcore ? 'ハードコア' : MODE_LABELS[gt] || 'サバイバル',
              lastPlayed: w.lastModified.slice(0, 10),
              sizeMb: Math.max(0.1, Number((w.sizeBytes / (1024 * 1024)).toFixed(1))),
              version: inst.mcVersion,
              enabled: true,
              allowCommands: Boolean(w.allowCommands),
              gameType: gt,
              hardcore: Boolean(w.hardcore),
              iconPreset: 'grass',
              iconDataUrl: w.iconDataUrl,
            };
          });
          onUpdateInstance({ ...inst, worlds: mapped });
          updatedCount += mapped.length;
        } catch {
          // skip inaccessible instance
        }
      }
      if (!silent) onNotify?.(`全インスタンスのワールドを再スキャンしました (${updatedCount} 件)`);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (getFrostDesktop()?.scanInstance && instances.length > 0) {
      void scanAllWorlds(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allWorlds = instances.flatMap((inst) =>
    inst.worlds.map((world) => ({ inst, world }))
  );

  const filtered = allWorlds.filter(({ inst, world }) => {
    if (selectedInstId !== 'all' && inst.id !== selectedInstId) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${world.name} ${inst.name} ${world.mode} ${world.version}`
      .toLowerCase()
      .includes(q);
  });

  const handleToggleCheats = async (inst: Instance, world: WorldSave) => {
    const nextVal = !world.allowCommands;
    const desk = getFrostDesktop();
    if (desk?.updateWorldNbt) {
      const res = await desk.updateWorldNbt({
        instanceId: inst.id,
        worldName: world.name,
        allowCommands: nextVal,
      });
      if (!res.ok) {
        onNotify?.(res.error || 'チート設定の更新に失敗しました');
        return;
      }
    }
    onUpdateInstance?.({
      ...inst,
      worlds: inst.worlds.map((w) =>
        w.id === world.id ? { ...w, allowCommands: nextVal } : w
      ),
    });
    onNotify?.(`「${world.name}」のチートを ${nextVal ? 'ON' : 'OFF'} にしました（level.dat 更新済み）`);
  };

  const handleChangeMode = async (inst: Instance, world: WorldSave, mode: WorldSave['mode']) => {
    const gameType = MODE_TO_TYPE[mode] ?? 0;
    const hardcore = mode === 'ハードコア';
    const desk = getFrostDesktop();
    if (desk?.updateWorldNbt) {
      const res = await desk.updateWorldNbt({
        instanceId: inst.id,
        worldName: world.name,
        gameType,
        hardcore,
      });
      if (!res.ok) {
        onNotify?.(res.error || 'ゲームモード更新に失敗しました');
        return;
      }
    }
    onUpdateInstance?.({
      ...inst,
      worlds: inst.worlds.map((w) =>
        w.id === world.id ? { ...w, mode, gameType, hardcore } : w
      ),
    });
    onNotify?.(`「${world.name}」を ${mode} に上書きしました`);
  };

  const handleDuplicate = async (inst: Instance, world: WorldSave) => {
    const desk = getFrostDesktop();
    if (desk?.duplicateWorld) {
      const res = await desk.duplicateWorld({
        instanceId: inst.id,
        worldName: world.name,
      });
      if (!res.ok) {
        onNotify?.(res.error || 'ワールド複製に失敗しました');
        return;
      }
      onNotify?.(`ワールド「${res.worldName}」をバックアップ複製しました`);
      void scanAllWorlds(true);
    } else {
      onNotify?.('デスクトップ版でのみ実ワールドの複製に対応しています');
    }
  };

  const handleDeleteWorld = async (inst: Instance, world: WorldSave) => {
    const desk = getFrostDesktop();
    if (desk?.removePackFile) {
      await desk.removePackFile({
        instanceId: inst.id,
        folder: 'saves',
        filename: world.name,
      });
    }
    onUpdateInstance?.({
      ...inst,
      worlds: inst.worlds.filter((w) => w.id !== world.id),
    });
    onNotify?.(`ワールド「${world.name}」を削除しました`);
  };

  const handleCreateWorldShortcut = async (inst: Instance, world: WorldSave) => {
    const desk = getFrostDesktop();
    if (!desk?.createShortcut) {
      onNotify?.('デスクトップ版でのみショートカット作成に対応しています');
      return;
    }
    const res = await desk.createShortcut({
      instanceId: inst.id,
      instanceName: inst.name,
      worldName: world.name,
    });
    if (res.ok) {
      onNotify?.(`デスクトップに「${world.name}」直接起動ショートカットを作成しました`);
    } else {
      onNotify?.(res.error || 'ショートカット作成に失敗しました');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-frost-bg">
      <div className="max-w-[1440px] mx-auto px-5 py-5 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-white">ワールド一覧</h1>
            <p className="text-xs text-[#9AA4B4]">
              インスタンスごとにワールドを管理。アイコン表示・チートON/OFF・ゲームモード上書き・複製・直接起動ショートカットに対応。
            </p>
          </div>
          {getFrostDesktop()?.scanInstance && (
            <button
              type="button"
              onClick={() => void scanAllWorlds(false)}
              disabled={scanning}
              className="h-9 px-3.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-frost-ice ${scanning ? 'animate-spin' : ''}`} />
              <span>再スキャン</span>
            </button>
          )}
        </div>

        {/* Instance Filter Chips + Search */}
        <div className="flex flex-col gap-3">
          {instances.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedInstId('all')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  selectedInstId === 'all'
                    ? 'bg-frost-blue border-frost-ice text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
              >
                すべて ({allWorlds.length})
              </button>
              {instances.map((inst) => (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setSelectedInstId(inst.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                    selectedInstId === inst.id
                      ? 'bg-frost-blue border-frost-ice text-white'
                      : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  <span className="max-w-[140px] truncate">{inst.name}</span>
                  <span className="opacity-70 tabular-nums">({inst.worlds.length})</span>
                </button>
              ))}
            </div>
          )}

          {allWorlds.length > 0 && (
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ワールド名・インスタンス名・モードで検索..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-frost-surface border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-xs text-white placeholder:text-[#6B7485]"
              />
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-frost-surface border border-dashed border-[var(--frost-border-strong)] p-12 text-center space-y-2">
            <Globe className="w-7 h-7 text-[#6B7485] mx-auto" />
            <p className="text-sm font-semibold text-white">表示できるワールドがありません</p>
            <p className="text-xs text-[#8E99AD]">
              インスタンスを作成してプレイするか、上の「再スキャン」を押してください。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pb-6">
            {filtered.map(({ inst, world }) => (
              <div
                key={`${inst.id}-${world.id}`}
                className="rounded-2xl bg-frost-surface hover:bg-[#1A202C] border border-[var(--frost-border)] p-4 flex flex-col gap-3 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {world.iconDataUrl ? (
                      <img
                        src={world.iconDataUrl}
                        alt={world.name}
                        className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0 [image-rendering:pixelated]"
                      />
                    ) : (
                      <InstanceIcon
                        preset={world.iconPreset}
                        customSrc={inst.customIconDataUrl}
                        size="md"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                        <span className="truncate">{world.name}</span>
                        {world.allowCommands && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 border border-amber-400/40 text-amber-200 shrink-0">
                            チートON
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-[#9AA4B4]">
                        <button
                          type="button"
                          onClick={() => onOpenInstance(inst.id)}
                          className="text-frost-ice-light hover:underline"
                        >
                          {inst.name}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{world.sizeMb}MB</span>
                        <span aria-hidden="true">·</span>
                        <span>{world.lastPlayed}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onLaunchWorld(inst.id, world.name)}
                    className="px-3.5 py-2 rounded-lg frost-primary-btn text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>直接起動</span>
                  </button>
                </div>

                {/* World NBT / Backup / Folder / Shortcut actions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/8">
                  <select
                    value={world.mode}
                    onChange={(e) =>
                      void handleChangeMode(inst, world, e.target.value as WorldSave['mode'])
                    }
                    className="h-7 px-2 rounded-lg bg-frost-input border border-[var(--frost-border)] text-[11px] text-white"
                    title="ゲームモードを上書き (level.dat)"
                  >
                    <option value="サバイバル">サバイバル</option>
                    <option value="クリエイティブ">クリエイティブ</option>
                    <option value="アドベンチャー">アドベンチャー</option>
                    <option value="スペクテイター">スペクテイター</option>
                    <option value="ハードコア">ハードコア</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleToggleCheats(inst, world)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      world.allowCommands
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
                        : 'bg-white/5 border-white/12 text-[#9AA4B4] hover:text-white'
                    }`}
                    title="level.dat のチート許可を切り替え"
                  >
                    {world.allowCommands ? (
                      <ShieldCheck className="w-3 h-3" />
                    ) : (
                      <ShieldAlert className="w-3 h-3" />
                    )}
                    <span>{world.allowCommands ? 'チート: ON' : 'チート: OFF'}</span>
                  </button>

                  <div className="flex items-center gap-1 ml-auto">
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(inst, world)}
                      className="h-7 px-2 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] text-[#CBD5E1] inline-flex items-center gap-1"
                      title="ワールドを複製・バックアップ"
                    >
                      <Copy className="w-3 h-3" />
                      <span>複製</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const desk = getFrostDesktop();
                        if (desk?.openWorldFolder) {
                          void desk.openWorldFolder({ instanceId: inst.id, worldName: world.name });
                        } else {
                          onNotify?.('デスクトップ版でワールドフォルダを開けます');
                        }
                      }}
                      className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-[#CBD5E1] inline-flex items-center justify-center"
                      title="ワールドフォルダを開く"
                    >
                      <FolderOpen className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateWorldShortcut(inst, world)}
                      className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-frost-ice inline-flex items-center justify-center"
                      title="デスクトップにショートカット作成"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWorld(inst, world)}
                      className="h-7 w-7 rounded-lg bg-red-500/10 hover:bg-red-500/22 border border-red-400/25 text-red-300 inline-flex items-center justify-center"
                      title="ワールドを削除"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
