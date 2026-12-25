import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Clock,
  Film,
  FolderOpen,
  Play,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getFrostDesktop, type FlashbackReplayEntry } from '../services/desktopBridge';

interface FlashbackReplaysPanelProps {
  instanceId: string;
  mcVersion: string;
  onPlayInstance: () => void;
  onNotify: (msg: string) => void;
}

function formatDuration(ms?: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export const FlashbackReplaysPanel: React.FC<FlashbackReplaysPanelProps> = ({
  instanceId,
  mcVersion,
  onPlayInstance,
  onNotify,
}) => {
  const desktop = getFrostDesktop();
  const isDesktop = Boolean(desktop?.isDesktop && desktop.listFlashbackReplays);

  const [replays, setReplays] = useState<FlashbackReplayEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'flashback' | 'replaymod'>('all');
  const [selected, setSelected] = useState<FlashbackReplayEntry | null>(null);
  const [replayDir, setReplayDir] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDesktopReplays = useCallback(async () => {
    if (!desktop?.listFlashbackReplays) return;
    setLoading(true);
    try {
      const res = await desktop.listFlashbackReplays(instanceId);
      if (res.ok) {
        setReplays(res.replays || []);
        setReplayDir(res.dir || '');
      } else if (res.error) {
        onNotify(`リプレイ読み込み失敗: ${res.error}`);
      }
    } finally {
      setLoading(false);
    }
  }, [desktop, instanceId, onNotify]);

  useEffect(() => {
    if (isDesktop) {
      void loadDesktopReplays();
    }
  }, [isDesktop, loadDesktopReplays]);

  const handleImportDesktop = async () => {
    if (!desktop?.importFlashbackReplay) return;
    const res = await desktop.importFlashbackReplay(instanceId);
    if (res.ok && res.imported && res.imported > 0) {
      onNotify(`${res.imported} 件のリプレイを読み込みました`);
      void loadDesktopReplays();
    } else if (!res.ok && res.error) {
      onNotify(`インポート失敗: ${res.error}`);
    }
  };

  const handleBrowserPreviewFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setLoading(true);
    const added: FlashbackReplayEntry[] = [];
    try {
      for (const file of Array.from(files)) {
        if (!/\.(zip|mcpr)$/i.test(file.name)) continue;
        const format: 'flashback' | 'replaymod' = file.name.toLowerCase().endsWith('.mcpr')
          ? 'replaymod'
          : 'flashback';
        let name = file.name.replace(/\.(zip|mcpr)$/i, '');
        let durationMs: number | undefined;
        let detectedMc: string | undefined;
        let serverIp: string | undefined;
        let totalTicks: number | undefined;
        let thumbnailDataUrl: string | undefined;
        let entriesCount = 0;

        try {
          const zip = await JSZip.loadAsync(file);
          const allNames = Object.keys(zip.files);
          entriesCount = allNames.length;
          const metaKey = allNames.find((n) => /(^|\/)(metadata|metaData)\.json$/i.test(n));
          if (metaKey) {
            const raw = await zip.files[metaKey].async('string');
            const json = JSON.parse(raw) as Record<string, unknown>;
            if (typeof json.name === 'string' && json.name.trim()) name = json.name.trim();
            if (typeof json.duration === 'number') durationMs = json.duration;
            else if (typeof json.duration_ms === 'number') durationMs = json.duration_ms;
            else if (typeof json.total_ticks === 'number') {
              totalTicks = json.total_ticks;
              durationMs = Math.round(json.total_ticks * 50);
            } else if (typeof json.totalTicks === 'number') {
              totalTicks = json.totalTicks;
              durationMs = Math.round(json.totalTicks * 50);
            }
            if (typeof json.mcversion === 'string') detectedMc = json.mcversion;
            else if (typeof json.version_string === 'string') detectedMc = json.version_string;
            else if (typeof json.mc_version === 'string') detectedMc = json.mc_version;
            if (typeof json.serverName === 'string' && json.serverName) serverIp = json.serverName;
            else if (typeof json.server === 'string' && json.server) serverIp = json.server;
          }
          const thumbKey = allNames.find((n) =>
            /(^|\/)(icon|thumb|thumbnail|preview)\.(png|jpe?g|webp)$/i.test(n)
          );
          if (thumbKey) {
            const ext = thumbKey.split('.').pop()?.toLowerCase() || 'png';
            const mime = ext === 'jpg' ? 'jpeg' : ext;
            const b64 = await zip.files[thumbKey].async('base64');
            thumbnailDataUrl = `data:image/${mime};base64,${b64}`;
          }
        } catch {
          // Keep basic file info
        }

        added.push({
          id: `preview-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          format,
          sizeBytes: file.size,
          modifiedAt: new Date(file.lastModified).toISOString(),
          name,
          durationMs,
          mcVersion: detectedMc,
          serverIp,
          totalTicks,
          thumbnailDataUrl,
          entriesCount,
        });
      }
      if (added.length > 0) {
        setReplays((prev) => [...added, ...prev]);
        onNotify(`${added.length} 件のリプレイを読み込みました`);
      } else {
        onNotify('.zip（Flashback）または .mcpr（ReplayMod）を選択してください');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (entry: FlashbackReplayEntry) => {
    if (isDesktop && desktop?.deleteFlashbackReplay) {
      const res = await desktop.deleteFlashbackReplay({
        instanceId,
        fileName: entry.fileName,
        format: entry.format,
      });
      if (res.ok) {
        setReplays((prev) => prev.filter((r) => r.id !== entry.id));
        if (selected?.id === entry.id) setSelected(null);
        onNotify(`リプレイ「${entry.name}」を削除しました`);
      } else {
        onNotify(`削除失敗: ${res.error || 'エラー'}`);
      }
    } else {
      setReplays((prev) => prev.filter((r) => r.id !== entry.id));
      if (selected?.id === entry.id) setSelected(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return replays.filter((r) => {
      if (formatFilter !== 'all' && r.format !== formatFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        (r.mcVersion || '').toLowerCase().includes(q) ||
        (r.serverIp || '').toLowerCase().includes(q)
      );
    });
  }, [replays, query, formatFilter]);

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.mcpr"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleBrowserPreviewFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Header bar */}
      <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-frost-ice" />
            <span>Flashback / ReplayMod リプレイビューアー</span>
          </h3>
          <p className="text-[11px] text-[#8E99AD] mt-0.5">
            {isDesktop
              ? `保存先: ${replayDir || 'flashback/replays'}（自動スキャン）`
              : 'Flashback（.zip）や ReplayMod（.mcpr）をドロップまたは選択して中身・サムネイルを確認できます。'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isDesktop ? (
            <>
              <button
                type="button"
                onClick={() => void loadDesktopReplays()}
                className="h-8 px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>更新</span>
              </button>
              <button
                type="button"
                onClick={() => void desktop?.openFlashbackFolder?.(instanceId)}
                className="h-8 px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5 text-frost-ice" />
                <span>フォルダを開く</span>
              </button>
              <button
                type="button"
                onClick={() => void handleImportDesktop()}
                className="h-8 px-3 rounded-lg frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>インポート</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 rounded-lg frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>.zip / .mcpr をプレビュー</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="リプレイ名・サーバー・バージョンで検索..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
          />
        </div>
        {([
          ['all', 'すべて'],
          ['flashback', 'Flashback'],
          ['replaymod', 'ReplayMod'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFormatFilter(id)}
            className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors ${
              formatFilter === id
                ? 'bg-[var(--frost-blue-soft)] border-frost-ice text-white'
                : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Replay cards grid */}
      {filtered.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!isDesktop) void handleBrowserPreviewFiles(e.dataTransfer.files);
          }}
          className="rounded-2xl border border-dashed border-white/15 bg-frost-surface/60 p-10 text-center space-y-2.5"
        >
          <Film className="w-8 h-8 text-frost-ice/60 mx-auto" />
          <div className="text-sm font-bold text-white">
            {replays.length === 0 ? 'リプレイがまだ見つかりません' : '条件に一致するリプレイがありません'}
          </div>
          <p className="text-xs text-[#8E99AD] max-w-md mx-auto">
            {isDesktop
              ? `このインスタンス（${mcVersion}）で Flashback MOD を使って録画すると、flashback/replays 内の録画がここに自動で並びます。`
              : '上のボタンまたはドラッグ＆ドロップで .zip / .mcpr ファイルを読み込むと、詳細・サムネイルを確認できます。'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelected(item)}
              className="group rounded-2xl bg-frost-surface border border-[var(--frost-border)] hover:border-frost-ice/50 overflow-hidden cursor-pointer transition-all flex flex-col"
            >
              <div className="relative aspect-video bg-gradient-to-br from-[#0e1b2e] to-[#080d17] flex items-center justify-center overflow-hidden">
                {item.thumbnailDataUrl ? (
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <Film className="w-10 h-10 text-frost-ice/40" />
                )}
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/75 text-white border border-white/15 uppercase">
                  {item.format === 'flashback' ? 'Flashback' : 'ReplayMod'}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/80 text-white tabular-nums">
                  {formatDuration(item.durationMs)}
                </span>
              </div>
              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-white truncate">{item.name}</div>
                  <div className="text-[10px] text-[#8E99AD] truncate mt-0.5">{item.fileName}</div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#9AA4B4] pt-2 border-t border-white/8">
                  <span>{item.mcVersion ? `MC ${item.mcVersion}` : `MC ${mcVersion}`}</span>
                  <span>{formatSize(item.sizeBytes)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail / Launch Preview Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-video bg-[#080d17] flex items-center justify-center">
              {selected.thumbnailDataUrl ? (
                <img
                  src={selected.thumbnailDataUrl}
                  alt={selected.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Film className="w-12 h-12 text-frost-ice/45" />
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <div className="text-base font-bold text-white">{selected.name}</div>
                <div className="text-[11px] text-[#8E99AD] break-all mt-0.5">{selected.fileName}</div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-frost-bg border border-[var(--frost-border)] p-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-frost-ice shrink-0" />
                  <div>
                    <div className="text-[10px] text-[#8E99AD]">長さ</div>
                    <div className="font-bold text-white tabular-nums">{formatDuration(selected.durationMs)}</div>
                  </div>
                </div>
                <div className="rounded-xl bg-frost-bg border border-[var(--frost-border)] p-3 flex items-center gap-2">
                  <Server className="w-4 h-4 text-frost-ice shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#8E99AD]">サーバー / 環境</div>
                    <div className="font-bold text-white truncate">
                      {selected.serverIp || `MC ${selected.mcVersion || mcVersion}`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E99AD]">
                <span>サイズ: {formatSize(selected.sizeBytes)}</span>
                <span>更新: {new Date(selected.modifiedAt).toLocaleString('ja-JP')}</span>
                {typeof selected.entriesCount === 'number' && selected.entriesCount > 0 && (
                  <span>内部ファイル: {selected.entriesCount} 件</span>
                )}
              </div>

              <p className="text-[11px] text-[#9AA4B4] bg-white/5 rounded-xl p-3 border border-white/8">
                ※ リプレイの3Dカメラ再生はMinecraft内の Flashback / ReplayMod 画面で行います。「マイクラで開く」からそのまま起動できます。
              </p>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDelete(selected)}
                  className="h-9 px-3.5 rounded-xl bg-red-500/12 hover:bg-red-500/22 border border-red-400/25 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>削除</span>
                </button>
                <div className="flex items-center gap-2">
                  {isDesktop && (
                    <button
                      type="button"
                      onClick={() => void desktop?.openFlashbackFolder?.(instanceId)}
                      className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>場所</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      onPlayInstance();
                    }}
                    className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>マイクラで開く</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
