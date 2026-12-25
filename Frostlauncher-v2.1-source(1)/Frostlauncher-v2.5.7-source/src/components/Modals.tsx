import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CopyPlus,
  Download,
  ImagePlus,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Package,
  PackagePlus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import type {
  IconPreset,
  Instance,
  MinecraftAccount,
  ModLoader,
  ResolvedInstallPlan,
} from '../types/launcher';
import {
  fetchAllMinecraftVersions,
  type MinecraftVersionItem,
} from '../services/mojang';
import { getFrostDesktop } from '../services/desktopBridge';
import {
  exportInstanceMrpack,
  fetchExeStatus,
  formatBytesMb,
  importModpackFile,
  resizeIconToDataUrl,
  triggerUrlDownload,
  type ExeBuildStatus,
  type ImportedModpackResult,
} from '../services/exportKit';
import { InstanceIcon, ModIcon } from './InstanceIcon';
import { McAvatar } from './McAvatar';

type VersionTypeFilter = 'release' | 'snapshot' | 'all';

interface NewInstanceModalProps {
  onClose: () => void;
  onCreate: (data: {
    name: string;
    mcVersion: string;
    loader: ModLoader;
    iconPreset: IconPreset;
    customIconDataUrl?: string;
    autoInstallDeps: boolean;
  }) => void;
}

export const NewInstanceModal: React.FC<NewInstanceModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [versions, setVersions] = useState<MinecraftVersionItem[]>([]);
  const [versionFilter, setVersionFilter] = useState<VersionTypeFilter>('release');
  const [versionSearch, setVersionSearch] = useState('');
  const [mcVersion, setMcVersion] = useState('26.4.1');
  const [loadingVersions, setLoadingVersions] = useState(true);
  const [loader, setLoader] = useState<ModLoader>('fabric');
  const iconPreset: IconPreset = 'frost';
  const [customIconDataUrl, setCustomIconDataUrl] = useState<string | undefined>();
  const [autoInstallDeps, setAutoInstallDeps] = useState(true);
  const [iconErr, setIconErr] = useState<string | null>(null);
  const iconFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoadingVersions(true);
    fetchAllMinecraftVersions()
      .then((m) => {
        if (!active) return;
        setVersions(m.versions);
        if (m.latest?.release) setMcVersion(m.latest.release);
      })
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredVersions = useMemo(() => {
    const q = versionSearch.trim().toLowerCase();
    return versions.filter((v) => {
      if (versionFilter === 'release' && v.type !== 'release') return false;
      if (versionFilter === 'snapshot' && v.type !== 'snapshot') return false;
      if (q && !v.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [versions, versionFilter, versionSearch]);

  const handleIconFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIconErr(null);
    try {
      const dataUrl = await resizeIconToDataUrl(file);
      setCustomIconDataUrl(dataUrl);
    } catch (err) {
      setIconErr(err instanceof Error ? err.message : '画像を読み込めませんでした');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || `${loader.toUpperCase()} ${mcVersion}`;
    onCreate({
      name: finalName,
      mcVersion,
      loader,
      iconPreset,
      customIconDataUrl,
      autoInstallDeps,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <input
          ref={iconFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleIconFile}
          className="hidden"
        />

        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">新しいインスタンスを作成</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Icon selection + custom upload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9AA4B4]">アイコン</span>
            <div className="flex items-center gap-2">
              {customIconDataUrl && (
                <button
                  type="button"
                  onClick={() => setCustomIconDataUrl(undefined)}
                  className="text-[11px] text-[#9AA4B4] hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>リセット</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => iconFileRef.current?.click()}
                className="text-[11px] font-medium text-frost-ice-light hover:underline inline-flex items-center gap-1"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>画像をアップロード</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-frost-input border border-[var(--frost-border)]">
            <InstanceIcon preset="frost" customSrc={customIconDataUrl} size="md" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-medium text-white">
                {customIconDataUrl ? 'カスタム画像アイコン' : 'デフォルト（Frost ロゴ）'}
              </div>
              <div className="text-[11px] text-[#8E99AD]">
                お好みのPNG / JPG / WebP画像をアップロードできます
              </div>
            </div>
            <button
              type="button"
              onClick={() => iconFileRef.current?.click()}
              className="h-8 px-3 rounded-lg bg-frost-blue/15 hover:bg-frost-blue/25 border border-frost-ice/30 text-[11px] font-semibold text-frost-ice-light inline-flex items-center gap-1.5 shrink-0"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>選択</span>
            </button>
          </div>
          {iconErr && <p className="text-[11px] text-red-300">{iconErr}</p>}
        </div>

        <label className="space-y-1 block">
          <span className="text-xs text-[#9AA4B4]">インスタンス名</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例: サバイバル"
            autoFocus
            className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-sm text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
          />
        </label>

        {/* All Minecraft versions with filter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#9AA4B4]">
              Minecraft バージョン（全 {versions.length} 件）
            </span>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-frost-input border border-[var(--frost-border)]">
              {(
                [
                  ['release', '正式版'],
                  ['snapshot', 'スナップショット'],
                  ['all', 'すべて（Old含む）'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => setVersionFilter(k)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    versionFilter === k
                      ? 'bg-[#222836] text-white'
                      : 'text-[#8E99AD] hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={versionSearch}
              onChange={(e) => setVersionSearch(e.target.value)}
              placeholder="バージョン絞り込み (例: 1.8.9, 1.12.2, b1.7.3)"
              className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white placeholder:text-[#6B7485] focus:border-frost-ice focus:outline-none"
            />
            <select
              value={mcVersion}
              onChange={(e) => setMcVersion(e.target.value)}
              className="w-40 h-9 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs font-mono text-white"
            >
              {loadingVersions && <option value={mcVersion}>{mcVersion} (読込中)</option>}
              {!filteredVersions.some((v) => v.id === mcVersion) && !loadingVersions && (
                <option value={mcVersion}>{mcVersion}</option>
              )}
              {filteredVersions.slice(0, 400).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} {v.type !== 'release' ? `(${v.type})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs text-[#9AA4B4]">MODローダー</span>
          <div className="grid grid-cols-5 gap-1.5">
            {(['fabric', 'quilt', 'neoforge', 'forge', 'vanilla'] as ModLoader[]).map(
              (l) => (
                <button
                  type="button"
                  key={l}
                  onClick={() => setLoader(l)}
                  className={`py-2 rounded-lg text-xs font-medium capitalize border transition-colors ${
                    loader === l
                      ? 'bg-frost-blue/20 border-frost-ice text-white'
                      : 'bg-frost-input border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  {l}
                </button>
              )
            )}
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-[#E5EBF5] cursor-pointer">
          <span>MOD導入時に前提MOD（Fabric API等）を自動インストール</span>
          <input
            type="checkbox"
            checked={autoInstallDeps}
            onChange={(e) => setAutoInstallDeps(e.target.checked)}
            className="accent-frost-blue w-4 h-4"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5CEDD]"
          >
            キャンセル
          </button>
          <button
            type="submit"
            className="h-9 px-5 rounded-lg frost-primary-btn text-xs font-semibold"
          >
            作成する
          </button>
        </div>
      </form>
    </div>
  );
};

interface LoginModalProps {
  accounts: MinecraftAccount[];
  activeAccount: MinecraftAccount | null;
  onClose: () => void;
  onLogin: (account: { username: string; uuid: string; type: 'microsoft' }) => void;
  onSelectAccount: (id: string) => void;
  onLogout: () => void;
  onOpenExeDownload?: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  accounts,
  activeAccount,
  onClose,
  onLogin,
  onSelectAccount,
  onLogout,
  onOpenExeDownload,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const desktop = getFrostDesktop();

  const handleMicrosoftLogin = async (forceSelectAccount = false) => {
    setError(null);
    if (!desktop) {
      setError(
        'ブラウザ版ではMicrosoft OAuth（Xbox Live / Minecraft認証）を完了できません。オフラインモード（クラック状態）を防ぐため、公式Microsoft認証はWindowsデスクトップ版（.exe）でのみ利用できます。'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await desktop.loginMicrosoft(forceSelectAccount);
      if (!res.ok || !res.username || !res.uuid) {
        const raw = res.error || '';
        const isSilent = /silent authentication|xboxlive\.signin|offline_access/i.test(raw);
        setError(
          isSilent
            ? '初回サインインまたは権限（XboxLive.signin / offline_access）の再承認が必要です。「別のMicrosoftアカウントを選択してログイン」からブラウザで承認を完了してください。'
            : raw || 'Microsoftアカウント認証がキャンセルまたは失敗しました'
        );
        return;
      }
      onLogin({
        username: res.username,
        uuid: res.uuid,
        type: 'microsoft',
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const isSilent = /silent authentication|xboxlive\.signin|offline_access/i.test(raw);
      setError(
        isSilent
          ? '別アカウント用セッションの再承認が必要です。「別のMicrosoftアカウントを選択してログイン」を押して再認証してください。'
          : raw || 'Microsoftアカウント認証中にエラーが発生しました'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-frost-ice" />
            <span>Microsoft アカウント認証</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {accounts.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[#9AA4B4]">認証済みアカウント</div>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => {
                    onSelectAccount(acc.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                    activeAccount?.id === acc.id
                      ? 'bg-frost-ice/15 border-frost-ice/40 text-white'
                      : 'bg-frost-input border-[var(--frost-border)] text-[#C5CEDD] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <McAvatar mcid={acc.username} size="sm" />
                    <div className="text-left min-w-0">
                      <div className="font-semibold truncate flex items-center gap-1.5">
                        <span>{acc.username}</span>
                        <span className="text-[10px] font-medium text-emerald-300">MS認証</span>
                      </div>
                      <div className="text-[10px] text-[#8E99AD] font-mono truncate">
                        {acc.uuid}
                      </div>
                    </div>
                  </div>
                  {activeAccount?.id === acc.id && (
                    <Check className="w-3.5 h-3.5 text-frost-ice shrink-0" />
                  )}
                </button>
              ))}
            </div>
            {activeAccount && (
              <button
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="w-full h-8 rounded-lg bg-red-500/12 hover:bg-red-500/25 border border-red-400/25 text-xs text-red-200 inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ログアウトする</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-[var(--frost-border)]">
          <div className="rounded-xl bg-frost-input border border-[var(--frost-border)] p-3.5 space-y-1.5 text-xs text-[#C5CEDD] leading-relaxed">
            <div className="font-semibold text-white">
              公式 Microsoft アカウント専用
            </div>
            <p className="text-[11px] text-[#9AA4B4]">
              オフラインモード（クラック状態）を防止するため、MCIDのみのログインは無効化しています。正規のMinecraft Java Edition所有Microsoftアカウントでのみログイン・起動できます。
            </p>
          </div>

          {!desktop && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 text-[11px] text-amber-100 leading-relaxed space-y-2">
              <p>
                現在ブラウザ版を表示中です。実際のMicrosoft OAuthログインとMinecraft正規起動には Windows デスクトップ版（<span className="font-mono">FrostLauncher-v3.exe</span>）を使用してください。
              </p>
              {onOpenExeDownload && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenExeDownload();
                  }}
                  className="h-8 px-3 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/30 text-[11px] font-semibold text-amber-100 inline-flex items-center gap-1.5"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>.exe をダウンロード</span>
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-400/25 p-2.5 text-[11px] text-red-200 leading-relaxed">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void handleMicrosoftLogin(false)}
              disabled={loading}
              className="w-full h-11 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                  <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                </svg>
              )}
              <span>Microsoftアカウントでログイン</span>
            </button>

            {desktop && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleMicrosoftLogin(true)}
                className="w-full h-8 rounded-lg bg-frost-input hover:bg-white/10 border border-[var(--frost-border)] text-[11px] text-[#9AA4B4] hover:text-white disabled:opacity-60"
              >
                別のMicrosoftアカウントを選択してログイン
              </button>
            )}

            {desktop?.openNewProfileWindow && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void desktop.openNewProfileWindow!()}
                className="w-full h-8 rounded-lg bg-frost-input hover:bg-white/10 border border-[var(--frost-border)] text-[11px] text-frost-ice-light inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span>別アカウント用ウィンドウを開く</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full h-9 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#C5CEDD]"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ModpackModalProps {
  instances: Instance[];
  onClose: () => void;
  onImportModpack: (data: ImportedModpackResult) => void;
  onNotify: (msg: string) => void;
}

export const ModpackModal: React.FC<ModpackModalProps> = ({
  instances,
  onClose,
  onImportModpack,
  onNotify,
}) => {
  const [mode, setMode] = useState<'import' | 'create'>(
    instances.length > 0 ? 'create' : 'import'
  );
  const [selectedInstId, setSelectedInstId] = useState(instances[0]?.id || '');
  const [packName, setPackName] = useState(instances[0]?.name || '');
  const [versionId, setVersionId] = useState('1.0.0');
  const [author, setAuthor] = useState('');
  const [summary, setSummary] = useState('');
  const [includedModIds, setIncludedModIds] = useState<string[]>(
    () => (instances[0]?.mods || []).map((m) => m.id)
  );
  const [includedFolders, setIncludedFolders] = useState<string[]>([
    'mods',
    'config',
    'resourcepacks',
    'shaderpacks',
    'saves',
    'options.txt',
  ]);
  const [exporting, setExporting] = useState(false);

  const [importing, setImporting] = useState(false);
  const [parsed, setParsed] = useState<ImportedModpackResult | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sourceInst = instances.find((i) => i.id === selectedInstId);

  const handleSelectSource = (id: string) => {
    setSelectedInstId(id);
    const inst = instances.find((i) => i.id === id);
    if (inst) {
      setPackName(inst.name);
      setIncludedModIds(inst.mods.map((m) => m.id));
    }
  };

  const handleCreateMrpack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceInst) {
      onNotify('元になるインスタンスを先に作成してください');
      return;
    }
    setExporting(true);
    try {
      await exportInstanceMrpack(sourceInst, {
        packName: packName.trim() || sourceInst.name,
        versionId: versionId.trim() || '1.0.0',
        author: author.trim() || 'Frostlauncher',
        summary: summary.trim() || undefined,
        includedModIds,
        includedFolders,
      });
      onNotify(`${packName || sourceInst.name}.mrpack を作成・ダウンロードしました`);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Modpack作成に失敗しました');
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportErr(null);
    setParsed(null);
    try {
      const result = await importModpackFile(file);
      setParsed(result);
    } catch (err) {
      setImportErr(
        err instanceof Error ? err.message : 'Modpackファイルを解析できませんでした'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white inline-flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-frost-ice" />
            <span>Modpack 作成・アップロード</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-frost-input border border-[var(--frost-border)]">
          <button
            onClick={() => setMode('create')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'create' ? 'bg-[#222836] text-white' : 'text-[#8E99AD] hover:text-white'
            }`}
          >
            Modpackを作成 (.mrpack)
          </button>
          <button
            onClick={() => setMode('import')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'import' ? 'bg-[#222836] text-white' : 'text-[#8E99AD] hover:text-white'
            }`}
          >
            読込 (.mrpack / .zip)
          </button>
        </div>

        {mode === 'create' ? (
          instances.length === 0 ? (
            <div className="rounded-xl bg-frost-input border border-[var(--frost-border)] p-8 text-center space-y-2">
              <p className="text-sm text-[#C5CEDD]">
                作成元になるインスタンスがまだありません。
              </p>
              <p className="text-xs text-[#8E99AD]">
                先にインスタンスを作成してMODを入れるか、「読込」タブからファイルをアップロードしてください。
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateMrpack} className="space-y-3">
              <label className="space-y-1 block">
                <span className="text-xs text-[#9AA4B4]">元インスタンス</span>
                <select
                  value={selectedInstId}
                  onChange={(e) => handleSelectSource(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
                >
                  {instances.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.loader} {i.mcVersion} / MOD {i.mods.length}件)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs text-[#9AA4B4]">Modpack名</span>
                  <input
                    type="text"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    placeholder="例: Frost PvP Pack"
                    className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs text-[#9AA4B4]">パックバージョン</span>
                  <input
                    type="text"
                    value={versionId}
                    onChange={(e) => setVersionId(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs font-mono text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs text-[#9AA4B4]">作者名</span>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="任意"
                    className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs text-[#9AA4B4]">概要</span>
                  <input
                    type="text"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="マルチプレイ用構成"
                    className="w-full h-9 px-3 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
                  />
                </label>
              </div>

              {/* Folder selection (mods, config, resourcepacks, shaderpacks, saves, options.txt) */}
              <div className="space-y-1.5">
                <span className="text-xs text-[#9AA4B4]">
                  含めるフォルダを選択
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      ['mods', 'mods/'],
                      ['config', 'config/'],
                      ['resourcepacks', 'resourcepacks/'],
                      ['shaderpacks', 'shaderpacks/'],
                      ['saves', 'saves/ (ワールド)'],
                      ['options.txt', 'options.txt'],
                    ] as const
                  ).map(([folderKey, label]) => {
                    const checked = includedFolders.includes(folderKey);
                    return (
                      <label
                        key={folderKey}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[var(--frost-blue-soft)] border-frost-ice/50 text-white'
                            : 'bg-frost-input border-[var(--frost-border)] text-[#9AA4B4]'
                        }`}
                      >
                        <span className="truncate font-mono text-[11px]">{label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setIncludedFolders((prev) =>
                              checked
                                ? prev.filter((k) => k !== folderKey)
                                : [...prev, folderKey]
                            )
                          }
                          className="accent-frost-blue"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {sourceInst && sourceInst.mods.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-[#9AA4B4]">
                    個別ファイル ({includedModIds.length} / {sourceInst.mods.length})
                  </span>
                  <div className="max-h-40 overflow-y-auto rounded-xl bg-frost-input border border-[var(--frost-border)] divide-y divide-[var(--frost-border)]">
                    {sourceInst.mods.map((m) => {
                      const checked = includedModIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-white/[0.02]"
                        >
                          <span className="text-white truncate">{m.name}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setIncludedModIds((prev) =>
                                checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                              )
                            }
                            className="accent-frost-blue"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#C5CEDD]"
                >
                  閉じる
                </button>
                <button
                  type="submit"
                  disabled={exporting}
                  className="h-9 px-5 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {exporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>.mrpack を出力</span>
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="space-y-4">
            <input
              ref={fileRef}
              type="file"
              accept=".mrpack,.zip"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-2xl border border-dashed border-frost-ice/40 hover:border-frost-ice bg-frost-input p-8 flex flex-col items-center justify-center gap-2 transition-colors"
            >
              {importing ? (
                <Loader2 className="w-7 h-7 text-frost-ice animate-spin" />
              ) : (
                <Upload className="w-7 h-7 text-frost-ice" />
              )}
              <span className="text-sm font-semibold text-white">
                .mrpack または .zip を選択してアップロード
              </span>
              <span className="text-[11px] text-[#8E99AD]">
                modrinth.index.json または mods 内の .jar を自動解析します
              </span>
            </button>

            {importErr && (
              <div className="rounded-lg bg-red-500/10 border border-red-400/25 p-3 text-xs text-red-200">
                {importErr}
              </div>
            )}

            {parsed && (
              <div className="rounded-xl bg-frost-input border border-frost-ice/35 p-4 space-y-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">{parsed.name}</div>
                  <div className="text-xs text-[#9AA4B4]">
                    MC {parsed.mcVersion} · <span className="capitalize">{parsed.loader}</span> · MOD {parsed.mods.length}件
                  </div>
                  {parsed.summary && (
                    <p className="text-[11px] text-[#8E99AD]">{parsed.summary}</p>
                  )}
                </div>
                <button
                  onClick={() => {
                    onImportModpack(parsed);
                    onClose();
                  }}
                  className="w-full h-9 rounded-lg frost-primary-btn text-xs font-semibold"
                >
                  この内容でインスタンスを作成
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface DependencyConfirmModalProps {
  plan: ResolvedInstallPlan;
  instanceName: string;
  onClose: () => void;
  onConfirm: (plan: ResolvedInstallPlan) => void;
}

export const DependencyConfirmModal: React.FC<DependencyConfirmModalProps> = ({
  plan,
  instanceName,
  onClose,
  onConfirm,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-frost-ice" />
            <h2 className="text-base font-bold text-white">前提MOD自動検出</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AA4B4] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#C5CEDD] leading-relaxed">
          <strong className="text-white">{instanceName}</strong> に以下をまとめて導入します。
          <span className="text-[#8E99AD] ml-1">({plan.sourceLabel})</span>
        </p>

        {plan.warning && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-400/25 p-2.5 text-[11px] text-amber-200">
            {plan.warning}
          </div>
        )}

        <div className="space-y-2 max-h-64 overflow-y-auto">
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-frost-blue/12 border border-frost-ice/35">
            <ModIcon
              src={plan.targetMod.iconUrl}
              alt={plan.targetMod.name}
              className="w-9 h-9 rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white truncate">
                {plan.targetMod.name}
              </div>
              <div className="text-[11px] font-mono text-frost-ice-light">
                選択したMOD · {plan.targetMod.version}
              </div>
            </div>
          </div>

          {plan.dependencies.map((dep) => (
            <div
              key={dep.id}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-frost-input border border-[var(--frost-border)]"
            >
              <ModIcon src={dep.iconUrl} alt={dep.name} className="w-8 h-8 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{dep.name}</div>
                <div className="text-[11px] text-[#9AA4B4] truncate">
                  自動で追加される前提MOD
                </div>
              </div>
            </div>
          ))}

          {plan.alreadyInstalledSlugs.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#9AA4B4] pt-1">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>導入済みでスキップ: {plan.alreadyInstalledSlugs.join(', ')}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5CEDD]"
          >
            キャンセル
          </button>
          <button
            onClick={() => onConfirm(plan)}
            className="h-9 px-5 rounded-lg frost-primary-btn text-xs font-semibold"
          >
            まとめて導入 ({1 + plan.dependencies.length}件)
          </button>
        </div>
      </div>
    </div>
  );
};

interface ExeDownloadModalProps {
  onClose: () => void;
}

export const ExeDownloadModal: React.FC<ExeDownloadModalProps> = ({ onClose }) => {
  const [status, setStatus] = useState<ExeBuildStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingParts, setDownloadingParts] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchExeStatus()
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'ステータス取得エラー');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadAllParts = () => {
    if (!status?.available) return;
    setDownloadingParts(true);
    const items = [
      ...status.parts.map((p) => ({
        url: `/api/exe/part/${encodeURIComponent(p.name)}`,
        name: p.name,
      })),
      { url: '/api/exe/merge-bat', name: status.mergeBatName },
    ];
    items.forEach((item, idx) => {
      setTimeout(() => {
        triggerUrlDownload(item.url, item.name);
        if (idx === items.length - 1) setDownloadingParts(false);
      }, idx * 550);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-frost-surface border border-[var(--frost-border-strong)] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-frost-ice" />
            <h2 className="text-base font-bold text-white">
              Windows (.exe) ダウンロード
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="rounded-xl bg-frost-input border border-[var(--frost-border)] p-6 flex items-center justify-center gap-2 text-xs text-[#9AA4B4]">
            <Loader2 className="w-4 h-4 animate-spin text-frost-ice" />
            <span>ビルド済み .exe を確認しています...</span>
          </div>
        ) : status?.available ? (
          <>
            <div className="rounded-xl bg-frost-input border border-frost-ice/35 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>{status.filename}</span>
                    <span className="text-[11px] font-mono font-normal text-frost-ice-light tabular-nums">
                      {formatBytesMb(status.sizeBytes)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9AA4B4] mt-1 leading-relaxed">
                    おすすめ：結合不要の1ファイル版。最新のUI・ntfy.sh暗号化DM・スキン読込・全バージョン選択・Modpack機能入りです。
                  </p>
                </div>
                <button
                  onClick={() => triggerUrlDownload('/api/exe/download', status.filename)}
                  className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>直接DL</span>
                </button>
              </div>
              {status.sha256 && (
                <div className="text-[10px] font-mono text-[#6B7485] truncate">
                  SHA-256: {status.sha256}
                </div>
              )}
              {!status.iconEmbedded && (
                <p className="text-[11px] text-[#8E99AD] leading-relaxed">
                  ※ ファイルアイコンは最新ビルドの適用後に反映されます。
                </p>
              )}
            </div>

            {status.parts.length > 0 && (
              <div className="rounded-xl bg-frost-input border border-[var(--frost-border)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Layers className="w-4 h-4 text-frost-ice" />
                    <span>分割ファイル（SHA-256検証付き）</span>
                  </div>
                  <button
                    disabled={downloadingParts}
                    onClick={handleDownloadAllParts}
                    className="h-7 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-60 shrink-0"
                  >
                    {downloadingParts ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    <span>一括DL</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {status.parts.map((part) => (
                    <div
                      key={part.name}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-frost-surface border border-white/5"
                    >
                      <span className="font-mono text-[11px] text-[#E5EBF5] truncate">
                        {part.name}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-[11px] text-[#8E99AD] tabular-nums">
                          {formatBytesMb(part.sizeBytes)}
                        </span>
                        <button
                          onClick={() =>
                            triggerUrlDownload(
                              `/api/exe/part/${encodeURIComponent(part.name)}`,
                              part.name
                            )
                          }
                          className="h-6 px-2.5 rounded bg-white/8 hover:bg-frost-ice/25 text-[11px] text-[#C5CEDD] hover:text-white transition-colors"
                        >
                          DL
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-frost-surface border border-white/5">
                    <span className="font-mono text-[11px] text-frost-ice-light flex items-center gap-1.5 truncate">
                      <Terminal className="w-3.5 h-3.5 shrink-0" />
                      {status.mergeBatName}
                    </span>
                    <button
                      onClick={() =>
                        triggerUrlDownload('/api/exe/merge-bat', status.mergeBatName)
                      }
                      className="h-6 px-2.5 rounded bg-white/8 hover:bg-frost-ice/25 text-[11px] text-[#C5CEDD] hover:text-white transition-colors shrink-0"
                    >
                      DL
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#8E99AD] leading-relaxed">
                  新しい空フォルダに全パートと <span className="font-mono">{status.mergeBatName}</span> を入れて実行すると、サイズとSHA-256を自動検証して結合します。
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-xl bg-frost-input border border-amber-400/25 p-4 text-xs text-amber-200 leading-relaxed">
            現在ビルド済み `.exe` が見つかりません{error ? `（${error}）` : ''}。
          </div>
        )}

        <div className="flex items-center justify-end pt-1">
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5CEDD]"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};

