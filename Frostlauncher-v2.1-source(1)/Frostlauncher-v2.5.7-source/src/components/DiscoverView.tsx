import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Layers,
  Loader2,
  PackagePlus,
  Search,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Instance,
  ModrinthSearchHit,
  ModrinthVersion,
  ProjectType,
  ShareCard,
} from '../types/launcher';
import {
  formatDownloads,
  listModrinthVersions,
  searchModrinth,
} from '../services/modrinth';
import { apiUrl } from '../services/apiBase';
import { getFrostDesktop } from '../services/desktopBridge';
import { fetchAllMinecraftVersions } from '../services/mojang';
import { MC_VERSIONS } from '../data/initialInstances';

interface DiscoverViewProps {
  instances: Instance[];
  targetInstanceId: string;
  onChangeTargetInstance: (id: string) => void;
  onInstallProject: (
    hit: ModrinthSearchHit,
    instance: Instance | null,
    explicitVersion?: ModrinthVersion
  ) => void;
  onNewInstance: () => void;
  onImportLocalModpack?: () => void;
  onShareCard?: (card: ShareCard) => void;
  resolvingProjectId: string | null;
}

type SearchSource = 'modrinth' | 'curseforge';

const PROJECT_TABS: Array<{ key: ProjectType; label: string; cfPath: string }> = [
  { key: 'mod', label: 'MOD', cfPath: 'mc-mods' },
  { key: 'modpack', label: 'Modpack', cfPath: 'modpacks' },
  { key: 'resourcepack', label: 'リソースパック', cfPath: 'texture-packs' },
  { key: 'shader', label: 'シェーダー', cfPath: 'shaders' },
  { key: 'datapack', label: 'データパック', cfPath: 'data-packs' },
  { key: 'world', label: 'ワールド', cfPath: 'worlds' },
];

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  instances,
  targetInstanceId,
  onChangeTargetInstance,
  onInstallProject,
  onNewInstance,
  onImportLocalModpack,
  onShareCard,
  resolvingProjectId,
}) => {
  const [source, setSource] = useState<SearchSource>('modrinth');
  const [projectType, setProjectType] = useState<ProjectType>('mod');
  const [query, setQuery] = useState('');
  const [loaderFilter, setLoaderFilter] = useState('all');
  const [versionFilter, setVersionFilter] = useState('all');
  const [hits, setHits] = useState<ModrinthSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cfConfigured, setCfConfigured] = useState<boolean>(true);
  const [cfMessage, setCfMessage] = useState<string | null>(null);
  const [availableVersions, setAvailableVersions] = useState<string[]>(MC_VERSIONS);
  const [versionPickerHit, setVersionPickerHit] = useState<ModrinthSearchHit | null>(null);
  const [pickerVersions, setPickerVersions] = useState<ModrinthVersion[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [pickerMcFilter, setPickerMcFilter] = useState('all');
  const [pickerLoaderFilter, setPickerLoaderFilter] = useState('all');
  const localJarInputRef = useRef<HTMLInputElement>(null);

  const openVersionPicker = async (hit: ModrinthSearchHit) => {
    setVersionPickerHit(hit);
    setPickerVersions([]);
    setPickerError(null);
    setPickerLoading(true);
    setPickerMcFilter(
      hit.project_type === 'modpack' || projectType === 'modpack'
        ? 'all'
        : targetInstance?.mcVersion || 'all'
    );
    setPickerLoaderFilter(
      hit.project_type === 'modpack' || projectType === 'modpack'
        ? 'all'
        : targetInstance && targetInstance.loader !== 'vanilla' && hit.project_type === 'mod'
        ? targetInstance.loader
        : 'all'
    );
    try {
      const list = await listModrinthVersions(hit.project_id || hit.slug);
      setPickerVersions(list);
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'バージョン一覧を取得できませんでした');
    } finally {
      setPickerLoading(false);
    }
  };

  const pickerMcOptions = useMemo(() => {
    const s = new Set<string>();
    for (const v of pickerVersions) {
      for (const gv of v.game_versions || []) s.add(gv);
    }
    return Array.from(s);
  }, [pickerVersions]);

  const pickerLoaderOptions = useMemo(() => {
    const s = new Set<string>();
    for (const v of pickerVersions) {
      for (const ld of v.loaders || []) s.add(ld);
    }
    return Array.from(s);
  }, [pickerVersions]);

  const filteredPickerVersions = useMemo(() => {
    return pickerVersions.filter((v) => {
      if (pickerMcFilter !== 'all' && !(v.game_versions || []).includes(pickerMcFilter)) {
        return false;
      }
      if (
        pickerLoaderFilter !== 'all' &&
        !(v.loaders || []).some((l) => l.toLowerCase() === pickerLoaderFilter.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [pickerVersions, pickerMcFilter, pickerLoaderFilter]);

  useEffect(() => {
    let active = true;
    fetchAllMinecraftVersions()
      .then((manifest) => {
        if (!active || !Array.isArray(manifest.versions)) return;
        const liveReleases = manifest.versions
          .filter((v) => v.type === 'release')
          .map((v) => v.id);
        if (liveReleases.length > 0) {
          setAvailableVersions(Array.from(new Set([...liveReleases, ...MC_VERSIONS])));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const targetInstance =
    instances.find((i) => i.id === targetInstanceId) || instances[0] || null;

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCfMessage(null);
    try {
      if (source === 'curseforge') {
        const qs = new URLSearchParams({
          q: query.trim(),
          projectType,
          gameVersion: versionFilter === 'all' ? '' : versionFilter,
          loader: loaderFilter === 'all' ? '' : loaderFilter,
        });
        const desk = getFrostDesktop();
        const tryDirectDesktopCf = async (): Promise<boolean> => {
          if (!desk?.searchCurseForgeDirect) return false;
          const direct = await desk.searchCurseForgeDirect({
            q: query.trim(),
            projectType,
          });
          if (direct.ok && Array.isArray(direct.hits) && direct.hits.length > 0) {
            setCfConfigured(true);
            setCfMessage(null);
            setHits(direct.hits as unknown as ModrinthSearchHit[]);
            return true;
          }
          return false;
        };
        try {
          const res = await fetch(apiUrl(`/api/curseforge/search?${qs.toString()}`), {
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) throw new Error('cf unavailable');
          const data = (await res.json()) as {
            configured?: boolean;
            hits?: ModrinthSearchHit[];
            message?: string;
            error?: string;
          };
          if (data.configured === false || (Array.isArray(data.hits) && data.hits.length === 0)) {
            const usedDirect = await tryDirectDesktopCf();
            if (usedDirect) return;
          }
          setCfConfigured(data.configured !== false);
          if (data.configured === false) {
            setCfMessage(
              data.message ||
                '一致するプロジェクトが見つかりませんでした。公式CurseForge検索または Modrinth をご利用ください。'
            );
            setHits([]);
          } else if (data.error) {
            const usedDirect = await tryDirectDesktopCf();
            if (!usedDirect) {
              setError(data.error);
              setHits([]);
            }
          } else {
            setHits(data.hits || []);
          }
        } catch {
          const usedDirect = await tryDirectDesktopCf();
          if (!usedDirect) {
            setCfConfigured(false);
            setCfMessage(
              '一致するプロジェクトが見つかりませんでした。公式CurseForge検索または Modrinth をご利用ください。'
            );
            setHits([]);
          }
        }
        return;
      }

      // Worlds are separate from datapacks; Modrinth hosts datapacks, not full save folders.
      if (projectType === 'world') {
        setHits([]);
        return;
      }

      const res = await searchModrinth({
        query: query.trim(),
        projectType,
        loader: loaderFilter,
        mcVersion: versionFilter,
        index: 'downloads',
        limit: 24,
      });
      setHits((res.hits || []).map((h) => ({ ...h, source: 'modrinth' })));
    } catch (err) {
      setError(err instanceof Error ? err.message : '検索に失敗しました');
      setHits([]);
    } finally {
      setLoading(false);
    }
  }, [source, projectType, query, loaderFilter, versionFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch();
    }, 260);
    return () => window.clearTimeout(timer);
  }, [runSearch]);

  const currentCfPath = PROJECT_TABS.find((t) => t.key === projectType)?.cfPath || 'mc-mods';
  const cfExternalUrl = `https://www.curseforge.com/minecraft/search?page=1&pageSize=20&sortBy=relevancy&class=${currentCfPath}${query.trim() ? `&search=${encodeURIComponent(query.trim())}` : ''}`;

  return (
    <div className="flex-1 min-w-0 overflow-y-auto bg-frost-bg">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">検索</h1>
            <p className="text-xs text-[#9AA4B4] mt-0.5">
              Modrinth / CurseForge からMOD・Modpack・リソースパック・シェーダー・ワールドを検索して導入できます。
            </p>
          </div>

          <div className="flex items-center gap-2">
            {projectType === 'modpack' ? (
              <span className="h-9 px-3 rounded-xl bg-[var(--frost-blue-soft)] border border-frost-ice/35 text-[11px] font-semibold text-frost-ice-light inline-flex items-center gap-1.5">
                <PackagePlus className="w-3.5 h-3.5" />
                <span>Modpackは自動で新規インスタンス作成</span>
              </span>
            ) : targetInstance ? (
              <div className="flex items-center gap-2 bg-frost-surface border border-[var(--frost-border)] rounded-xl px-3 h-9">
                <span className="text-[11px] text-[#9AA4B4]">導入先:</span>
                <select
                  value={targetInstance.id}
                  onChange={(e) => onChangeTargetInstance(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none"
                >
                  {instances.map((inst) => (
                    <option key={inst.id} value={inst.id} className="bg-[#151922] text-white">
                      {inst.name} ({inst.mcVersion})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <button
                onClick={onNewInstance}
                className="h-9 px-3.5 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>導入先インスタンスを作成</span>
              </button>
            )}
          </div>
        </div>

        {/* Source & Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PROJECT_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setProjectType(tab.key)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  projectType === tab.key
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice text-frost-ice-light'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-frost-surface border border-[var(--frost-border)]">
            <button
              onClick={() => setSource('modrinth')}
              className={`h-7 px-3 rounded-lg text-xs font-semibold transition-colors ${
                source === 'modrinth'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'text-[#9AA4B4] hover:text-white'
              }`}
            >
              Modrinth
            </button>
            <button
              onClick={() => setSource('curseforge')}
              className={`h-7 px-3 rounded-lg text-xs font-semibold transition-colors ${
                source === 'curseforge'
                  ? 'bg-orange-500/20 text-orange-300 border border-orange-400/40'
                  : 'text-[#9AA4B4] hover:text-white'
              }`}
            >
              CurseForge
            </button>
          </div>
        </div>

        {/* Search Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-[#8E99AD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
              placeholder={
                projectType === 'world'
                  ? 'ワールド名で検索（CurseForge / PlanetMinecraft 等で開く）...'
                  : projectType === 'datapack'
                  ? 'データパック名で検索（例: terralith, dungeons）...'
                  : `${PROJECT_TABS.find((t) => t.key === projectType)?.label} を検索（例: sodium, iris, faithful）...`
              }
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-frost-surface border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-sm text-white"
            />
          </div>

          <select
            value={loaderFilter}
            onChange={(e) => setLoaderFilter(e.target.value)}
            className="h-10 px-3 rounded-xl bg-frost-surface border border-[var(--frost-border)] text-xs text-white"
          >
            <option value="all">ローダー: すべて</option>
            <option value="fabric">Fabric</option>
            <option value="neoforge">NeoForge</option>
            <option value="forge">Forge</option>
            <option value="quilt">Quilt</option>
          </select>

          <select
            value={versionFilter}
            onChange={(e) => setVersionFilter(e.target.value)}
            className="h-10 px-3 rounded-xl bg-frost-surface border border-[var(--frost-border)] text-xs text-white"
          >
            <option value="all">バージョン: すべて</option>
            {availableVersions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <button
            onClick={() => void runSearch()}
            disabled={loading}
            className="h-10 px-5 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>検索</span>
          </button>
        </div>

        {source === 'modrinth' && projectType === 'world' && (
          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-sm font-bold text-white">
                配布ワールドはデータパックと別タブで管理します
              </div>
              <p className="text-xs text-[#9AA4B4] leading-relaxed">
                Modrinth はデータパック専用（ワールドフォルダ非対応）のため、配布ワールドは CurseForge / PlanetMinecraft からダウンロードして、インスタンス詳細の「ワールド」タブのフォルダに展開してください。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`https://www.curseforge.com/minecraft/search?class=worlds${query.trim() ? `&search=${encodeURIComponent(query.trim())}` : ''}`}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  const desk = getFrostDesktop();
                  const u = `https://www.curseforge.com/minecraft/search?class=worlds${query.trim() ? `&search=${encodeURIComponent(query.trim())}` : ''}`;
                  if (desk?.openExternalUrl) {
                    e.preventDefault();
                    void desk.openExternalUrl(u);
                  }
                }}
                className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>CurseForge ワールドを開く</span>
              </a>
              <button
                onClick={() => setProjectType('datapack')}
                className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-white"
              >
                データパックを検索する
              </button>
            </div>
          </div>
        )}

        {source === 'curseforge' && !cfConfigured && (
          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-sm font-bold text-white">
                CurseForge 検索について
              </div>
              <p className="text-xs text-[#9AA4B4] leading-relaxed">
                {cfMessage || 'キーワードで見つからない場合は、外部ブラウザで公式 CurseForge 検索を開くか、ダウンロードした .jar / .zip を直接取込できます。'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onImportLocalModpack && (
                <button
                  onClick={onImportLocalModpack}
                  className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-frost-ice" />
                  <span>Modpack取込 (.mrpack/.zip)</span>
                </button>
              )}
              <button
                onClick={() => setSource('modrinth')}
                className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Modrinthで検索</span>
              </button>
              <a
                href={cfExternalUrl}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  const desk = getFrostDesktop();
                  if (desk?.openExternalUrl) {
                    e.preventDefault();
                    void desk.openExternalUrl(cfExternalUrl);
                  }
                }}
                className="h-9 px-4 rounded-xl bg-white/8 hover:bg-white/15 border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>CurseForge公式を開く</span>
              </a>
            </div>
            <input ref={localJarInputRef} type="file" accept=".jar,.zip" className="hidden" />
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/30 text-xs text-red-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#9AA4B4]">
            <Loader2 className="w-5 h-5 animate-spin text-frost-ice" />
            <span>検索中...</span>
          </div>
        ) : hits.length === 0 ? (
          (source === 'curseforge' && !cfConfigured) || (source === 'modrinth' && projectType === 'world') ? null : (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-12 text-center text-xs text-[#9AA4B4]">
              一致する項目が見つかりませんでした。条件を変えて再検索してください。
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {hits.map((hit) => {
              const isInstalled = Boolean(
                targetInstance &&
                  [
                    ...targetInstance.mods,
                    ...(targetInstance.resourcePacks || []),
                    ...(targetInstance.shaderPacks || []),
                  ].some(
                    (m) =>
                      m.id === hit.project_id ||
                      m.slug.toLowerCase() === hit.slug.toLowerCase()
                  )
              );
              const isResolving = resolvingProjectId === hit.project_id;
              return (
                <div
                  key={hit.project_id}
                  className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] hover:border-frost-ice/40 p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {hit.icon_url ? (
                      <img
                        src={hit.icon_url}
                        alt={hit.title}
                        className="w-12 h-12 rounded-xl object-cover bg-frost-bg shrink-0 border border-[var(--frost-border)]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-frost-bg border border-[var(--frost-border)] flex items-center justify-center text-xs font-bold text-[#9AA4B4] shrink-0">
                        {hit.title.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">
                          {hit.title}
                        </h3>
                      </div>
                      <div className="text-[11px] text-[#9AA4B4] flex items-center gap-2 truncate">
                        <span>{hit.author}</span>
                        <span>·</span>
                        <span className="tabular-nums">DL {formatDownloads(hit.downloads)}</span>
                        <span className="uppercase text-[10px] font-semibold text-frost-ice">
                          {hit.source === 'curseforge' ? 'CF' : 'MR'}
                        </span>
                      </div>
                      <p className="text-xs text-[#9AA4B4] line-clamp-2 leading-relaxed">
                        {hit.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--frost-border)]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {hit.source === 'curseforge' ? (
                        <>
                          <button
                            onClick={() => {
                              const dlUrl = (hit as ModrinthSearchHit & { downloadUrl?: string }).downloadUrl;
                              if (dlUrl && /\.jar(\?|$)/i.test(dlUrl)) {
                                const desk = getFrostDesktop();
                                if (desk && targetInstance) {
                                  void desk.installModJar({
                                    instanceId: targetInstance.id,
                                    slug: hit.slug,
                                    projectId: hit.project_id,
                                    mcVersion: targetInstance.mcVersion,
                                    loader: targetInstance.loader,
                                    autoDeps: false,
                                    directUrl: dlUrl,
                                    filename: (hit as ModrinthSearchHit & { latestFileName?: string }).latestFileName || `${hit.slug}.jar`,
                                  });
                                } else {
                                  const a = document.createElement('a');
                                  a.href = dlUrl;
                                  a.download = `${hit.slug}.jar`;
                                  a.target = '_blank';
                                  a.rel = 'noreferrer';
                                  document.body.appendChild(a);
                                  a.click();
                                  a.remove();
                                }
                              } else if (dlUrl || hit.websiteUrl) {
                                const targetUrl = dlUrl || hit.websiteUrl!;
                                const desk = getFrostDesktop();
                                if (desk?.openExternalUrl) {
                                  void desk.openExternalUrl(targetUrl);
                                } else {
                                  window.open(targetUrl, '_blank', 'noopener,noreferrer');
                                }
                              }
                            }}
                            className="h-8 px-3 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>直接DL</span>
                          </button>
                          {hit.websiteUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                const desk = getFrostDesktop();
                                if (desk?.openExternalUrl && hit.websiteUrl) {
                                  void desk.openExternalUrl(hit.websiteUrl);
                                } else if (hit.websiteUrl) {
                                  window.open(hit.websiteUrl, '_blank', 'noopener,noreferrer');
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg bg-orange-500/18 hover:bg-orange-500/28 border border-orange-400/35 text-xs font-semibold text-orange-100 inline-flex items-center gap-1"
                              title="CurseForgeページをブラウザで開く"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>開く</span>
                            </button>
                          )}
                        </>
                      ) : hit.project_type === 'modpack' || projectType === 'modpack' ? (
                        <>
                          <button
                            onClick={() => onInstallProject(hit, null)}
                            disabled={isResolving}
                            className="h-8 px-3 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            {isResolving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PackagePlus className="w-3.5 h-3.5" />
                            )}
                            <span>{isResolving ? '解析中...' : '最新導入'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void openVersionPicker(hit)}
                            disabled={isResolving}
                            className="h-8 px-2.5 rounded-lg bg-frost-surface-hover hover:bg-frost-surface-elevated border border-[var(--frost-border)] text-xs font-semibold text-[#C5CEDD] hover:text-white inline-flex items-center gap-1"
                            title="バージョンを選択して導入"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>版選択</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => targetInstance && onInstallProject(hit, targetInstance)}
                            disabled={!targetInstance || isResolving || isInstalled}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                              isInstalled
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                : 'frost-primary-btn disabled:opacity-50'
                            }`}
                          >
                            {isResolving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>{isInstalled ? '導入済み' : '導入'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void openVersionPicker(hit)}
                            disabled={!targetInstance || isResolving}
                            className="h-8 px-2.5 rounded-lg bg-frost-surface-hover hover:bg-frost-surface-elevated border border-[var(--frost-border)] text-xs font-semibold text-[#C5CEDD] hover:text-white inline-flex items-center gap-1 disabled:opacity-50"
                            title="バージョンを選択して導入"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>版選択</span>
                          </button>
                        </>
                      )}
                    </div>

                    {onShareCard && (
                      <button
                        onClick={() =>
                          onShareCard({
                            kind: projectType === 'world' ? 'world' : 'mod',
                            title: hit.title,
                            subtitle: hit.description.slice(0, 80),
                            slug: hit.slug,
                            iconUrl: hit.icon_url,
                            payload: { hit },
                          })
                        }
                        className="h-8 px-2.5 rounded-lg bg-frost-surface-hover hover:bg-frost-surface-elevated border border-[var(--frost-border)] text-xs text-[#9AA4B4] hover:text-white inline-flex items-center gap-1"
                        title="フレンドに共有"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>共有</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Version Picker Modal for Mods & Modpacks */}
      {versionPickerHit && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setVersionPickerHit(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--frost-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {versionPickerHit.icon_url ? (
                  <img
                    src={versionPickerHit.icon_url}
                    alt={versionPickerHit.title}
                    className="w-10 h-10 rounded-xl object-cover border border-[var(--frost-border)] shrink-0"
                  />
                ) : null}
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white truncate">
                    {versionPickerHit.title} — バージョン選択
                  </h2>
                  <p className="text-[11px] text-[#9AA4B4]">
                    {versionPickerHit.project_type === 'modpack' || projectType === 'modpack'
                      ? '選択したバージョンの Modpack で新規インスタンスを作成します'
                      : `導入先: ${targetInstance?.name || '未選択'}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setVersionPickerHit(null)}
                className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-[var(--frost-border)] flex flex-wrap items-center gap-2">
              <select
                value={pickerMcFilter}
                onChange={(e) => setPickerMcFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="all">MCバージョン: すべて</option>
                {pickerMcOptions.map((mv) => (
                  <option key={mv} value={mv}>
                    {mv}
                  </option>
                ))}
              </select>
              <select
                value={pickerLoaderFilter}
                onChange={(e) => setPickerLoaderFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="all">ローダー: すべて</option>
                {pickerLoaderOptions.map((ld) => (
                  <option key={ld} value={ld}>
                    {ld}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-[#8E99AD] ml-auto tabular-nums">
                {filteredPickerVersions.length} 件
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {pickerLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#9AA4B4]">
                  <Loader2 className="w-4 h-4 animate-spin text-frost-ice" />
                  <span>バージョン一覧を取得中...</span>
                </div>
              ) : pickerError ? (
                <div className="p-4 rounded-xl bg-red-500/12 border border-red-400/30 text-xs text-red-200">
                  {pickerError}
                </div>
              ) : filteredPickerVersions.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#9AA4B4]">
                  条件に合うバージョンが見つかりません。フィルタを「すべて」に戻してお試しください。
                </div>
              ) : (
                filteredPickerVersions.slice(0, 60).map((ver) => {
                  const primary = ver.files?.find((f) => f.primary) || ver.files?.[0];
                  const sizeLabel = primary
                    ? primary.size >= 1024 * 1024
                      ? `${(primary.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(primary.size / 1024))} KB`
                    : '';
                  return (
                    <div
                      key={ver.id}
                      className="rounded-xl bg-frost-bg border border-[var(--frost-border)] hover:border-frost-ice/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white font-mono">
                            {ver.version_number}
                          </span>
                          <span className="text-[11px] text-[#9AA4B4] truncate">
                            {ver.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8E99AD] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>MC: {(ver.game_versions || []).slice(0, 4).join(', ')}</span>
                          {(ver.loaders || []).length > 0 && (
                            <span className="uppercase">{ver.loaders.join(', ')}</span>
                          )}
                          {sizeLabel && <span className="tabular-nums">{sizeLabel}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const targetHit = versionPickerHit;
                          const isPack =
                            targetHit.project_type === 'modpack' || projectType === 'modpack';
                          setVersionPickerHit(null);
                          if (isPack) {
                            onInstallProject(targetHit, null, ver);
                          } else if (targetInstance) {
                            onInstallProject(targetHit, targetInstance, ver);
                          }
                        }}
                        className="h-8 px-3 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>この版を導入</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
