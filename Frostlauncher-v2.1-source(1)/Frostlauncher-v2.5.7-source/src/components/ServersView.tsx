import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Edit3,
  Globe,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Server,
  Square,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { Instance, ServerEntry } from '../types/launcher';
import {
  fetchMcServerStatus,
  formatPlaytimeSeconds,
  formatRelativeTime,
  isValidServerAddress,
  type McServerStatus,
} from '../services/mcServer';
import { InstanceIcon } from './InstanceIcon';

interface ServersViewProps {
  servers: ServerEntry[];
  instances: Instance[];
  runningServerId: string | null;
  runningInstanceId: string | null;
  activeSessionSeconds: number;
  onAddServer: (data: {
    name: string;
    address: string;
    instanceId: string;
    notes?: string;
  }) => void;
  onUpdateServer: (
    id: string,
    data: Partial<Pick<ServerEntry, 'name' | 'address' | 'instanceId' | 'notes' | 'iconDataUrl'>>
  ) => void;
  onDeleteServer: (id: string) => void;
  onJoinServer: (server: ServerEntry) => void;
  onStopRunning: () => void;
  onNewInstance: () => void;
  onNotify: (msg: string) => void;
}

export const ServersView: React.FC<ServersViewProps> = ({
  servers,
  instances,
  runningServerId,
  runningInstanceId,
  activeSessionSeconds,
  onAddServer,
  onUpdateServer,
  onDeleteServer,
  onJoinServer,
  onStopRunning,
  onNewInstance,
  onNotify,
}) => {
  const [statusMap, setStatusMap] = useState<Record<string, McServerStatus | 'loading' | 'error'>>(
    {}
  );
  const [showModal, setShowModal] = useState(false);
  const [editingServer, setEditingServer] = useState<ServerEntry | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal form state
  const [formName, setFormName] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formInstanceId, setFormInstanceId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const pingServer = useCallback(
    async (srv: ServerEntry) => {
      setStatusMap((prev) => ({ ...prev, [srv.id]: 'loading' }));
      try {
        const res = await fetchMcServerStatus(srv.address);
        setStatusMap((prev) => ({ ...prev, [srv.id]: res }));
        if (res.icon && res.icon !== srv.iconDataUrl) {
          onUpdateServer(srv.id, { iconDataUrl: res.icon });
        }
      } catch {
        setStatusMap((prev) => ({ ...prev, [srv.id]: 'error' }));
      }
    },
    [onUpdateServer]
  );

  const pingAll = useCallback(() => {
    servers.forEach((s) => {
      void pingServer(s);
    });
  }, [servers, pingServer]);

  useEffect(() => {
    servers.forEach((s) => {
      if (!statusMap[s.id]) {
        void pingServer(s);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers.length]);

  const openAddModal = () => {
    setEditingServer(null);
    setFormName('');
    setFormAddress('');
    setFormInstanceId(instances[0]?.id || '');
    setFormNotes('');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (srv: ServerEntry) => {
    setEditingServer(srv);
    setFormName(srv.name);
    setFormAddress(srv.address);
    setFormInstanceId(srv.instanceId || instances[0]?.id || '');
    setFormNotes(srv.notes || '');
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const addr = formAddress.trim();
    if (!addr || !isValidServerAddress(addr)) {
      setFormError('有効なIPまたはドメイン（例: mc.hypixel.net / 127.0.0.1:25565）を入力してください');
      return;
    }
    const name = formName.trim() || addr;
    if (editingServer) {
      onUpdateServer(editingServer.id, {
        name,
        address: addr,
        instanceId: formInstanceId,
        notes: formNotes.trim() || undefined,
      });
      setStatusMap((prev) => {
        const next = { ...prev };
        delete next[editingServer.id];
        return next;
      });
      void pingServer({ ...editingServer, name, address: addr });
    } else {
      onAddServer({
        name,
        address: addr,
        instanceId: formInstanceId,
        notes: formNotes.trim() || undefined,
      });
    }
    setShowModal(false);
  };

  const handleCopyIp = async (srv: ServerEntry) => {
    try {
      await navigator.clipboard.writeText(srv.address);
      setCopiedId(srv.id);
      onNotify(`IPをコピーしました: ${srv.address}`);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      onNotify('クリップボードにコピーできませんでした');
    }
  };

  const enriched = useMemo(() => {
    return servers.map((srv) => {
      const liveExtra = runningServerId === srv.id ? activeSessionSeconds : 0;
      return {
        ...srv,
        effectiveSeconds: (srv.totalPlaytimeSeconds || 0) + liveExtra,
        isActiveSession: runningServerId === srv.id && Boolean(runningInstanceId),
      };
    });
  }, [servers, runningServerId, runningInstanceId, activeSessionSeconds]);

  const totalPlaytimeSeconds = useMemo(
    () => enriched.reduce((sum, s) => sum + s.effectiveSeconds, 0),
    [enriched]
  );

  const onlineCount = useMemo(
    () =>
      servers.filter((s) => {
        const st = statusMap[s.id];
        return st && st !== 'loading' && st !== 'error' && st.online;
      }).length,
    [servers, statusMap]
  );

  const ranked = useMemo(
    () =>
      [...enriched]
        .filter((s) => s.effectiveSeconds > 0)
        .sort((a, b) => b.effectiveSeconds - a.effectiveSeconds),
    [enriched]
  );

  const topServer = ranked[0] || null;
  const maxSeconds = topServer?.effectiveSeconds || 1;

  return (
    <div className="flex-1 overflow-y-auto bg-frost-bg">
      <div className="max-w-6xl mx-auto px-5 py-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-frost-ice" />
              <span>サーバー</span>
            </h1>
            <p className="text-xs text-[#9AA4B4]">
              IPアドレスと使用インスタンスを紐づけて参加し、サーバーごとのプレイ時間を記録できます。
            </p>
          </div>
          <div className="flex items-center gap-2">
            {servers.length > 0 && (
              <button
                onClick={pingAll}
                className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#C5CEDD] hover:text-white inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>すべて更新</span>
              </button>
            )}
            <button
              onClick={openAddModal}
              className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>サーバーを追加</span>
            </button>
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-1">
            <div className="text-[11px] text-[#9AA4B4] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-frost-ice" />
              <span>サーバー総プレイ時間</span>
            </div>
            <div className="text-xl font-bold text-white tabular-nums">
              {formatPlaytimeSeconds(totalPlaytimeSeconds)}
            </div>
          </div>

          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-1">
            <div className="text-[11px] text-[#9AA4B4] inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>登録 / オンライン</span>
            </div>
            <div className="text-xl font-bold text-white tabular-nums">
              {servers.length}{' '}
              <span className="text-xs font-medium text-[#9AA4B4]">
                ({onlineCount} 件オンライン)
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-1 min-w-0">
            <div className="text-[11px] text-[#9AA4B4] inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>一番遊んでいるサーバー</span>
            </div>
            <div className="text-base font-bold text-white truncate">
              {topServer ? topServer.name : 'まだ記録がありません'}
            </div>
            {topServer && (
              <div className="text-[11px] font-mono text-frost-ice-light tabular-nums">
                {formatPlaytimeSeconds(topServer.effectiveSeconds)}
              </div>
            )}
          </div>
        </div>

        {/* Playtime Ranking Bars */}
        {ranked.length > 0 && (
          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">サーバー別プレイ時間</h2>
              <span className="text-[11px] text-[#8E99AD] tabular-nums">
                合計 {formatPlaytimeSeconds(totalPlaytimeSeconds)}
              </span>
            </div>
            <div className="space-y-2.5">
              {ranked.slice(0, 6).map((srv, idx) => {
                const ratio = totalPlaytimeSeconds > 0
                  ? Math.round((srv.effectiveSeconds / totalPlaytimeSeconds) * 100)
                  : 0;
                const widthPct = Math.max(4, Math.round((srv.effectiveSeconds / maxSeconds) * 100));
                return (
                  <div key={srv.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-[11px] font-mono text-[#8E99AD] shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-white truncate">{srv.name}</span>
                        {srv.isActiveSession && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-medium shrink-0">
                            プレイ中
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[#C5CEDD] tabular-nums shrink-0">
                        {formatPlaytimeSeconds(srv.effectiveSeconds)} ({ratio}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-frost-input overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${widthPct}%`,
                          background:
                            'linear-gradient(90deg, var(--frost-btn-from) 0%, var(--frost-ice) 100%)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Server list */}
        {enriched.length === 0 ? (
          <div className="rounded-2xl bg-frost-surface border border-dashed border-[var(--frost-border-strong)] p-12 text-center space-y-3">
            <Server className="w-8 h-8 text-frost-ice mx-auto opacity-80" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">サーバーがまだ登録されていません</p>
              <p className="text-xs text-[#8E99AD]">
                IPアドレスと使うインスタンスを登録すると、ワンクリック参加とプレイ時間の自動集計が使えます。
              </p>
            </div>
            <button
              onClick={openAddModal}
              className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>最初のサーバーを追加</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {enriched.map((srv) => {
              const st = statusMap[srv.id];
              const isLoading = st === 'loading';
              const online = st && st !== 'loading' && st !== 'error' ? st.online : false;
              const live = st && st !== 'loading' && st !== 'error' ? st : null;
              const linkedInst = instances.find((i) => i.id === srv.instanceId);

              return (
                <article
                  key={srv.id}
                  className={`rounded-2xl bg-frost-surface border p-4 lg:p-5 flex flex-col gap-4 transition-colors ${
                    srv.isActiveSession
                      ? 'border-frost-ice/50'
                      : 'border-[var(--frost-border)] hover:border-[var(--frost-border-strong)]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: icon + info */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-xl bg-frost-input border border-[var(--frost-border)] overflow-hidden flex items-center justify-center shrink-0">
                        {srv.iconDataUrl ? (
                          <img
                            src={srv.iconDataUrl}
                            alt={srv.name}
                            className="w-full h-full object-cover [image-rendering:pixelated]"
                          />
                        ) : (
                          <Globe className="w-6 h-6 text-[#6B7485]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-white truncate">{srv.name}</h3>
                          {isLoading ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#8E99AD]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              確認中
                            </span>
                          ) : live ? (
                            <span
                              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                                online ? 'text-emerald-300' : 'text-[#8E99AD]'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  online ? 'bg-emerald-400' : 'bg-neutral-500'
                                }`}
                              />
                              {online
                                ? `オンライン ${live.playersOnline} / ${live.playersMax}`
                                : 'オフライン'}
                            </span>
                          ) : st === 'error' ? (
                            <span className="text-[11px] text-amber-300">状態取得失敗</span>
                          ) : null}
                          {live?.version && (
                            <span className="text-[11px] font-mono text-[#8E99AD] truncate max-w-[180px]">
                              {live.version}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <button
                            onClick={() => void handleCopyIp(srv)}
                            className="font-mono text-frost-ice-light hover:underline inline-flex items-center gap-1"
                            title="IPをコピー"
                          >
                            <span>{srv.address}</span>
                            {copiedId === srv.id ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3 opacity-70" />
                            )}
                          </button>
                          {srv.notes && (
                            <span className="text-[#8E99AD] truncate max-w-[320px]">
                              {srv.notes}
                            </span>
                          )}
                        </div>

                        {live?.motd && (
                          <p className="text-[11px] text-[#8E99AD] truncate max-w-2xl">
                            {live.motd}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right: instance selector + join button */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {instances.length > 0 ? (
                        <div className="flex items-center gap-2 px-2.5 h-10 rounded-xl bg-frost-input border border-[var(--frost-border)]">
                          {linkedInst && (
                            <InstanceIcon
                              preset={linkedInst.iconPreset}
                              customSrc={linkedInst.customIconDataUrl}
                              size="sm"
                            />
                          )}
                          <select
                            value={srv.instanceId}
                            onChange={(e) =>
                              onUpdateServer(srv.id, { instanceId: e.target.value })
                            }
                            aria-label="使用インスタンス"
                            className="bg-transparent text-xs text-white focus:outline-none max-w-[160px]"
                          >
                            <option value="" className="bg-frost-surface">
                              インスタンスを選択
                            </option>
                            {instances.map((inst) => (
                              <option key={inst.id} value={inst.id} className="bg-frost-surface">
                                {inst.name} ({inst.mcVersion})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <button
                          onClick={onNewInstance}
                          className="h-10 px-3 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-dashed border-[var(--frost-border-strong)] text-xs text-frost-ice-light"
                        >
                          先にインスタンスを作成
                        </button>
                      )}

                      {srv.isActiveSession ? (
                        <button
                          onClick={onStopRunning}
                          className="h-10 px-4 rounded-xl bg-red-500/20 hover:bg-red-500/35 border border-red-400/30 text-xs font-semibold text-red-100 inline-flex items-center gap-1.5"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>停止 ({formatPlaytimeSeconds(activeSessionSeconds)})</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => onJoinServer(srv)}
                          disabled={!srv.instanceId && instances.length === 0}
                          className="h-10 px-4 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>参加して起動</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom metadata row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--frost-border)] text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[#9AA4B4]">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-frost-ice" />
                        <span>
                          プレイ時間:{' '}
                          <strong className="text-white">
                            {formatPlaytimeSeconds(srv.effectiveSeconds)}
                          </strong>
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-[#8E99AD]" />
                        <span>参加回数: {srv.sessionCount}回</span>
                      </span>
                      <span>最終参加: {formatRelativeTime(srv.lastPlayedTimestamp)}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => void pingServer(srv)}
                        className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
                        title="状態を更新"
                        aria-label="状態を更新"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        onClick={() => openEditModal(srv)}
                        className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
                        title="編集"
                        aria-label="編集"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteServer(srv.id)}
                        className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-red-300 hover:bg-red-500/15"
                        title="削除"
                        aria-label="削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Server Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingServer ? 'サーバーを編集' : 'サーバーを追加'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs text-[#9AA4B4]">サーバー名</span>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="例: Hypixel / フレンド鯖"
                autoFocus
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-sm text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs text-[#9AA4B4]">サーバーIP / アドレス</span>
              <input
                type="text"
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="例: mc.hypixel.net / play.example.com:25565"
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs text-[#9AA4B4]">使用するインスタンス</span>
              <select
                value={formInstanceId}
                onChange={(e) => setFormInstanceId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
              >
                <option value="">あとで選ぶ</option>
                {instances.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.loader} {inst.mcVersion})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-xs text-[#9AA4B4]">メモ（任意）</span>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="例: サバイバル季節2"
                className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
              />
            </label>

            {formError && (
              <div className="rounded-lg bg-red-500/10 border border-red-400/25 p-2.5 text-[11px] text-red-200">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-9 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#C5CEDD]"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg frost-primary-btn text-xs font-semibold"
              >
                {editingServer ? '保存する' : '追加する'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
