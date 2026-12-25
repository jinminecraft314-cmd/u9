import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { LanguageCode, SkinEntry } from '../types/launcher';
import { lookupMojangProfile } from '../services/mojang';
import { getFrostDesktop } from '../services/desktopBridge';
import { t } from '../data/i18n';
import { Skin3DViewer } from './Skin3DViewer';

interface SkinsViewProps {
  skins: SkinEntry[];
  language?: LanguageCode;
  onAddSkin: (skin: SkinEntry) => void;
  onSelectSkin: (id: string) => void;
  onUpdateSkin: (id: string, patch: Partial<SkinEntry>) => void;
  onDeleteSkin: (id: string) => void;
  onNotify?: (msg: string) => void;
}

function detectSlimFromImage(img: HTMLImageElement): 'classic' | 'slim' {
  if (img.width !== 64 || img.height !== 64) return 'classic';
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return 'classic';
    ctx.drawImage(img, 0, 0);
    const alpha = ctx.getImageData(55, 20, 1, 1).data[3];
    return alpha === 0 ? 'slim' : 'classic';
  } catch {
    return 'classic';
  }
}

export const SkinHeadThumb: React.FC<{ skin?: SkinEntry | null; fallbackColor?: string; fallbackLabel?: string }> = ({
  skin,
  fallbackColor = '#1e293b',
  fallbackLabel = '?',
}) => {
  const [headUrl, setHeadUrl] = useState<string | null>(null);
  const src = skin?.customDataUrl || skin?.skinUrl || '';

  useEffect(() => {
    if (!src) {
      setHeadUrl(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const c = document.createElement('canvas');
        c.width = 8;
        c.height = 8;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8);
        ctx.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8);
        setHeadUrl(c.toDataURL('image/png'));
      } catch {
        setHeadUrl(null);
      }
    };
    img.onerror = () => {
      if (!cancelled) setHeadUrl(null);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (headUrl) {
    return (
      <img
        src={headUrl}
        alt={skin?.name || fallbackLabel}
        className="w-full h-full object-cover [image-rendering:pixelated]"
      />
    );
  }
  return (
    <div
      className="w-full h-full flex items-center justify-center text-xs font-bold text-white"
      style={{ background: skin?.primaryColor || fallbackColor }}
    >
      {(skin?.name || fallbackLabel).slice(0, 2).toUpperCase()}
    </div>
  );
};

/** Crops the front 10x16 cape face from a standard 64x32 (or HD scaled) cape PNG. */
const CapePreviewCard: React.FC<{
  url: string;
  name: string;
  selected: boolean;
  onClick: () => void;
}> = ({ url, name, selected, onClick }) => {
  const [thumb, setThumb] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const k = Math.max(1, img.width / 64);
        const c = document.createElement('canvas');
        c.width = 10 * k;
        c.height = 16 * k;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 1 * k, 1 * k, 10 * k, 16 * k, 0, 0, 10 * k, 16 * k);
        setThumb(c.toDataURL('image/png'));
      } catch {
        setThumb(url);
      }
    };
    img.onerror = () => {
      if (!cancelled) setThumb(url);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative rounded-xl p-2 bg-[#141a24] border-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
        selected
          ? 'border-emerald-400 shadow-[0_0_0_2px_rgba(52,211,153,0.2)]'
          : 'border-white/10 hover:border-white/30'
      }`}
      title={name}
    >
      <div className="w-10 h-16 flex items-center justify-center overflow-hidden rounded-sm bg-[#0b1019]">
        {thumb ? (
          <img
            src={thumb}
            alt={name}
            className="w-full h-full object-contain [image-rendering:pixelated]"
          />
        ) : (
          <Shield className="w-5 h-5 text-[#64748b]" />
        )}
      </div>
      <span className="text-[10px] font-semibold text-[#C5CEDD] truncate max-w-full">
        {name}
      </span>
      {selected && (
        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-[#05110b] flex items-center justify-center">
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </span>
      )}
    </button>
  );
};

export const SkinsView: React.FC<SkinsViewProps> = ({
  skins,
  language = 'ja',
  onAddSkin,
  onSelectSkin,
  onUpdateSkin,
  onDeleteSkin,
  onNotify,
}) => {
  const [mcidInput, setMcidInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [refreshingCape, setRefreshingCape] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceFileRef = useRef<HTMLInputElement>(null);
  const fetchedIdsRef = useRef<Set<string>>(new Set());

  const selected = skins.find((s) => s.active) || skins[0] || null;
  const selectedSkinSrc = selected?.customDataUrl || selected?.skinUrl || '';
  const selectedCapeSrc = selected?.capeDataUrl || selected?.capeUrl || '';
  const capeEnabled = selected ? selected.capeEnabled !== false : false;
  const visibleCapeSrc = capeEnabled ? selectedCapeSrc : '';

  const mergeCapes = (
    primary: Array<{ id?: string; name: string; url: string; source?: 'mojang' | 'optifine' | 'custom' }>,
    extra: Array<{ id?: string; name: string; url: string; source?: 'mojang' | 'optifine' | 'custom' }>
  ) => {
    const out: Array<{ id?: string; name: string; url: string; source?: 'mojang' | 'optifine' | 'custom' }> = [];
    const seen = new Set<string>();
    for (const c of [...primary, ...extra]) {
      const key = c.id || `${c.source || 'mc'}:${c.name.toLowerCase()}`;
      if (!c.url || seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    return out;
  };

  const refreshProfileForSkin = async (skin: SkinEntry, manual = false) => {
    if (!skin.mcid) return;
    if (manual) setRefreshingCape(true);
    try {
      const desk = getFrostDesktop();
      const [profileRes, ownedRes] = await Promise.allSettled([
        lookupMojangProfile(skin.mcid),
        desk?.getOwnedCapes ? desk.getOwnedCapes({ mcid: skin.mcid }) : Promise.resolve(null),
      ]);

      const profile = profileRes.status === 'fulfilled' ? profileRes.value : null;
      const owned = ownedRes.status === 'fulfilled' ? ownedRes.value : null;
      const patch: Partial<SkinEntry> = {};

      if (profile) {
        if (profile.skinDataUrl) patch.customDataUrl = profile.skinDataUrl;
        else if (profile.skinProxyUrl) patch.skinUrl = profile.skinProxyUrl;
        if (profile.skinModel) patch.style = profile.skinModel;
      }

      const ownedCapes = (owned?.capes || []).map((c) => ({
        id: c.id,
        name: c.name,
        url: c.dataUrl || c.url,
        source: c.source,
      }));
      const publicCapes = (profile?.availableCapes || []).map((c) => ({
        name: c.name,
        url: c.dataUrl || c.url,
        source: c.source,
      }));
      const mergedCapes = mergeCapes(ownedCapes, publicCapes);
      if (mergedCapes.length > 0) {
        patch.availableCapes = mergedCapes;
      }

      if (owned?.activeCapeId) {
        const act = ownedCapes.find((c) => c.id === owned.activeCapeId);
        if (act) {
          patch.capeDataUrl = act.url.startsWith('data:') ? act.url : undefined;
          patch.capeUrl = act.url;
          patch.capeName = act.name;
          if (skin.capeEnabled === undefined) patch.capeEnabled = true;
        }
      } else if (profile?.capeDataUrl || profile?.capeProxyUrl || profile?.capeUrl) {
        patch.capeDataUrl = profile.capeDataUrl;
        patch.capeUrl = profile.capeProxyUrl || profile.capeUrl;
        patch.capeName = profile.capeName || 'Official Cape';
        if (skin.capeEnabled === undefined) patch.capeEnabled = true;
      }

      if (Object.keys(patch).length > 0) {
        onUpdateSkin(skin.id, patch);
      }
      if (manual) {
        const count = mergedCapes.length;
        onNotify?.(
          count > 0
            ? owned?.authed
              ? `所有ケープ ${count} 種類を取得しました`
              : `ケープ ${count} 種類を取得しました（全種類表示にはMicrosoftログインが必要です）`
            : 'MCID情報を更新しました（所有ケープなし）'
        );
      }
    } catch {
      if (manual) setError('MCID / ケープ情報の再取得に失敗しました');
    } finally {
      if (manual) setRefreshingCape(false);
    }
  };

  useEffect(() => {
    if (!selected?.mcid) return;
    if (fetchedIdsRef.current.has(selected.id)) return;
    const hasSkin = Boolean(selected.customDataUrl);
    const hasMultiCapes = Boolean(
      selected.availableCapes && selected.availableCapes.some((c) => Boolean(c.id))
    );
    if (hasSkin && hasMultiCapes) {
      fetchedIdsRef.current.add(selected.id);
      return;
    }
    fetchedIdsRef.current.add(selected.id);
    void refreshProfileForSkin(selected, false);
  }, [selected?.id, selected?.mcid]);

  const handleUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const style = detectSlimFromImage(img);
        onAddSkin({
          id: `skin-${Date.now()}`,
          name: file.name.replace(/\.png$/i, '').slice(0, 28),
          style,
          primaryColor: '#1e293b',
          secondaryColor: '#2f8cff',
          eyeColor: '#ffffff',
          cape: 'none',
          capeEnabled: true,
          customDataUrl: dataUrl,
          active: true,
        });
        setShowAddModal(false);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleReplaceTexture = (file: File) => {
    if (!selected) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const style = detectSlimFromImage(img);
        onUpdateSkin(selected.id, {
          customDataUrl: dataUrl,
          style,
        });
        onNotify?.('スキンテクスチャを差し替えました');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSearchMcid = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mcidInput.trim();
    if (!q) return;
    setSearching(true);
    setError(null);
    try {
      const desk = getFrostDesktop();
      const [profile, owned] = await Promise.all([
        lookupMojangProfile(q),
        desk?.getOwnedCapes ? desk.getOwnedCapes({ mcid: q }).catch(() => null) : Promise.resolve(null),
      ]);
      const capes = mergeCapes(
        (owned?.capes || []).map((c) => ({
          id: c.id,
          name: c.name,
          url: c.dataUrl || c.url,
          source: c.source,
        })),
        (profile.availableCapes || []).map((c) => ({
          name: c.name,
          url: c.dataUrl || c.url,
          source: c.source,
        }))
      );
      const newId = `skin-${Date.now()}`;
      fetchedIdsRef.current.add(newId);
      onAddSkin({
        id: newId,
        name: profile.name,
        mcid: profile.name,
        style: profile.skinModel || 'classic',
        primaryColor: '#1e293b',
        secondaryColor: '#2f8cff',
        eyeColor: '#ffffff',
        cape: 'none',
        capeEnabled: true,
        customDataUrl: profile.skinDataUrl,
        skinUrl: profile.skinDataUrl || profile.skinProxyUrl || profile.skinUrl,
        capeDataUrl: profile.capeDataUrl,
        capeUrl: profile.capeProxyUrl || profile.capeUrl,
        capeName: profile.capeName,
        availableCapes: capes,
        active: true,
      });
      setMcidInput('');
      setShowAddModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MCID取得に失敗しました');
    } finally {
      setSearching(false);
    }
  };

  const capeList = selected?.availableCapes || [];

  return (
    <div className="flex-1 min-w-0 flex overflow-hidden bg-[#070B12]">
      <input
        ref={fileRef}
        type="file"
        accept="image/png"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUpload(f);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceFileRef}
        type="file"
        accept="image/png"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleReplaceTexture(f);
          e.target.value = '';
        }}
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 overflow-y-auto relative">
        <div
          className="min-h-full w-full flex flex-col p-6 sm:p-8 gap-6"
          style={{
            background:
              'radial-gradient(circle at 32% 40%, rgba(20, 88, 120, 0.30) 0%, rgba(10, 26, 40, 0.72) 45%, rgba(7, 11, 18, 0.98) 100%)',
          }}
        >
          {/* Header + Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                {t(language, 'skinsTitle')}
              </h1>
              <p className="text-xs text-[#93A4BA] mt-0.5">
                {t(language, 'skinsSubtitle')}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="h-9 px-3.5 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>スキン追加</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/30 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="text-red-200/80 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selected ? (
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(300px,1fr)_380px] gap-8 items-start max-w-6xl mx-auto w-full">
              {/* Left: Clean non-overlapping 3D showcase */}
              <div className="flex flex-col items-center justify-center py-2">
                <div className="text-2xl font-bold text-white tracking-wide mb-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  {selected.name}
                </div>
                <div className="w-full max-w-[380px]">
                  <Skin3DViewer
                    key={`${selected.id}-${selected.style}`}
                    skinSrc={selectedSkinSrc}
                    capeSrc={visibleCapeSrc}
                    slim={selected.style === 'slim'}
                    height={390}
                    interactive
                    initialYaw={-18}
                    initialAutoRotate={false}
                  />
                </div>
                <div className="text-[11px] text-[#7D91AA] mt-2">
                  {selected.mcid ? `MCID: ${selected.mcid}` : 'PNG'} ·{' '}
                  {selected.style === 'slim' ? 'スリム (3px)' : 'ワイド (4px)'}
                </div>
              </div>

              {/* Right: Modrinth-style Editor Panel */}
              <div className="rounded-2xl bg-[#10151f]/95 border border-white/10 p-5 space-y-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-base font-bold text-white">スキンの編集</h2>
                </div>

                {/* Texture Replace */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#DCE6F7]">テクスチャ</div>
                  <button
                    type="button"
                    onClick={() => replaceFileRef.current?.click()}
                    className="w-full h-10 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-frost-ice" />
                    <span>テクスチャを置き換え (.png)</span>
                  </button>
                </div>

                {/* Arm Style Radio */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#DCE6F7]">アームスタイル</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['classic', 'slim'] as const).map((st) => {
                      const active = selected.style === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onUpdateSkin(selected.id, { style: st })}
                          className={`h-10 rounded-xl px-3 border text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                            active
                              ? 'bg-[#172131] border-emerald-400 text-white'
                              : 'bg-[#0b1019] border-white/10 text-[#9AAEC4] hover:text-white'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              active ? 'border-emerald-400' : 'border-[#475569]'
                            }`}
                          >
                            {active && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                          </span>
                          <span>{st === 'classic' ? 'ワイド (4px)' : 'スリム (3px)'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visual Owned Capes Grid */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#DCE6F7] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-frost-ice" />
                      <span>マント（ケープ）</span>
                    </span>
                    {selected.mcid && (
                      <button
                        type="button"
                        onClick={() => void refreshProfileForSkin(selected, true)}
                        disabled={refreshingCape}
                        className="h-6 px-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-[10px] font-semibold text-[#A9BCD2] inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {refreshingCape ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>再取得</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSkin(selected.id, { capeEnabled: false });
                        const desk = getFrostDesktop();
                        if (desk?.setActiveCape && selected.mcid) {
                          void desk.setActiveCape({ capeId: null }).then((r) => {
                            if (r.ok) onNotify?.('公式プロフィールのケープを非表示にしました');
                          });
                        }
                      }}
                      className={`rounded-xl p-2 bg-[#141a24] border-2 flex flex-col items-center justify-center gap-1.5 min-h-[104px] transition-all ${
                        !capeEnabled || !selectedCapeSrc
                          ? 'border-emerald-400 shadow-[0_0_0_2px_rgba(52,211,153,0.2)]'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="w-10 h-16 rounded-sm border border-dashed border-white/20 flex items-center justify-center text-[10px] text-[#64748b]">
                        OFF
                      </div>
                      <span className="text-[10px] font-semibold text-[#C5CEDD]">無し</span>
                    </button>

                    {capeList.map((cap) => {
                      const isSel =
                        capeEnabled &&
                        (selected.capeName === cap.name || selectedCapeSrc === cap.url);
                      return (
                        <CapePreviewCard
                          key={cap.id || `${cap.source || 'mc'}-${cap.name}`}
                          url={cap.url}
                          name={cap.name}
                          selected={isSel}
                          onClick={() => {
                            onUpdateSkin(selected.id, {
                              capeUrl: cap.url,
                              capeDataUrl: cap.url.startsWith('data:') ? cap.url : undefined,
                              capeName: cap.name,
                              capeEnabled: true,
                            });
                            const desk = getFrostDesktop();
                            if (desk?.setActiveCape && cap.id && cap.source === 'mojang') {
                              void desk.setActiveCape({ capeId: cap.id }).then((r) => {
                                if (r.ok) {
                                  onNotify?.(`公式ケープ「${cap.name}」に変更しました`);
                                } else if (r.error) {
                                  onNotify?.(r.error);
                                }
                              });
                            }
                          }}
                        />
                      );
                    })}

                    {capeList.length === 0 && selectedCapeSrc && (
                      <CapePreviewCard
                        url={selectedCapeSrc}
                        name={selected.capeName || 'MC Cape'}
                        selected={capeEnabled}
                        onClick={() => onUpdateSkin(selected.id, { capeEnabled: true })}
                      />
                    )}
                  </div>
                  <p className="text-[10px] text-[#6B7E96]">
                    {capeList.length > 0
                      ? `表示中: ${capeList.length} 種類（Microsoftログイン中のアカウントは全所有ケープを公式連携）`
                      : selected.mcid
                        ? t(language, 'noCapeFound')
                        : t(language, 'capeMcidOnly')}
                  </p>
                </div>

                {/* Footer actions */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onDeleteSkin(selected.id)}
                    className="h-9 px-3.5 rounded-xl bg-red-500/12 hover:bg-red-500/22 border border-red-400/25 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>削除</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNotify?.('スキン設定を反映しました（右上アイコンにも反映済み）')}
                    className="h-9 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05110b] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>適用</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-12">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="w-36 h-48 rounded-2xl bg-[#060C16]/80 border border-dashed border-white/20 hover:border-frost-ice/60 flex flex-col items-center justify-center gap-2 transition-colors"
              >
                <span className="text-5xl font-black text-white/60">?</span>
                <span className="text-xs font-semibold text-[#A9BCD2]">スキンを追加</span>
              </button>
              <p className="text-xs text-[#8899AE]">{t(language, 'emptySkins')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Right vertical compact avatar rail */}
      <aside className="w-[74px] shrink-0 bg-[#0A0E16]/95 border-l border-white/10 flex flex-col items-center py-3 gap-2.5 overflow-y-auto">
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="w-12 h-12 rounded-xl bg-[#131D2D] hover:bg-[#1B2A42] border border-white/10 flex items-center justify-center text-sky-300 transition-colors shrink-0"
          title="スキン / MCID を追加"
        >
          <Plus className="w-5 h-5" />
        </button>

        <div className="w-8 h-px bg-white/10" />

        {skins.map((skin) => {
          const isActive = selected?.id === skin.id;
          return (
            <button
              key={skin.id}
              type="button"
              onClick={() => onSelectSkin(skin.id)}
              className={`relative w-12 h-12 rounded-xl overflow-hidden border-2 transition-transform active:scale-95 shrink-0 ${
                isActive
                  ? 'border-emerald-400 shadow-[0_0_0_2px_rgba(52,211,153,0.22)] scale-105'
                  : 'border-white/10 opacity-70 hover:opacity-100 hover:border-white/30'
              }`}
              title={skin.name}
            >
              <SkinHeadThumb skin={skin} />
            </button>
          );
        })}
      </aside>

      {/* Quick Add Skin / MCID Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">スキン / MCID を追加</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSearchMcid(e)} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C5CEDD]">
                  MCID からスキンと所有ケープを取得
                </span>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={mcidInput}
                    onChange={(e) => setMcidInput(e.target.value)}
                    placeholder="Minecraft ID を入力..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-frost-input border border-[var(--frost-border)] text-sm text-white focus:border-frost-ice focus:outline-none"
                    autoFocus
                  />
                </div>
              </label>
              <button
                type="submit"
                disabled={searching || !mcidInput.trim()}
                className="w-full h-10 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {searching && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>取得して追加</span>
              </button>
            </form>

            <div className="flex items-center gap-2 text-[11px] text-[#7D91AA]">
              <span className="flex-1 h-px bg-[var(--frost-border)]" />
              <span>または</span>
              <span className="flex-1 h-px bg-[var(--frost-border)]" />
            </div>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full h-10 rounded-xl bg-white/8 hover:bg-white/15 border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4 text-frost-ice" />
              <span>PNG スキンファイルをアップロード</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
