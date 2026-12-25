import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Camera,
  Check,
  Compass,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  ImagePlus,
  Loader2,
  OctagonX,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Share2,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  InstalledMod,
  Instance,
  InstanceScreenshot,
  ModLoader,
  ModrinthVersion,
  ShareCard,
} from '../types/launcher';
import { JVM_PRESETS } from '../data/fpsBoostPacks';
import {
  fetchAllMinecraftVersions,
  type MinecraftVersionItem,
} from '../services/mojang';
import { fetchLoaderVersions, type LoaderVersionItem } from '../services/loaders';
import { enrichModsFromModrinth, fetchProjectVersions } from '../services/modrinth';
import { getFrostDesktop, type DownloadProgressEvent } from '../services/desktopBridge';
import { resizeIconToDataUrl, triggerUrlDownload } from '../services/exportKit';
import {
  runAiCrashDiagnose,
  runLocalCrashCheck,
  type CrashDiagnosis,
  type CrashFixAction,
} from '../services/crashDoctor';
import { InstanceIcon, ModIcon } from './InstanceIcon';
import { FlashbackReplaysPanel } from './FlashbackReplaysPanel';

interface InstanceDetailViewProps {
  instance: Instance;
  isRunning: boolean;
  downloadProgress?: DownloadProgressEvent | null;
  onSyncDiskMods: (instanceId: string) => void;
  onLaunch: (instanceId: string, worldName?: string, serverAddress?: string) => void;
  onStop: () => void;
  onForceKill: () => void;
  onOpenFolder: (instanceId: string, subFolder?: string) => void;
  onDetectJava: (instanceId: string) => void;
  onUpdateInstance: (updated: Instance) => void;
  onToggleMod: (instanceId: string, modId: string) => void;
  onToggleAllMods: (instanceId: string, enabled: boolean) => void;
  onRemoveMod: (instanceId: string, modId: string) => void;
  onClearLogs: (instanceId: string) => void;
  onAddMods: (instanceId: string) => void;
  onExportMrpack: (instanceId: string) => void;
  onDeleteInstance: (instanceId: string) => void;
  onShareCard?: (card: ShareCard) => void;
  onDuplicateInstance?: (instanceId: string) => void;
  onNotify: (msg: string) => void;
}

type DetailTab =
  | 'overview'
  | 'mods'
  | 'resourcepacks'
  | 'shaders'
  | 'worlds'
  | 'flashback'
  | 'screenshots'
  | 'console'
  | 'settings';

export const InstanceDetailView: React.FC<InstanceDetailViewProps> = ({
  instance,
  isRunning,
  downloadProgress,
  onSyncDiskMods,
  onLaunch,
  onStop,
  onForceKill,
  onOpenFolder,
  onDetectJava,
  onUpdateInstance,
  onToggleMod,
  onToggleAllMods,
  onRemoveMod,
  onClearLogs,
  onAddMods,
  onExportMrpack,
  onDeleteInstance,
  onShareCard,
  onDuplicateInstance,
  onNotify,
}) => {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [modSearch, setModSearch] = useState('');
  const [modFilter, setModFilter] = useState<'all' | 'deps' | 'manual'>('all');
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | 'FROST' | 'INFO' | 'WARN' | 'ERROR'>('ALL');
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [allVersions, setAllVersions] = useState<MinecraftVersionItem[]>([]);
  const [loaderVersions, setLoaderVersions] = useState<LoaderVersionItem[]>([]);
  const [compatChecking, setCompatChecking] = useState(false);
  const [compatTargetVersion, setCompatTargetVersion] = useState(instance.mcVersion);
  const [compatResults, setCompatResults] = useState<
    Array<{
      id: string;
      name: string;
      status: 'ok' | 'unsupported' | 'unknown';
      latestVersion?: string;
    }> | null
  >(null);
  const [loadingLoaderVersions, setLoadingLoaderVersions] = useState(false);
  const [modVersionsMap, setModVersionsMap] = useState<Record<string, ModrinthVersion[]>>({});
  const [checkingModUpdates, setCheckingModUpdates] = useState(false);
  const [enrichingMods, setEnrichingMods] = useState(false);
  const [diskModCount, setDiskModCount] = useState<number | null>(null);
  const [loadingSingleModId, setLoadingSingleModId] = useState<string | null>(null);
  const [previewShot, setPreviewShot] = useState<InstanceScreenshot | null>(null);
  const [aiDiagnosis, setAiDiagnosis] = useState<CrashDiagnosis | null>(null);
  const [diagnosingAi, setDiagnosingAi] = useState(false);
  const iconFileRef = useRef<HTMLInputElement>(null);
  const shotFileRef = useRef<HTMLInputElement>(null);
  const autoEnrichedIdRef = useRef<string | null>(null);
  const instanceRef = useRef(instance);
  instanceRef.current = instance;
  const desktop = getFrostDesktop();

  const localDiagnosis = useMemo(() => runLocalCrashCheck(instance), [instance]);
  const activeDiagnosis = aiDiagnosis || localDiagnosis;

  const handleApplyCrashFix = (fix: CrashFixAction) => {
    if (fix.actionType === 'bump_ram' && fix.ramMb) {
      onUpdateInstance({
        ...instance,
        settings: {
          ...instance.settings,
          maxRamMb: fix.ramMb,
          minRamMb: Math.min(instance.settings.minRamMb, Math.round(fix.ramMb / 2)),
        },
      });
      onNotify(`最大メモリを ${fix.ramMb} MB に変更しました`);
      return;
    }
    if (fix.actionType === 'disable_mod' && fix.targetValue) {
      const target = instance.mods.find(
        (m) => m.id === fix.targetValue || m.slug.toLowerCase() === fix.targetValue!.toLowerCase()
      );
      if (target) {
        onToggleMod(instance.id, target.id);
        onNotify(`${target.name} を無効化しました`);
      }
      return;
    }
    if (fix.actionType === 'apply_aikars') {
      onUpdateInstance({
        ...instance,
        settings: { ...instance.settings, jvmPreset: 'aikars', jvmArgs: JVM_PRESETS.aikars.args },
      });
      onNotify('Aikar JVM引数を適用しました');
      return;
    }
    if (fix.actionType === 'apply_zgc') {
      onUpdateInstance({
        ...instance,
        settings: { ...instance.settings, jvmPreset: 'zgc', jvmArgs: JVM_PRESETS.zgc.args },
      });
      onNotify('ZGC低遅延引数を適用しました');
      return;
    }
    if (fix.actionType === 'install_mod') {
      onAddMods(instance.id);
      return;
    }
    if (fix.actionType === 'set_java_hint') {
      onDetectJava(instance.id);
    }
  };

  const handleRunAiDiagnose = async () => {
    setDiagnosingAi(true);
    try {
      const result = await runAiCrashDiagnose(instance, 'ja');
      setAiDiagnosis(result);
      onNotify('Frostlauncher AIによる診断が完了しました');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI診断に失敗しました');
    } finally {
      setDiagnosingAi(false);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchAllMinecraftVersions().then((m) => {
      if (active) setAllVersions(m.versions);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingLoaderVersions(true);
    void fetchLoaderVersions(instance.loader, instance.mcVersion)
      .then((list) => {
        if (active) setLoaderVersions(list);
      })
      .finally(() => {
        if (active) setLoadingLoaderVersions(false);
      });
    return () => {
      active = false;
    };
  }, [instance.loader, instance.mcVersion]);

  // Real disk scan for mods/, resourcepacks/, shaderpacks/, saves/, screenshots/
  const scanDiskNow = async (silent = false) => {
    if (!desktop || typeof desktop.scanInstance !== 'function') return;
    try {
      const res = await desktop.scanInstance(instance.id);
      if (!res.ok) return;
      setDiskModCount(res.mods.length);

      const cur = instanceRef.current;
      // Keep only genuine mods in cur.mods (migrate any misplaced resourcepack/shader items!)
      const isNonModType = (t?: string) =>
        t === 'resourcepack' || t === 'shader' || t === 'world';
      const misplacedRp = cur.mods.filter((m) => m.projectType === 'resourcepack');
      const misplacedSh = cur.mods.filter((m) => m.projectType === 'shader');
      const baseMods = cur.mods.filter((m) => !isNonModType(m.projectType));

      // Map extracted ModMenu / JAR icons by normalized filename
      const diskModIconMap = new Map<string, string>();
      for (const f of res.mods) {
        if (f.iconDataUrl) {
          diskModIconMap.set(f.filename.replace(/\.disabled$/i, '').toLowerCase(), f.iconDataUrl);
        }
      }

      // Attach real JAR icon to existing mods that don't have an icon yet
      const baseModsWithIcons = baseMods.map((m) => {
        if (m.iconUrl) return m;
        const key = (m.filename || '').replace(/\.disabled$/i, '').toLowerCase();
        const jarIcon = key ? diskModIconMap.get(key) : undefined;
        return jarIcon ? { ...m, iconUrl: jarIcon } : m;
      });

      // Merge disk mods that aren't tracked in JSON yet
      const knownModFiles = new Set(
        baseModsWithIcons.map((m) => (m.filename || '').replace(/\.disabled$/i, '').toLowerCase())
      );
      const extraMods: InstalledMod[] = res.mods
        .filter((f) => !knownModFiles.has(f.filename.replace(/\.disabled$/i, '').toLowerCase()))
        .map((f) => {
          const clean = f.filename.replace(/\.disabled$/i, '');
          return {
            id: `disk-mod-${clean}`,
            slug: clean.replace(/\.jar$/i, '').toLowerCase(),
            name: clean.replace(/\.jar$/i, ''),
            version: 'local',
            author: 'フォルダ検出',
            description: `mods/${clean}`,
            iconUrl: f.iconDataUrl,
            enabled: f.enabled,
            projectType: 'mod' as const,
            fileSizeKb: Math.round(f.sizeBytes / 1024),
            filename: f.filename,
            relativePath: `mods/${f.filename}`,
            source: 'local' as const,
            installedAt: new Date().toISOString(),
          };
        });

      const prevRpByFile = new Map(
        [...(cur.resourcePacks || []), ...misplacedRp].map((m) => [
          (m.filename || m.name).replace(/\.disabled$/i, '').toLowerCase(),
          m,
        ])
      );
      const mergedRp: InstalledMod[] = res.resourcePacks.map((f) => {
        const clean = f.filename.replace(/\.disabled$/i, '');
        const prev = prevRpByFile.get(clean.toLowerCase());
        return {
          id: prev?.id || `rp-${clean}`,
          slug: prev?.slug || clean,
          name: prev?.name || clean.replace(/\.zip$/i, ''),
          version: prev?.version || 'local',
          author: prev?.author || (f.isDirectory ? 'フォルダパック' : 'resourcepacks'),
          description: prev?.description || `resourcepacks/${f.filename}`,
          iconUrl: f.iconDataUrl || prev?.iconUrl,
          enabled: f.enabled,
          projectType: 'resourcepack' as const,
          fileSizeKb: Math.round(f.sizeBytes / 1024),
          downloadUrl: prev?.downloadUrl,
          filename: f.filename,
          relativePath: `resourcepacks/${f.filename}`,
          source: prev?.source || ('local' as const),
          installedAt: prev?.installedAt || new Date().toISOString(),
        };
      });

      const prevShByFile = new Map(
        [...(cur.shaderPacks || []), ...misplacedSh].map((m) => [
          (m.filename || m.name).replace(/\.disabled$/i, '').toLowerCase(),
          m,
        ])
      );
      const mergedShaders: InstalledMod[] = res.shaderPacks.map((f) => {
        const clean = f.filename.replace(/\.disabled$/i, '');
        const prev = prevShByFile.get(clean.toLowerCase());
        return {
          id: prev?.id || `sh-${clean}`,
          slug: prev?.slug || clean,
          name: prev?.name || clean.replace(/\.zip$/i, ''),
          version: prev?.version || 'local',
          author: prev?.author || (f.isDirectory ? 'フォルダシェーダー' : 'shaderpacks'),
          description: prev?.description || `shaderpacks/${f.filename}`,
          iconUrl: f.iconDataUrl || prev?.iconUrl,
          enabled: f.enabled,
          projectType: 'shader' as const,
          fileSizeKb: Math.round(f.sizeBytes / 1024),
          downloadUrl: prev?.downloadUrl,
          filename: f.filename,
          relativePath: `shaderpacks/${f.filename}`,
          source: prev?.source || ('local' as const),
          installedAt: prev?.installedAt || new Date().toISOString(),
        };
      });

      const mergedWorlds = res.worlds.map((w) => {
        const gt = typeof w.gameType === 'number' ? w.gameType : 0;
        const modeMap: Record<number, 'サバイバル' | 'クリエイティブ' | 'アドベンチャー' | 'スペクテイター'> = {
          0: 'サバイバル',
          1: 'クリエイティブ',
          2: 'アドベンチャー',
          3: 'スペクテイター',
        };
        return {
          id: `world-${w.name}`,
          name: w.name,
          mode: w.hardcore ? ('ハードコア' as const) : modeMap[gt] || ('サバイバル' as const),
          lastPlayed: w.lastModified.slice(0, 10),
          sizeMb: Math.max(0.1, Number((w.sizeBytes / (1024 * 1024)).toFixed(1))),
          version: cur.mcVersion,
          enabled: true,
          allowCommands: Boolean(w.allowCommands),
          gameType: gt,
          hardcore: Boolean(w.hardcore),
          iconPreset: 'grass' as const,
          iconDataUrl: w.iconDataUrl,
        };
      });

      const mergedShots = res.screenshots.map((s) => ({
        id: `shot-${s.name}`,
        name: s.name,
        dataUrl: s.dataUrl,
        createdAt: s.createdAt.slice(0, 10),
        sizeKb: Math.round(s.sizeBytes / 1024),
      }));

      const nextMods =
        extraMods.length > 0 ? [...baseModsWithIcons, ...extraMods] : baseModsWithIcons;
      const listSignature = (list: InstalledMod[]) =>
        list.map((x) => `${x.filename || x.id}:${x.enabled ? 1 : 0}:${x.iconUrl ? 1 : 0}`).join('|');
      const worldSignature = (list: Array<{ name: string; iconDataUrl?: string }>) =>
        list.map((w) => `${w.name}:${w.iconDataUrl ? 1 : 0}`).join('|');

      const shouldUpdate =
        nextMods.length !== cur.mods.length ||
        misplacedRp.length > 0 ||
        misplacedSh.length > 0 ||
        listSignature(mergedRp) !== listSignature(cur.resourcePacks || []) ||
        listSignature(mergedShaders) !== listSignature(cur.shaderPacks || []) ||
        worldSignature(mergedWorlds) !== worldSignature(cur.worlds) ||
        mergedShots.length > (cur.screenshots || []).length;

      if (shouldUpdate) {
        onUpdateInstance({
          ...cur,
          mods: nextMods,
          resourcePacks: mergedRp,
          shaderPacks: mergedShaders,
          worlds: mergedWorlds.length > 0 ? mergedWorlds : cur.worlds,
          screenshots: mergedShots.length > 0 ? mergedShots : cur.screenshots,
        });
      }
      if (!silent) {
        onNotify(
          `再スキャン完了: MOD ${res.mods.length} / リソパ ${res.resourcePacks.length} / シェーダー ${res.shaderPacks.length} / ワールド ${res.worlds.length}`
        );
      }
    } catch {
      if (!silent) onNotify('フォルダスキャンに失敗しました');
    }
  };

  useEffect(() => {
    if (!desktop) {
      setDiskModCount(null);
      return;
    }
    void scanDiskNow(true);
  }, [desktop, instance.id, downloadProgress?.done]);

  // Auto-fetch missing Modrinth icons/titles/descriptions for existing imported instances
  useEffect(() => {
    if (autoEnrichedIdRef.current === instance.id) return;
    const needsEnrich = instance.mods.some(
      (m) =>
        !m.iconUrl ||
        /^https?:\/\/cdn\.modrinth\.com\//i.test(m.description || '') ||
        m.id.startsWith('mp-')
    );
    if (!needsEnrich) return;
    autoEnrichedIdRef.current = instance.id;
    let active = true;
    setEnrichingMods(true);
    void enrichModsFromModrinth(instance.mods)
      .then((res) => {
        if (!active || res.updatedCount === 0) return;
        onUpdateInstance({ ...instanceRef.current, mods: res.mods });
      })
      .finally(() => {
        if (active) setEnrichingMods(false);
      });
    return () => {
      active = false;
    };
  }, [instance.id, instance.mods, onUpdateInstance]);

  const handleEnrichModsNow = async () => {
    if (instance.mods.length === 0) return;
    setEnrichingMods(true);
    try {
      const res = await enrichModsFromModrinth(instance.mods);
      if (res.updatedCount > 0) {
        onUpdateInstance({ ...instance, mods: res.mods });
        onNotify(`Modrinthから ${res.updatedCount} 件のアイコン・情報を取得しました`);
      } else {
        onNotify('更新対象のMOD情報は見つかりませんでした');
      }
    } finally {
      setEnrichingMods(false);
    }
  };

  const latestStableLoader = useMemo(() => {
    return (
      loaderVersions.find((v) => v.stable)?.version ||
      loaderVersions[0]?.version ||
      ''
    );
  }, [loaderVersions]);

  const hasLoaderUpdate =
    Boolean(latestStableLoader) &&
    instance.loader !== 'vanilla' &&
    latestStableLoader !== instance.loaderVersion;

  const handleCheckAllModUpdates = async () => {
    if (instance.mods.length === 0) return;
    setCheckingModUpdates(true);
    let updateCount = 0;
    const nextMap: Record<string, ModrinthVersion[]> = { ...modVersionsMap };
    try {
      await Promise.all(
        instance.mods.map(async (mod) => {
          try {
            const list = await fetchProjectVersions(
              mod.slug || mod.id,
              instance.mcVersion,
              instance.loader
            );
            if (list.length > 0) {
              nextMap[mod.id] = list;
              if (list[0].version_number !== mod.version) {
                updateCount += 1;
              }
            }
          } catch {
            // Skip individual mod lookup failures
          }
        })
      );
      setModVersionsMap(nextMap);
      onNotify(
        updateCount > 0
          ? `${updateCount} 件のMODに新しいバージョンがあります`
          : 'すべてのMODは最新バージョンです'
      );
    } finally {
      setCheckingModUpdates(false);
    }
  };

  const handleLoadModVersions = async (modId: string, slugOrId: string) => {
    if (modVersionsMap[modId]?.length) return;
    setLoadingSingleModId(modId);
    try {
      const list = await fetchProjectVersions(
        slugOrId,
        instance.mcVersion,
        instance.loader
      );
      if (list.length > 0) {
        setModVersionsMap((prev) => ({ ...prev, [modId]: list }));
      } else {
        onNotify('対応するバージョンが見つかりませんでした');
      }
    } catch {
      onNotify('Modrinthからバージョン一覧を取得できませんでした');
    } finally {
      setLoadingSingleModId(null);
    }
  };

  const handleChangeModVersion = (modId: string, newVer: ModrinthVersion) => {
    const targetMod = instance.mods.find((m) => m.id === modId);
    const primaryFile = newVer.files.find((f) => f.primary) || newVer.files[0];
    onUpdateInstance({
      ...instance,
      mods: instance.mods.map((m) =>
        m.id === modId
          ? {
              ...m,
              version: newVer.version_number,
              fileSizeKb: primaryFile
                ? Math.max(1, Math.round(primaryFile.size / 1024))
                : m.fileSizeKb,
              downloadUrl: primaryFile?.url || m.downloadUrl,
              filename: primaryFile?.filename || m.filename,
              relativePath: primaryFile?.filename
                ? `mods/${primaryFile.filename}`
                : m.relativePath,
            }
          : m
      ),
    });
    if (desktop && primaryFile?.url && primaryFile?.filename && targetMod) {
      void desktop.installModJar({
        instanceId: instance.id,
        slug: targetMod.slug,
        projectId: targetMod.id,
        mcVersion: instance.mcVersion,
        loader: instance.loader,
        autoDeps: false,
        directUrl: primaryFile.url,
        filename: primaryFile.filename,
        replaceFilename: targetMod.filename,
      });
    }
    onNotify(`MODバージョンを ${newVer.version_number} に変更しました`);
  };

  const modsWithUpdates = useMemo(() => {
    return instance.mods.filter((m) => {
      const list = modVersionsMap[m.id];
      return list && list.length > 0 && list[0].version_number !== m.version;
    });
  }, [instance.mods, modVersionsMap]);

  const handleUpdateAllMods = () => {
    if (modsWithUpdates.length === 0) return;
    const toDownload: Array<{ slug: string; id: string; url: string; filename: string; oldFilename?: string }> = [];
    onUpdateInstance({
      ...instance,
      mods: instance.mods.map((m) => {
        const latest = modVersionsMap[m.id]?.[0];
        if (!latest || latest.version_number === m.version) return m;
        const primaryFile = latest.files.find((f) => f.primary) || latest.files[0];
        if (primaryFile?.url && primaryFile?.filename) {
          toDownload.push({
            slug: m.slug,
            id: m.id,
            url: primaryFile.url,
            filename: primaryFile.filename,
            oldFilename: m.filename,
          });
        }
        return {
          ...m,
          version: latest.version_number,
          fileSizeKb: primaryFile
            ? Math.max(1, Math.round(primaryFile.size / 1024))
            : m.fileSizeKb,
          downloadUrl: primaryFile?.url || m.downloadUrl,
          filename: primaryFile?.filename || m.filename,
          relativePath: primaryFile?.filename
            ? `mods/${primaryFile.filename}`
            : m.relativePath,
        };
      }),
    });
    if (desktop && toDownload.length > 0) {
      toDownload.forEach((item) => {
        void desktop.installModJar({
          instanceId: instance.id,
          slug: item.slug,
          projectId: item.id,
          mcVersion: instance.mcVersion,
          loader: instance.loader,
          autoDeps: false,
          directUrl: item.url,
          filename: item.filename,
          replaceFilename: item.oldFilename,
        });
      });
    }
    onNotify(`${modsWithUpdates.length} 件のMODを最新バージョンに更新しました`);
  };

  const pureMods = useMemo(
    () =>
      instance.mods.filter(
        (m) =>
          m.projectType !== 'resourcepack' &&
          m.projectType !== 'shader' &&
          m.projectType !== 'world'
      ),
    [instance.mods]
  );

  const filteredMods = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return pureMods.filter((m) => {
      if (q && !`${m.name} ${m.author} ${m.description} ${m.slug}`.toLowerCase().includes(q)) {
        return false;
      }
      if (modFilter === 'deps') return Boolean(m.isDependency);
      if (modFilter === 'manual') return !m.isDependency;
      return true;
    });
  }, [pureMods, modSearch, modFilter]);

  const filteredLogs = useMemo(() => {
    if (logLevelFilter === 'ALL') return instance.logs;
    return instance.logs.filter((l) => l.level === logLevelFilter);
  }, [instance.logs, logLevelFilter]);

  const screenshots = instance.screenshots || [];
  const hours = Math.floor(instance.playtimeMinutes / 60);
  const mins = instance.playtimeMinutes % 60;
  const playtimeStr = hours > 0 ? `${hours}時間${mins}分` : `${mins}分`;
  const depModCount = pureMods.filter((m) => m.isDependency).length;

  const handleCopyLogs = async () => {
    const text = instance.logs
      .map((l) => `[${l.timestamp}] [${l.level}/${l.source}] ${l.message}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || 'ログはありません');
      setCopiedLogs(true);
      onNotify('ログをクリップボードにコピーしました');
      setTimeout(() => setCopiedLogs(false), 1800);
    } catch {
      onNotify('コピーに失敗しました');
    }
  };

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeIconToDataUrl(file);
      onUpdateInstance({ ...instance, customIconDataUrl: dataUrl });
      onNotify('カスタムアイコンを設定しました');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'アイコン設定に失敗しました');
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const added: InstanceScreenshot[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
      if (!dataUrl) continue;
      added.push({
        id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        dataUrl,
        createdAt: new Date().toLocaleString('ja-JP'),
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      });
    }

    if (added.length > 0) {
      // Save real PNG files into <instance>/screenshots/ when running in Electron desktop app
      if (desktop && typeof desktop.saveScreenshot === 'function') {
        for (const shot of added) {
          const safeName = shot.name.replace(/[^\w.-]+/g, '_');
          const res = await desktop.saveScreenshot({
            instanceId: instance.id,
            filename: safeName.toLowerCase().endsWith('.png') ? safeName : `${safeName}.png`,
            dataUrl: shot.dataUrl,
          });
          if (res.ok && res.filePath) {
            shot.diskPath = res.filePath;
          }
        }
      }
      onUpdateInstance({
        ...instance,
        screenshots: [...added, ...screenshots],
      });
      onNotify(
        desktop
          ? `スクリーンショット ${added.length} 枚を screenshots フォルダにも保存しました`
          : `スクリーンショットを ${added.length} 枚追加しました（実フォルダ保存は.exe版で実行）`
      );
    }
  };

  const handleDeleteScreenshot = (shotId: string) => {
    onUpdateInstance({
      ...instance,
      screenshots: screenshots.filter((s) => s.id !== shotId),
    });
    if (previewShot?.id === shotId) setPreviewShot(null);
    onNotify('スクリーンショットを削除しました');
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 py-5 lg:px-8 space-y-5 bg-frost-bg">
      <input
        ref={iconFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleIconUpload}
        className="hidden"
      />
      <input
        ref={shotFileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleScreenshotUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--frost-border)]">
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={() => iconFileRef.current?.click()}
            className="relative group shrink-0 rounded-2xl overflow-hidden ring-1 ring-white/10 hover:ring-frost-ice/60 transition-all"
            title="クリックしてカスタムアイコンをアップロード"
          >
            <InstanceIcon
              preset={instance.iconPreset}
              customSrc={instance.customIconDataUrl}
              size="lg"
            />
            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <ImagePlus className="w-5 h-5 text-white" />
            </span>
          </button>
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-bold text-white truncate">{instance.name}</h1>
            <div className="flex items-center flex-wrap gap-x-2 text-xs text-[#9AA4B4]">
              <span className="capitalize text-white font-medium">
                {instance.loader}
                {instance.loader !== 'vanilla' && instance.loaderVersion
                  ? ` ${instance.loaderVersion}`
                  : ''}
              </span>
              {hasLoaderUpdate && (
                <button
                  onClick={() => {
                    onUpdateInstance({ ...instance, loaderVersion: latestStableLoader });
                    onNotify(
                      `${instance.loader} を ${latestStableLoader} に更新しました`
                    );
                  }}
                  className="text-[11px] font-medium text-amber-300 hover:underline inline-flex items-center gap-1"
                >
                  <ArrowUpCircle className="w-3 h-3" />
                  <span>{latestStableLoader} へ更新可</span>
                </button>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{instance.mcVersion}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">MOD {pureMods.length}件</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">スクショ {screenshots.length}枚</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">プレイ {playtimeStr}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            onClick={() => onOpenFolder(instance.id)}
            className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#9AA4B4]" />
            <span>フォルダ</span>
          </button>

          <button
            onClick={() => onAddMods(instance.id)}
            className="h-9 px-3.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-frost-ice" />
            <span>MODを追加</span>
          </button>

          {onDuplicateInstance && (
            <button
              onClick={() => onDuplicateInstance(instance.id)}
              className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 whitespace-nowrap"
              title="インスタンスを複製"
            >
              <Copy className="w-3.5 h-3.5 text-[#9AA4B4]" />
              <span>複製</span>
            </button>
          )}

          {onShareCard && (
            <button
              onClick={() =>
                onShareCard({
                  kind: 'instance',
                  title: instance.name,
                  subtitle: `${instance.loader} ${instance.mcVersion} · MOD ${instance.mods.length}件`,
                  mcVersion: instance.mcVersion,
                  loader: instance.loader,
                  payload: {
                    name: instance.name,
                    mcVersion: instance.mcVersion,
                    loader: instance.loader,
                    loaderVersion: instance.loaderVersion,
                    mods: instance.mods.slice(0, 40),
                  },
                })
              }
              className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 whitespace-nowrap"
              title="フレンドに共有"
            >
              <Share2 className="w-3.5 h-3.5 text-frost-ice" />
              <span>共有</span>
            </button>
          )}

          <button
            onClick={() => onExportMrpack(instance.id)}
            className="h-9 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-medium text-[#E5EBF5] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#9AA4B4]" />
            <span>.mrpack</span>
          </button>

          {isRunning ? (
            <>
              <button
                onClick={onStop}
                className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>停止</span>
              </button>
              <button
                onClick={onForceKill}
                className="h-9 px-3.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/35 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <OctagonX className="w-3.5 h-3.5" />
                <span>強制終了</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => onLaunch(instance.id)}
              className="h-9 px-5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>プレイ</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-frost-rail border border-[var(--frost-border)] overflow-x-auto w-fit max-w-full">
        {(
          [
            ['overview', '概要'],
            ['mods', `MOD (${pureMods.length})`],
            ['resourcepacks', `リソパ (${(instance.resourcePacks || []).length + instance.mods.filter((m) => m.projectType === 'resourcepack').length})`],
            ['shaders', `シェーダー (${(instance.shaderPacks || []).length + instance.mods.filter((m) => m.projectType === 'shader').length})`],
            ['worlds', `ワールド (${instance.worlds.length})`],
            ['flashback', 'Flashback'],
            ['screenshots', `スクショ (${screenshots.length})`],
            ['console', `コンソール (${instance.logs.length})`],
            ['settings', '詳細設定'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === key ? 'bg-[#222836] text-white' : 'text-[#9AA4B4] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Prominent Crash & Mod Compatibility Auto-Diagnosis Banner */}
      {activeDiagnosis && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            activeDiagnosis.severity === 'critical'
              ? 'bg-red-500/12 border-red-400/40'
              : 'bg-amber-500/12 border-amber-400/40'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldAlert
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  activeDiagnosis.severity === 'critical' ? 'text-red-400' : 'text-amber-400'
                }`}
              />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-white">
                  {activeDiagnosis.severity === 'critical'
                    ? 'クラッシュ / MOD競合を検出しました'
                    : '互換性・最適化のヒントがあります'}
                  {activeDiagnosis.source === 'ai' && (
                    <span className="ml-2 text-[11px] font-semibold text-frost-ice">
                      Frostlauncher AI 診断
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#E5EBF5] leading-relaxed">
                  {activeDiagnosis.summary}
                </p>
              </div>
            </div>
            <button
              onClick={() => void handleRunAiDiagnose()}
              disabled={diagnosingAi}
              className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-semibold text-frost-ice-light inline-flex items-center gap-1.5 shrink-0"
            >
              {diagnosingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>AIで詳しく診断</span>
            </button>
          </div>
          {activeDiagnosis.fixes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeDiagnosis.fixes.map((fix, idx) => (
                <button
                  key={`${fix.label}-${idx}`}
                  onClick={() => handleApplyCrashFix(fix)}
                  className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-elevated border border-[var(--frost-border-strong)] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  title={fix.reason}
                >
                  <Wrench className="w-3.5 h-3.5 text-frost-ice" />
                  <span>{fix.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-5 pb-6">
          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">便利機能・クイック操作</h2>
              <button
                onClick={() => void handleRunAiDiagnose()}
                disabled={diagnosingAi}
                className="h-8 px-3 rounded-lg bg-[var(--frost-blue-soft)] border border-frost-ice/35 text-xs font-semibold text-frost-ice-light inline-flex items-center gap-1.5"
              >
                {diagnosingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>AIエラー診断</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <button
                onClick={() => onOpenFolder(instance.id)}
                className="flex flex-col items-start gap-1.5 p-3 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-left transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-frost-ice" />
                <span className="text-xs font-semibold text-white">インスタンスを開く</span>
                <span className="text-[11px] text-[#8E99AD]">セーブ・設定フォルダ</span>
              </button>
              <button
                onClick={() => {
                  if (!desktop?.createShortcut) {
                    onNotify('デスクトップ版（.exe）でのみショートカット作成に対応しています');
                    return;
                  }
                  void desktop
                    .createShortcut({ instanceId: instance.id, instanceName: instance.name })
                    .then((res) => {
                      if (res.ok) {
                        onNotify(`デスクトップに「${instance.name}」の直接起動ショートカットを作成しました`);
                      } else {
                        onNotify(res.error || 'ショートカット作成に失敗しました');
                      }
                    });
                }}
                className="flex flex-col items-start gap-1.5 p-3 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-left transition-colors"
              >
                <ExternalLink className="w-4 h-4 text-emerald-300" />
                <span className="text-xs font-semibold text-white">ショートカット作成</span>
                <span className="text-[11px] text-[#8E99AD]">デスクトップから直接起動</span>
              </button>
              <button
                onClick={() => shotFileRef.current?.click()}
                className="flex flex-col items-start gap-1.5 p-3 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-left transition-colors"
              >
                <Camera className="w-4 h-4 text-frost-ice" />
                <span className="text-xs font-semibold text-white">スクショを追加</span>
                <span className="text-[11px] text-[#8E99AD]">DMでも添付可能</span>
              </button>
              <button
                onClick={() => onDetectJava(instance.id)}
                className="flex flex-col items-start gap-1.5 p-3 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-left transition-colors"
              >
                <Cpu className="w-4 h-4 text-frost-ice" />
                <span className="text-xs font-semibold text-white">Java自動検出</span>
                <span className="text-[11px] text-[#8E99AD]">推奨JDKを選択</span>
              </button>
              <button
                onClick={onForceKill}
                className="flex flex-col items-start gap-1.5 p-3 rounded-xl bg-frost-input hover:bg-red-500/15 border border-[var(--frost-border)] hover:border-red-500/35 text-left transition-colors"
              >
                <OctagonX className="w-4 h-4 text-red-400" />
                <span className="text-xs font-semibold text-red-200">強制終了</span>
                <span className="text-[11px] text-[#8E99AD]">フリーズ時即時停止</span>
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-white">
                    前提MOD自動インストール
                  </h3>
                  <p className="text-xs text-[#9AA4B4]">
                    ModrinthからMODを導入する際、必要な前提ライブラリを自動で同時導入します。
                  </p>
                </div>
                <button
                  onClick={() =>
                    onUpdateInstance({
                      ...instance,
                      autoInstallDeps: !instance.autoInstallDeps,
                    })
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    instance.autoInstallDeps ? 'bg-frost-blue' : 'bg-neutral-600'
                  }`}
                  role="switch"
                  aria-checked={instance.autoInstallDeps}
                >
                  <span
                    className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                      instance.autoInstallDeps ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="h-px bg-[var(--frost-border)]" />
              <div className="grid grid-cols-2 gap-3 text-center">
                <div>
                  <div className="text-lg font-bold text-white tabular-nums">
                    {pureMods.length}
                  </div>
                  <div className="text-[11px] text-[#9AA4B4]">導入MOD合計</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-[#E5EBF5] tabular-nums">
                    {depModCount}
                  </div>
                  <div className="text-[11px] text-[#9AA4B4]">前提ライブラリ</div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-frost-ice" />
                <h3 className="text-sm font-semibold text-white">
                  サーバー直接接続 (Quick Play)
                </h3>
              </div>
              <p className="text-xs text-[#9AA4B4]">
                サーバーアドレスを保存すると、オンライン掲示板（公開ON時）や直接起動で利用できます。
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={instance.settings.quickServerAddress || ''}
                  onChange={(e) =>
                    onUpdateInstance({
                      ...instance,
                      settings: {
                        ...instance.settings,
                        quickServerAddress: e.target.value,
                      },
                    })
                  }
                  placeholder="例: play.example.jp:25565"
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
                />
                <button
                  disabled={!instance.settings.quickServerAddress?.trim()}
                  onClick={() =>
                    onLaunch(
                      instance.id,
                      undefined,
                      instance.settings.quickServerAddress?.trim()
                    )
                  }
                  className="h-9 px-3.5 rounded-lg frost-primary-btn text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  直接参加
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'mods' && (
        <div className="space-y-4 pb-6">
          {downloadProgress && downloadProgress.instanceId === instance.id && (
            <div className="rounded-xl bg-frost-surface border border-frost-ice/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-semibold truncate">
                  MODファイルを取得中: {downloadProgress.current}
                </span>
                <span className="font-mono text-frost-ice-light tabular-nums shrink-0 ml-2">
                  {downloadProgress.done} / {downloadProgress.total}
                  {downloadProgress.failed > 0 ? ` (失敗 ${downloadProgress.failed})` : ''}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-frost-input overflow-hidden">
                <div
                  className="h-full rounded-full bg-frost-blue transition-[width] duration-150"
                  style={{
                    width: `${
                      downloadProgress.total > 0
                        ? Math.round((downloadProgress.done / downloadProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8E99AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={modSearch}
                onChange={(e) => setModSearch(e.target.value)}
                placeholder="導入済みMODを検索..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-frost-surface border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-xs text-white placeholder:text-[#6B7485]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {diskModCount !== null && (
                <span
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-mono inline-flex items-center tabular-nums ${
                    diskModCount === 0 && instance.mods.length > 0
                      ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                      : 'bg-frost-surface border-[var(--frost-border)] text-[#C5CEDD]'
                  }`}
                >
                  実ファイル {diskModCount}件
                </span>
              )}
              {instance.mods.length > 0 && (
                <button
                  onClick={() => void handleEnrichModsNow()}
                  disabled={enrichingMods}
                  className="h-8 px-2.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#E5EBF5] inline-flex items-center gap-1.5 disabled:opacity-60"
                  title="Modrinthからアイコンと正式タイトルを取得"
                >
                  {enrichingMods ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-frost-ice" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-frost-ice" />
                  )}
                  <span>アイコン取得</span>
                </button>
              )}
              {instance.mods.length > 0 && desktop && (
                <button
                  onClick={() => onSyncDiskMods(instance.id)}
                  className="h-8 px-2.5 rounded-lg bg-frost-blue/15 hover:bg-frost-blue/25 border border-frost-ice/35 text-xs font-medium text-frost-ice-light inline-flex items-center gap-1.5"
                  title="不足している .jar ファイルを mods フォルダへダウンロード"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>実ファイル同期</span>
                </button>
              )}
              {instance.mods.length > 0 && (
                <button
                  onClick={() => void handleCheckAllModUpdates()}
                  disabled={checkingModUpdates}
                  className="h-8 px-2.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-frost-ice-light inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${checkingModUpdates ? 'animate-spin' : ''}`}
                  />
                  <span>更新を確認</span>
                </button>
              )}
              {modsWithUpdates.length > 0 && (
                <button
                  onClick={handleUpdateAllMods}
                  className="h-8 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  <span>すべて更新 ({modsWithUpdates.length})</span>
                </button>
              )}
              <button
                onClick={() => onToggleAllMods(instance.id, true)}
                className="h-8 px-2.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#E5EBF5]"
              >
                全てON
              </button>
              <button
                onClick={() => onToggleAllMods(instance.id, false)}
                className="h-8 px-2.5 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#9AA4B4]"
              >
                全てOFF
              </button>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-frost-rail border border-[var(--frost-border)] overflow-x-auto">
                {(
                  [
                    ['all', 'すべて'],
                    ['manual', '手動追加'],
                    ['deps', '前提MOD'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setModFilter(k)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      modFilter === k
                        ? 'bg-[#222836] text-white'
                        : 'text-[#9AA4B4] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => onAddMods(instance.id)}
                className="h-9 px-3.5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Modrinthから追加</span>
              </button>
            </div>
          </div>

          {filteredMods.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-10 text-center space-y-3">
              <p className="text-sm text-[#C5CEDD]">
                まだMODが入っていません。Modrinth探索から自由に追加できます。
              </p>
              <button
                onClick={() => onAddMods(instance.id)}
                className="px-4 py-2 rounded-lg frost-primary-btn text-xs font-semibold"
              >
                MODを探す
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] overflow-hidden divide-y divide-[var(--frost-border)]">
              {filteredMods.map((mod) => {
                const availableVersions = modVersionsMap[mod.id] || [];
                const latestVer = availableVersions[0];
                const hasUpdate =
                  Boolean(latestVer) && latestVer.version_number !== mod.version;

                return (
                <div
                  key={mod.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors ${
                    !mod.enabled ? 'opacity-55' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <ModIcon src={mod.iconUrl} alt={mod.name} className="w-9 h-9 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="text-sm font-semibold text-white truncate">
                          {mod.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#9AA4B4] shrink-0">
                          {mod.version}
                        </span>
                        {hasUpdate && (
                          <button
                            onClick={() => handleChangeModVersion(mod.id, latestVer)}
                            className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200 inline-flex items-center gap-1"
                          >
                            <ArrowUpCircle className="w-3 h-3" />
                            <span>{latestVer.version_number} へ更新</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-x-1.5 text-[11px] text-[#9AA4B4]">
                        <span className="truncate max-w-[360px]">{mod.description}</span>
                        {mod.isDependency && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-frost-ice-light">前提MOD</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {availableVersions.length > 0 ? (
                      <select
                        value={mod.version}
                        onChange={(e) => {
                          const found = availableVersions.find(
                            (v) => v.version_number === e.target.value
                          );
                          if (found) handleChangeModVersion(mod.id, found);
                        }}
                        aria-label={`${mod.name} のバージョン`}
                        className="h-7 max-w-[140px] px-2 rounded-lg bg-frost-input border border-[var(--frost-border)] text-[11px] font-mono text-white"
                      >
                        {!availableVersions.some((v) => v.version_number === mod.version) && (
                          <option value={mod.version}>{mod.version}</option>
                        )}
                        {availableVersions.slice(0, 30).map((v) => (
                          <option key={v.id} value={v.version_number}>
                            {v.version_number}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        onClick={() => void handleLoadModVersions(mod.id, mod.slug || mod.id)}
                        disabled={loadingSingleModId === mod.id}
                        className="h-7 px-2 rounded-lg bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[11px] text-[#9AA4B4] hover:text-white inline-flex items-center gap-1"
                        title="バージョン一覧を取得して変更"
                      >
                        {loadingSingleModId === mod.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <span>版を選択</span>
                        )}
                      </button>
                    )}

                    <button
                      onClick={() => onToggleMod(instance.id, mod.id)}
                      className={`relative w-10 h-5 rounded-full transition-colors ${
                        mod.enabled ? 'bg-frost-blue' : 'bg-neutral-600'
                      }`}
                      role="switch"
                      aria-checked={mod.enabled}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                          mod.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>

                    <button
                      onClick={() => onRemoveMod(instance.id, mod.id)}
                      className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-red-300 hover:bg-red-500/15 transition-colors"
                      title="削除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'screenshots' && (
        <div className="space-y-4 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">スクリーンショット</h2>
              <p className="text-xs text-[#9AA4B4]">
                ここに登録した画像は「フレンド・VC」のDMで直接選んで暗号化送信できます。
              </p>
            </div>
            <button
              onClick={() => shotFileRef.current?.click()}
              className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>スクショを追加</span>
            </button>
          </div>

          {screenshots.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-dashed border-[var(--frost-border-strong)] p-12 text-center space-y-3">
              <Camera className="w-8 h-8 text-[#6B7485] mx-auto" />
              <p className="text-sm text-[#C5CEDD]">
                このインスタンスにはまだスクリーンショットがありません。
              </p>
              <button
                onClick={() => shotFileRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-frost-ice-light"
              >
                画像ファイルを選択
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="rounded-xl bg-frost-surface border border-[var(--frost-border)] overflow-hidden group"
                >
                  <button
                    onClick={() => setPreviewShot(shot)}
                    className="block w-full aspect-video bg-[#0A0C10] overflow-hidden"
                  >
                    <img
                      src={shot.dataUrl}
                      alt={shot.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </button>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {shot.name}
                      </div>
                      <div className="text-[10px] text-[#8E99AD] truncate">
                        {shot.sizeKb} KB · {shot.createdAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => triggerUrlDownload(shot.dataUrl, shot.name)}
                        className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
                        title="ダウンロード"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteScreenshot(shot.id)}
                        className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-red-300 hover:bg-red-500/15"
                        title="削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'console' && (
        <div className="space-y-3 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-frost-rail border border-[var(--frost-border)]">
              {(['ALL', 'FROST', 'INFO', 'WARN', 'ERROR'] as const).map((lv) => (
                <button
                  key={lv}
                  onClick={() => setLogLevelFilter(lv)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                    logLevelFilter === lv
                      ? 'bg-[#222836] text-white'
                      : 'text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onForceKill}
                className="h-8 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/35 text-xs font-medium text-red-200 inline-flex items-center gap-1.5"
              >
                <OctagonX className="w-3.5 h-3.5" />
                <span>強制終了</span>
              </button>
              <button
                onClick={handleCopyLogs}
                className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#E5EBF5] inline-flex items-center gap-1.5"
              >
                {copiedLogs ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#9AA4B4]" />
                )}
                <span>コピー</span>
              </button>
              <button
                onClick={() => onClearLogs(instance.id)}
                className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#9AA4B4]"
              >
                クリア
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#0A0C10] border border-[var(--frost-border)] p-4 min-h-[340px] max-h-[520px] overflow-y-auto font-mono text-xs space-y-1.5">
            {filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-[#6B7485] gap-2">
                <Terminal className="w-6 h-6" />
                <span>「プレイ」を押すと起動ログが表示されます</span>
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="text-neutral-500 shrink-0">{log.timestamp}</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      log.level === 'FROST'
                        ? 'text-frost-ice'
                        : log.level === 'WARN'
                        ? 'text-amber-300'
                        : log.level === 'ERROR'
                        ? 'text-red-400'
                        : 'text-neutral-300'
                    }`}
                  >
                    [{log.level}/{log.source}]
                  </span>
                  <span className="text-neutral-200 break-words">{log.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {(tab === 'resourcepacks' || tab === 'shaders') && (() => {
        const isRp = tab === 'resourcepacks';
        const folder: 'resourcepacks' | 'shaderpacks' = isRp ? 'resourcepacks' : 'shaderpacks';
        const diskItems = isRp ? instance.resourcePacks || [] : instance.shaderPacks || [];
        const modListItems = instance.mods.filter(
          (m) => m.projectType === (isRp ? 'resourcepack' : 'shader')
        );
        const allItems = [...diskItems, ...modListItems.filter((m) => !diskItems.some((d) => d.name === m.name))];

        return (
          <div className="space-y-4 pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-white">
                {isRp ? 'リソースパック管理 (resourcepacks/)' : 'シェーダー管理 (shaderpacks/)'}
              </div>
              <div className="flex items-center gap-2">
                {desktop && (
                  <button
                    onClick={() => void scanDiskNow(false)}
                    className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-white"
                  >
                    フォルダを再スキャン
                  </button>
                )}
                <button
                  onClick={() => onOpenFolder(instance.id, folder)}
                  className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#C5CEDD] inline-flex items-center gap-1"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>フォルダを開く</span>
                </button>
                <button
                  onClick={() => onAddMods(instance.id)}
                  className="h-8 px-3 rounded-lg frost-primary-btn text-xs font-semibold"
                >
                  検索して追加
                </button>
              </div>
            </div>

            {allItems.length === 0 ? (
              <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-10 text-center space-y-2">
                <p className="text-sm text-[#C5CEDD]">
                  {isRp ? 'リソースパックがまだ入っていません。' : 'シェーダーがまだ入っていません。'}
                </p>
                <p className="text-xs text-[#8E99AD]">
                  「検索して追加」から導入するか、{folder}/ フォルダに直接入れて「フォルダを再スキャン」を押してください。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {allItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-frost-surface border border-[var(--frost-border)] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <ModIcon src={item.iconUrl} alt={item.name} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#8E99AD] truncate">
                          {item.filename || item.description}
                          {item.fileSizeKb ? ` · ${item.fileSizeKb} KB` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          if (desktop && item.filename) {
                            void desktop.togglePackFile({
                              instanceId: instance.id,
                              folder,
                              filename: item.filename,
                              enabled: !item.enabled,
                            }).then(() => void scanDiskNow(true));
                          } else {
                            const key = isRp ? 'resourcePacks' : 'shaderPacks';
                            const curList = isRp ? instance.resourcePacks || [] : instance.shaderPacks || [];
                            if (curList.some((p) => p.id === item.id)) {
                              onUpdateInstance({
                                ...instance,
                                [key]: curList.map((p) =>
                                  p.id === item.id ? { ...p, enabled: !p.enabled } : p
                                ),
                              });
                            } else {
                              onToggleMod(instance.id, item.id);
                            }
                          }
                        }}
                        className={`h-8 px-3 rounded-lg text-xs font-semibold border ${
                          item.enabled
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : 'bg-frost-bg border-[var(--frost-border)] text-[#8E99AD]'
                        }`}
                      >
                        {item.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        onClick={() => {
                          const key = isRp ? 'resourcePacks' : 'shaderPacks';
                          const curList = isRp ? instance.resourcePacks || [] : instance.shaderPacks || [];
                          if (desktop && item.filename) {
                            void desktop.removePackFile({
                              instanceId: instance.id,
                              folder,
                              filename: item.filename,
                            }).then(() => void scanDiskNow(true));
                          }
                          if (curList.some((p) => p.id === item.id)) {
                            onUpdateInstance({
                              ...instance,
                              [key]: curList.filter((p) => p.id !== item.id),
                            });
                          } else {
                            onRemoveMod(instance.id, item.id);
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg bg-red-500/12 hover:bg-red-500/25 text-red-300 text-xs"
                      >
                        削除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'flashback' && (
        <div className="pb-6">
          <FlashbackReplaysPanel
            instanceId={instance.id}
            mcVersion={instance.mcVersion}
            onPlayInstance={() => onLaunch(instance.id)}
            onNotify={onNotify}
          />
        </div>
      )}

      {tab === 'worlds' && (
        <div className="space-y-4 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-white">ワールド管理 (saves/)</div>
            <div className="flex items-center gap-2">
              {desktop && (
                <button
                  onClick={() => void scanDiskNow(false)}
                  className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-white"
                >
                  フォルダを再スキャン
                </button>
              )}
              <button
                onClick={() => onOpenFolder(instance.id, 'saves')}
                className="h-8 px-3 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#C5CEDD] inline-flex items-center gap-1"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>saves/ を開く</span>
              </button>
            </div>
          </div>

          {instance.worlds.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-10 text-center space-y-2">
              <Globe className="w-7 h-7 text-[#6B7485] mx-auto" />
              <p className="text-sm text-[#C5CEDD]">
                このインスタンスにはまだワールドがありません。
              </p>
              <p className="text-xs text-[#8E99AD]">
                saves/ フォルダにワールドを入れて「フォルダを再スキャン」を押すと一覧に表示されます。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {instance.worlds.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-frost-surface border border-[var(--frost-border)] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <InstanceIcon preset={w.iconPreset} customSrc={w.iconDataUrl} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {w.name}
                      </div>
                      <div className="text-xs text-[#9AA4B4]">
                        {w.mode} · MC {w.version} · {w.sizeMb}MB · {w.lastPlayed}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onShareCard && (
                      <button
                        onClick={() =>
                          onShareCard({
                            kind: 'world',
                            title: w.name,
                            subtitle: `MC ${w.version} · ${w.sizeMb}MB`,
                            mcVersion: w.version,
                            payload: { worldName: w.name },
                          })
                        }
                        className="h-8 px-2.5 rounded-lg bg-frost-bg border border-[var(--frost-border)] text-xs text-[#C5CEDD] hover:text-white"
                      >
                        共有
                      </button>
                    )}
                    <button
                      onClick={() => onLaunch(instance.id, w.name)}
                      className="px-3.5 py-1.5 rounded-lg frost-primary-btn text-xs font-semibold whitespace-nowrap"
                    >
                      直接起動
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-5 max-w-3xl pb-8">
          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">アイコン・基本構成</h3>
            <div className="flex items-center gap-4">
              <InstanceIcon
                preset={instance.iconPreset}
                customSrc={instance.customIconDataUrl}
                size="lg"
              />
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => iconFileRef.current?.click()}
                    className="h-9 px-3.5 rounded-lg bg-[#1E2A3F] hover:bg-[#253652] border border-frost-ice/30 text-xs font-semibold text-frost-ice-light inline-flex items-center gap-1.5"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>画像をアップロード</span>
                  </button>
                  {instance.customIconDataUrl && (
                    <button
                      onClick={() =>
                        onUpdateInstance({ ...instance, customIconDataUrl: undefined })
                      }
                      className="h-9 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#C5CEDD] inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>プリセットに戻す</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#8E99AD]">
                  PNG / JPG / WebP を自動で 256×256 のアイコンに整形します。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="space-y-1.5 block sm:col-span-2">
                <span className="text-xs text-[#9AA4B4]">インスタンス名</span>
                <input
                  type="text"
                  value={instance.name}
                  onChange={(e) => onUpdateInstance({ ...instance, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-sm text-white focus:border-frost-ice focus:outline-none"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs text-[#9AA4B4]">Minecraft バージョン</span>
                <select
                  value={instance.mcVersion}
                  onChange={(e) => {
                    const nextVer = e.target.value;
                    setCompatTargetVersion(nextVer);
                    setCompatResults(null);
                    onUpdateInstance({ ...instance, mcVersion: nextVer });
                  }}
                  className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-sm text-white"
                >
                  {!allVersions.some((v) => v.id === instance.mcVersion) && (
                    <option value={instance.mcVersion}>{instance.mcVersion}</option>
                  )}
                  {allVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} ({v.type})
                    </option>
                  ))}
                </select>
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={compatChecking || instance.mods.length === 0}
                    onClick={async () => {
                      const targetVer = compatTargetVersion || instance.mcVersion;
                      setCompatChecking(true);
                      setCompatResults(null);
                      const targetMods = instance.mods.filter((m) => !m.isDependency).slice(0, 30);
                      const checks = await Promise.all(
                        targetMods.map(async (m) => {
                          if (m.source === 'local' || !m.slug) {
                            return { id: m.id, name: m.name, status: 'unknown' as const };
                          }
                          try {
                            const url = `https://api.modrinth.com/v2/project/${encodeURIComponent(
                              m.slug
                            )}/version?game_versions=${encodeURIComponent(JSON.stringify([targetVer]))}${
                              instance.loader !== 'vanilla'
                                ? `&loaders=${encodeURIComponent(JSON.stringify([instance.loader]))}`
                                : ''
                            }`;
                            const r = await fetch(url);
                            if (!r.ok) return { id: m.id, name: m.name, status: 'unknown' as const };
                            const list = (await r.json()) as Array<{ version_number?: string }>;
                            if (Array.isArray(list) && list.length > 0) {
                              return {
                                id: m.id,
                                name: m.name,
                                status: 'ok' as const,
                                latestVersion: list[0].version_number,
                              };
                            }
                            return { id: m.id, name: m.name, status: 'unsupported' as const };
                          } catch {
                            return { id: m.id, name: m.name, status: 'unknown' as const };
                          }
                        })
                      );
                      setCompatResults(checks);
                      setCompatChecking(false);
                    }}
                    className="h-7 px-2.5 rounded-lg bg-[#1E2A3F] hover:bg-[#273854] border border-frost-ice/35 text-[11px] font-semibold text-frost-ice-light disabled:opacity-45"
                  >
                    {compatChecking ? '互換チェック中...' : `${instance.mcVersion} のMOD互換チェック`}
                  </button>
                </div>
                {compatResults && (
                  <div className="mt-2 rounded-xl bg-frost-bg border border-[var(--frost-border)] p-3 space-y-2 max-h-52 overflow-y-auto">
                    <div className="text-[11px] font-bold text-white flex items-center justify-between">
                      <span>互換性チェック結果 ({instance.mcVersion})</span>
                      <span className="text-[#8E99AD] font-normal tabular-nums">
                        対応 {compatResults.filter((c) => c.status === 'ok').length} / 未対応{' '}
                        {compatResults.filter((c) => c.status === 'unsupported').length} / 不明{' '}
                        {compatResults.filter((c) => c.status === 'unknown').length}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {compatResults.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 text-[11px] py-0.5"
                        >
                          <span className="text-[#DCE6F7] truncate">{c.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                              c.status === 'ok'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : c.status === 'unsupported'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-white/10 text-[#9AA4B4]'
                            }`}
                          >
                            {c.status === 'ok'
                              ? `対応 ${c.latestVersion ? `(${c.latestVersion})` : ''}`
                              : c.status === 'unsupported'
                              ? '未対応'
                              : '確認不可'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs text-[#9AA4B4]">MODローダー</span>
                <select
                  value={instance.loader}
                  onChange={(e) =>
                    onUpdateInstance({
                      ...instance,
                      loader: e.target.value as ModLoader,
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-sm text-white"
                >
                  <option value="fabric">Fabric</option>
                  <option value="quilt">Quilt</option>
                  <option value="neoforge">NeoForge</option>
                  <option value="forge">Forge</option>
                  <option value="vanilla">Vanilla</option>
                </select>
              </label>

              {instance.loader !== 'vanilla' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#9AA4B4] capitalize">
                      {instance.loader} バージョン
                    </span>
                    {hasLoaderUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateInstance({
                            ...instance,
                            loaderVersion: latestStableLoader,
                          });
                          onNotify(
                            `${instance.loader} を ${latestStableLoader} に更新しました`
                          );
                        }}
                        className="text-[11px] font-semibold text-emerald-300 hover:underline inline-flex items-center gap-1"
                      >
                        <ArrowUpCircle className="w-3 h-3" />
                        <span>最新 ({latestStableLoader}) に更新</span>
                      </button>
                    )}
                  </div>
                  {loaderVersions.length > 0 ? (
                    <select
                      value={instance.loaderVersion}
                      onChange={(e) => {
                        onUpdateInstance({ ...instance, loaderVersion: e.target.value });
                        onNotify(
                          `${instance.loader} バージョンを ${e.target.value} に変更しました`
                        );
                      }}
                      className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-white"
                    >
                      {!loaderVersions.some((v) => v.version === instance.loaderVersion) && (
                        <option value={instance.loaderVersion}>
                          {instance.loaderVersion}
                        </option>
                      )}
                      {loaderVersions.map((v) => (
                        <option key={v.version} value={v.version}>
                          {v.version} {v.stable ? '(安定版)' : '(beta)'}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={instance.loaderVersion}
                        onChange={(e) =>
                          onUpdateInstance({ ...instance, loaderVersion: e.target.value })
                        }
                        placeholder="例: 0.16.10"
                        className="flex-1 h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-white"
                      />
                      {loadingLoaderVersions && (
                        <Loader2 className="w-4 h-4 animate-spin text-frost-ice shrink-0" />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Java / メモリ / JVM引数</h3>
              <button
                onClick={() => onDetectJava(instance.id)}
                className="text-xs text-frost-ice hover:text-frost-ice-light"
              >
                Java自動検出
              </button>
            </div>

            <input
              type="text"
              value={instance.settings.javaPath}
              onChange={(e) =>
                onUpdateInstance({
                  ...instance,
                  settings: { ...instance.settings, javaPath: e.target.value },
                })
              }
              className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-neutral-200 focus:border-frost-ice focus:outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9AA4B4]">最小メモリ</span>
                  <span className="font-mono text-white">
                    {instance.settings.minRamMb} MB
                  </span>
                </div>
                <input
                  type="range"
                  min={512}
                  max={8192}
                  step={512}
                  value={instance.settings.minRamMb}
                  onChange={(e) =>
                    onUpdateInstance({
                      ...instance,
                      settings: {
                        ...instance.settings,
                        minRamMb: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-frost-blue"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9AA4B4]">最大メモリ</span>
                  <span className="font-mono text-white">
                    {instance.settings.maxRamMb} MB
                  </span>
                </div>
                <input
                  type="range"
                  min={1024}
                  max={16384}
                  step={512}
                  value={instance.settings.maxRamMb}
                  onChange={(e) =>
                    onUpdateInstance({
                      ...instance,
                      settings: {
                        ...instance.settings,
                        maxRamMb: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-frost-blue"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(JVM_PRESETS) as Array<keyof typeof JVM_PRESETS>).map(
                (presetKey) => (
                  <button
                    key={presetKey}
                    onClick={() =>
                      onUpdateInstance({
                        ...instance,
                        settings: {
                          ...instance.settings,
                          jvmPreset: presetKey,
                          jvmArgs: JVM_PRESETS[presetKey].args,
                        },
                      })
                    }
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      instance.settings.jvmPreset === presetKey
                        ? 'bg-frost-blue/15 border-frost-ice/50 text-white'
                        : 'bg-frost-input border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                    }`}
                  >
                    {JVM_PRESETS[presetKey].label}
                  </button>
                )
              )}
            </div>

            <textarea
              rows={3}
              value={instance.settings.jvmArgs}
              onChange={(e) =>
                onUpdateInstance({
                  ...instance,
                  settings: { ...instance.settings, jvmArgs: e.target.value },
                })
              }
              className="w-full p-3 rounded-lg bg-frost-input border border-[var(--frost-border)] font-mono text-xs text-neutral-200 focus:border-frost-ice focus:outline-none"
            />
          </section>

          <section className="rounded-2xl bg-frost-surface border border-red-500/25 p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-red-200">
                インスタンスを削除
              </h3>
              <p className="text-xs text-[#9AA4B4] mt-0.5">この操作は元に戻せません。</p>
            </div>
            <button
              onClick={() => onDeleteInstance(instance.id)}
              className="px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/35 text-xs font-semibold text-red-200 shrink-0"
            >
              削除する
            </button>
          </section>
        </div>
      )}

      {/* Screenshot Lightbox */}
      {previewShot && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewShot(null)}
        >
          <div
            className="max-w-4xl w-full rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--frost-border)]">
              <span className="text-sm font-semibold text-white truncate">
                {previewShot.name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => triggerUrlDownload(previewShot.dataUrl, previewShot.name)}
                  className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-frost-ice-light inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>保存</span>
                </button>
                <button
                  onClick={() => setPreviewShot(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[#9AA4B4] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-[#0A0C10] flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewShot.dataUrl}
                alt={previewShot.name}
                className="max-w-full max-h-[75vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
