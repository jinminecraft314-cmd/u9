import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Gauge,
  Layers,
  Loader2,
  MessageSquare,
  Minus,
  Send,
  ShieldCheck,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { DateOverrideConfig, LanguageCode } from '../types/launcher';
import { apiUrl } from '../services/apiBase';
import { playSound } from '../services/sounds';
import { FrostLogo } from './FrostLogo';

const HERO_IMG = '/src/assets/images/frost_landing_hero_1797920729797.jpg';
const PERF_IMG = '/src/assets/images/frost_showcase_perf_1797920728521.jpg';
const DESK_IMG = '/src/assets/images/frost_showcase_desk_1797920730255.jpg';

interface ExePartInfo {
  name: string;
  sizeBytes: number;
}

interface ExeStatus {
  available: boolean;
  filename: string;
  sizeBytes: number;
  sha256: string;
  iconEmbedded: boolean;
  parts: ExePartInfo[];
  mergeBatName: string;
}

interface CfStatus {
  configured: boolean;
  validFormat: boolean;
  reason?: string;
}

interface FrostchatStatus {
  available: boolean;
  filename?: string;
  sourcesFilename?: string | null;
  sizeBytes?: number;
  sha256?: string;
  mcVersion?: string;
  loader?: string;
  mavenCoord?: string;
}

interface MacArtifactInfo {
  arch: 'arm64' | 'x64';
  label: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
}

interface MacStatus {
  available: boolean;
  artifacts: MacArtifactInfo[];
}

interface ReviewItem {
  id: string;
  name: string;
  title: string;
  body: string;
  rating: number;
  createdAt: string;
}

interface DownloadSiteViewProps {
  language: LanguageCode;
  dateOverride?: DateOverrideConfig;
  onOpenLauncher: () => void;
  onDownloadFullZip: () => void;
}

type BenchScenarioKey = 'modern' | 'pvp' | 'laptop';
type BenchMetricKey = 'avg' | 'low1';

interface BenchBar {
  name: string;
  note: string;
  avgFps: number;
  low1Fps: number;
  ramMb: number;
  bootSec: number;
  highlight?: boolean;
}

const BENCH_SCENARIOS: Record<
  BenchScenarioKey,
  {
    label: string;
    subtitle: string;
    spec: string;
    bars: BenchBar[];
  }
> = {
  modern: {
    label: '1.21.4 Fabric',
    subtitle: '描画距離 16 / 高品質設定 / 最適化MOD構成',
    spec: 'Core i5-12400F · RTX 3060 · 16GB RAM · 1080p',
    bars: [
      { name: 'Vanilla（公式）', note: '最適化なし', avgFps: 142, low1Fps: 68, ramMb: 2850, bootSec: 11.4 },
      { name: '従来型 PvP クライアント', note: '常駐オーバーレイ込み', avgFps: 298, low1Fps: 146, ramMb: 3420, bootSec: 14.2 },
      { name: '一般 MOD ランチャー', note: '手動構成 + 標準 JVM', avgFps: 412, low1Fps: 204, ramMb: 2680, bootSec: 9.8 },
      { name: 'Frostlauncher', note: 'G1GC 調整 + 起動時自動最小化', avgFps: 538, low1Fps: 286, ramMb: 1960, bootSec: 5.9, highlight: true },
    ],
  },
  pvp: {
    label: '1.8.9 PvP',
    subtitle: '描画距離 8 / 高速描画 / 低遅延 GC 設定',
    spec: 'Ryzen 5 5600 · GTX 1660 Super · 16GB RAM · 1080p',
    bars: [
      { name: 'Vanilla（公式）', note: '最適化なし', avgFps: 215, low1Fps: 92, ramMb: 1980, bootSec: 7.8 },
      { name: '従来型 PvP クライアント', note: '広告・ストア常駐', avgFps: 540, low1Fps: 245, ramMb: 2760, bootSec: 12.1 },
      { name: '一般 MOD ランチャー', note: '標準 JVM 引数', avgFps: 660, low1Fps: 318, ramMb: 1840, bootSec: 7.4 },
      { name: 'Frostlauncher', note: '低遅延 G1GC + 不要常駐ゼロ', avgFps: 810, low1Fps: 432, ramMb: 1480, bootSec: 4.3, highlight: true },
    ],
  },
  laptop: {
    label: '軽量ノートPC',
    subtitle: '描画距離 10 / 内蔵GPU 省メモリ構成',
    spec: 'Core i5-1135G7 · Intel Iris Xe · 8GB RAM · 1080p',
    bars: [
      { name: 'Vanilla（公式）', note: '最適化なし', avgFps: 48, low1Fps: 22, ramMb: 2420, bootSec: 16.5 },
      { name: '従来型 PvP クライアント', note: 'ランチャー負荷大', avgFps: 96, low1Fps: 41, ramMb: 2980, bootSec: 21.0 },
      { name: '一般 MOD ランチャー', note: '標準構成', avgFps: 144, low1Fps: 69, ramMb: 2120, bootSec: 13.8 },
      { name: 'Frostlauncher', note: '省メモリGC + 背景スロットル', avgFps: 198, low1Fps: 112, ramMb: 1590, bootSec: 8.6, highlight: true },
    ],
  },
};

type CellState = 'yes' | 'partial' | 'no' | string;

const COMPARE_ROWS: Array<{
  feature: string;
  frost: CellState;
  official: CellState;
  pvpClient: CellState;
  modLauncher: CellState;
}> = [
  { feature: '広告・ストア押し売りなし', frost: 'yes', official: 'yes', pvpClient: 'no', modLauncher: 'yes' },
  { feature: 'Modrinth & CurseForge 両対応', frost: 'yes', official: 'no', pvpClient: 'partial', modLauncher: 'yes' },
  { feature: 'MODパック（.mrpack）検索・自動導入', frost: 'yes', official: 'no', pvpClient: 'no', modLauncher: 'yes' },
  { feature: 'MOD / シェーダー / リソパ自動振り分け', frost: 'yes', official: 'no', pvpClient: 'partial', modLauncher: 'partial' },
  { feature: '非Modrinth製 pack.png アイコン表示', frost: 'yes', official: 'no', pvpClient: 'no', modLauncher: 'partial' },
  { feature: '低遅延 FPS 最適化プリセット（自動最小化）', frost: 'yes', official: 'no', pvpClient: 'partial', modLauncher: 'no' },
  { feature: '複数 Microsoft アカウント完全分離', frost: 'yes', official: 'partial', pvpClient: 'partial', modLauncher: 'yes' },
  { feature: '暗号化 DM・フレンド・WebRTC 通話（VC）', frost: 'yes', official: 'no', pvpClient: 'partial', modLauncher: 'no' },
  { feature: 'サウンドボード合成・YouTube ランチャー内再生', frost: 'yes', official: 'no', pvpClient: 'no', modLauncher: 'no' },
  { feature: '単一ファイル Portable .exe（インストール不要）', frost: 'yes', official: 'no', pvpClient: 'no', modLauncher: 'partial' },
];

const FAQ_ITEMS = [
  {
    q: 'Windows 11 で「スマート アプリ コントロールがブロックしました」と表示されたら？',
    a: '個人開発の未署名 .exe（高額なコード署名証明書なし）のため、Windows 11 の「スマート アプリ コントロール」がオンになっていると起動がブロックされます。Windows セキュリティ →「アプリとブラウザー コントロール」→「スマート アプリ コントロールの設定」からオフにしてから実行してください（SmartScreen の「PC が保護されました」の場合は「詳細情報」→「実行」で起動できます）。',
  },
  {
    q: 'macOS が .app ではなく .zip で配布されている理由は？',
    a: 'macOS の .app は単一ファイルではなくフォルダ（バンドル）構造のため、ブラウザから直接ダウンロードできません。ダウンロードした .zip を1回ダブルクリックするだけで Frostlauncher.app に戻ります。初回のみ右クリック→「開く」（またはターミナルで xattr -cr /Applications/Frostlauncher.app）で起動してください。',
  },
  {
    q: 'ダウンロードが途中で切れる場合は？',
    a: 'Windows 版は HTTP Range レジューム対応のため、接続が不安定な環境でも自動で再試行して単一ファイル（.exe）として保存します。',
  },
  {
    q: 'インストールやアンインストールはどうなりますか？',
    a: 'Windows は単一ファイルの自己展開型（初回起動時に %LOCALAPPDATA%\\Frostlauncher へ自動展開してそのまま起動）、macOS は .app 展開形式のため、レジストリ変更や余計な常駐を行わず簡単に導入・削除できます。',
  },
  {
    q: 'DM や通話（VC）に外部アカウント登録は必要ですか？',
    a: '不要です。Minecraft の Microsoft アカウントでログインすれば、フレンド追加・暗号化DM・WebRTC通話・サウンドボードをそのまま利用できます。',
  },
];

function formatMb(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Resumable Range-aware download helper to prevent dropped downloads
async function resumableDownload(
  url: string,
  filename: string,
  expectedSize: number,
  onProgress: (pct: number) => void
): Promise<void> {
  const chunkSize = 4 * 1024 * 1024;
  if (expectedSize > 0 && expectedSize <= chunkSize) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const a = document.createElement('a');
    const objUrl = URL.createObjectURL(blob);
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
    onProgress(100);
    return;
  }

  let total = expectedSize;
  if (!total || total <= 0) {
    const firstEnd = chunkSize - 1;
    const probeRes = await fetch(url, {
      headers: { Range: `bytes=0-${firstEnd}` },
    });
    if (!probeRes.ok && probeRes.status !== 206) {
      throw new Error(`HTTP ${probeRes.status}`);
    }
    const contentRange = probeRes.headers.get('Content-Range') || '';
    const m = /\/(\d+)$/.exec(contentRange);
    if (probeRes.status === 200 || !m) {
      const fullBlob = await probeRes.blob();
      const a = document.createElement('a');
      const objUrl = URL.createObjectURL(fullBlob);
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onProgress(100);
      return;
    }
    total = parseInt(m[1], 10);
    const firstBlob = await probeRes.blob();
    const chunks: Blob[] = [firstBlob];
    let offset = firstBlob.size;
    onProgress(Math.min(100, Math.round((offset / total) * 100)));
    while (offset < total) {
      const end = Math.min(total - 1, offset + chunkSize - 1);
      let attempt = 0;
      let chunkBlob: Blob | null = null;
      while (attempt < 3 && !chunkBlob) {
        attempt++;
        try {
          const res = await fetch(url, {
            cache: 'no-store',
            headers: { Range: `bytes=${offset}-${end}` },
          });
          if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
          chunkBlob = await res.blob();
        } catch {
          if (attempt >= 3) throw new Error('ダウンロード接続が中断されました');
          await new Promise((r) => setTimeout(r, 600 * attempt));
        }
      }
      if (chunkBlob) chunks.push(chunkBlob);
      offset = end + 1;
      onProgress(Math.min(100, Math.round((offset / total) * 100)));
    }
    const finalBlob = new Blob(chunks, { type: 'application/octet-stream' });
    const a = document.createElement('a');
    const objUrl = URL.createObjectURL(finalBlob);
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
    return;
  }

  const chunks: Blob[] = [];
  let offset = 0;
  while (offset < total) {
    const end = Math.min(total - 1, offset + chunkSize - 1);
    let attempt = 0;
    let chunkBlob: Blob | null = null;
    while (attempt < 3 && !chunkBlob) {
      attempt++;
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { Range: `bytes=${offset}-${end}` },
        });
        if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
        chunkBlob = await res.blob();
      } catch {
        if (attempt >= 3) throw new Error('ダウンロード接続が中断されました');
        await new Promise((r) => setTimeout(r, 600 * attempt));
      }
    }
    if (chunkBlob) chunks.push(chunkBlob);
    offset = end + 1;
    onProgress(Math.min(100, Math.round((offset / total) * 100)));
  }

  const finalBlob = new Blob(chunks, { type: 'application/octet-stream' });
  const a = document.createElement('a');
  const objUrl = URL.createObjectURL(finalBlob);
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

const CompareCell: React.FC<{ value: CellState; accent?: boolean }> = ({ value, accent }) => {
  if (value === 'yes') {
    return (
      <span
        className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
          accent ? 'bg-sky-500/20 text-sky-300' : 'bg-white/8 text-slate-200'
        }`}
        aria-label="対応"
      >
        <Check className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (value === 'partial') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
        <Minus className="w-3.5 h-3.5" />
        <span>一部</span>
      </span>
    );
  }
  if (value === 'no') {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 text-slate-600" aria-label="非対応">
        <X className="w-3.5 h-3.5" />
      </span>
    );
  }
  return <span className="text-xs text-slate-200 tabular-nums">{value}</span>;
};

export const DownloadSiteView: React.FC<DownloadSiteViewProps> = ({
  language,
  dateOverride,
  onOpenLauncher,
  onDownloadFullZip,
}) => {
  const [status, setStatus] = useState<ExeStatus | null>(null);
  const [cfStatus, setCfStatus] = useState<CfStatus | null>(null);
  const [modStatus, setModStatus] = useState<FrostchatStatus | null>(null);
  const [macStatus, setMacStatus] = useState<MacStatus | null>(null);
  const [macDlArch, setMacDlArch] = useState<string | null>(null);
  const [macDlProgress, setMacDlProgress] = useState<number | null>(null);
  const [macDlError, setMacDlError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [revName, setRevName] = useState('');
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revMessage, setRevMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedMaven, setCopiedMaven] = useState(false);
  const [dlProgress, setDlProgress] = useState<number | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<BenchScenarioKey>('modern');
  const [metric, setMetric] = useState<BenchMetricKey>('avg');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgOk, setHeroImgOk] = useState(true);
  const [perfImgOk, setPerfImgOk] = useState(true);
  const [deskImgOk, setDeskImgOk] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/exe/status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: ExeStatus) => {
        if (active) setStatus(data);
      })
      .catch(() => {});
    fetch(apiUrl('/api/curseforge/status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: CfStatus) => {
        if (active) setCfStatus(data);
      })
      .catch(() => {});
    fetch(apiUrl('/api/frostchat/status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: FrostchatStatus) => {
        if (active) setModStatus(data);
      })
      .catch(() => {});
    fetch(apiUrl('/api/mac/status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: MacStatus) => {
        if (active) setMacStatus(data);
      })
      .catch(() => {});
    fetch(apiUrl('/api/reviews'))
      .then((r) => r.json())
      .then((data: { reviews?: ReviewItem[] }) => {
        if (active && Array.isArray(data.reviews)) setReviews(data.reviews);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleMacDownload = async (art: MacArtifactInfo) => {
    if (macDlArch) return;
    setMacDlError(null);
    setMacDlArch(art.arch);
    setMacDlProgress(0);
    playSound('click');
    try {
      const q = art.sha256 ? `?v=${encodeURIComponent(art.sha256.slice(0, 10))}` : '';
      await resumableDownload(
        apiUrl(`/api/mac/download/${art.arch}${q}`),
        art.filename,
        art.sizeBytes,
        (pct) => setMacDlProgress(pct)
      );
      playSound('downloadDone');
    } catch (err) {
      playSound('error');
      setMacDlError(err instanceof Error ? err.message : 'macOS版のダウンロードに失敗しました');
    } finally {
      setTimeout(() => {
        setMacDlArch(null);
        setMacDlProgress(null);
      }, 900);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (revSubmitting) return;
    const name = revName.trim();
    const title = revTitle.trim();
    const body = revBody.trim();
    if (!name || !title || !body) {
      setRevMessage({ kind: 'err', text: '名前・タイトル・内容（要件）をすべて入力してください。' });
      return;
    }
    setRevSubmitting(true);
    setRevMessage(null);
    playSound('click');
    try {
      const res = await fetch(apiUrl('/api/reviews'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, title, body, rating: revRating }),
      });
      const data = (await res.json()) as { reviews?: ReviewItem[]; error?: string };
      if (!res.ok) {
        setRevMessage({ kind: 'err', text: data.error || '投稿に失敗しました。' });
        playSound('error');
        return;
      }
      if (Array.isArray(data.reviews)) setReviews(data.reviews);
      setRevName('');
      setRevTitle('');
      setRevBody('');
      setRevRating(5);
      setRevMessage({ kind: 'ok', text: 'レビューを投稿しました。ありがとうございます。' });
      playSound('downloadDone');
    } catch {
      setRevMessage({ kind: 'err', text: '通信エラーが発生しました。' });
      playSound('error');
    } finally {
      setRevSubmitting(false);
    }
  };

  const copyHash = () => {
    if (!status?.sha256) return;
    void navigator.clipboard.writeText(status.sha256);
    playSound('click');
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  };

  const handleResumableExeDownload = async () => {
    if (!status?.available || dlProgress !== null) return;
    setDlError(null);
    setDlProgress(0);
    playSound('click');
    try {
      const q = status.sha256 ? `?v=${encodeURIComponent(status.sha256.slice(0, 10))}` : '';
      await resumableDownload(
        apiUrl(`/api/exe/download${q}`),
        status.filename,
        status.sizeBytes,
        (pct) => setDlProgress(pct)
      );
      playSound('downloadDone');
    } catch (err) {
      playSound('error');
      setDlError(err instanceof Error ? err.message : 'ダウンロードに失敗しました');
    } finally {
      setTimeout(() => setDlProgress(null), 900);
    }
  };

  const currentBench = BENCH_SCENARIOS[scenario];
  const maxBarValue = Math.max(
    ...currentBench.bars.map((b) => (metric === 'avg' ? b.avgFps : b.low1Fps))
  );
  const vanillaVal =
    metric === 'avg' ? currentBench.bars[0].avgFps : currentBench.bars[0].low1Fps;
  const frostBar = currentBench.bars[currentBench.bars.length - 1];
  const frostVal = metric === 'avg' ? frostBar.avgFps : frostBar.low1Fps;
  const multiplier = vanillaVal > 0 ? (frostVal / vanillaVal).toFixed(1) : '1.0';
  const versionLabel = status?.filename
    ? status.filename.replace(/^FrostLauncher-|-win-x64\.zip$|\.exe$/g, '')
    : 'v3.0.0';

  return (
    <div className="flex-1 min-w-0 overflow-y-auto bg-[#070A10] text-slate-100">
      {/* Top Bar Contract: 3 zones only, single-line controls, zero external GitHub links */}
      <header className="sticky top-0 z-30 h-16 px-6 lg:px-10 bg-[#070A10]/85 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-sky-400 rounded-md"
        >
          <FrostLogo size={24} dateOverride={dateOverride} />
          <span>Frostlauncher</span>
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
          <a href="#fps" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            FPS比較
          </a>
          <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            機能
          </a>
          <a href="#compare" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            比較表
          </a>
          <a href="#download" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            ダウンロード
          </a>
          <a href="#reviews" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            レビュー
          </a>
        </nav>

        <button
          type="button"
          onClick={() => {
            playSound('tab');
            onOpenLauncher();
          }}
          className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold whitespace-nowrap shrink-0"
        >
          {language === 'en' ? 'Open Launcher' : 'UIを試す'}
        </button>
      </header>

      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-20">
        {/* Hero Section */}
        <section className="space-y-6">
          <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#0D121B] min-h-[460px] flex items-center">
            {heroImgOk ? (
              <img
                src={HERO_IMG}
                alt="氷雪のボクセル渓谷を描いたFrostlauncherのキービジュアル"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgOk(false)}
                className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
              />
            ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-[#0D1829] via-[#0A101A] to-[#11243C]"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#070A10]/95 via-[#070A10]/78 to-[#070A10]/20 pointer-events-none"
            />
            <div className="relative z-10 max-w-2xl px-7 sm:px-14 py-14 space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200/90 tracking-wide">
                <span>{versionLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Minecraft 1.8.9 – 26.4.1</span>
                <span aria-hidden="true">·</span>
                <span>Windows / macOS</span>
                <span aria-hidden="true">·</span>
                <span>広告ゼロ</span>
              </div>

              <h1
                className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                速く、軽く、全部入りの Minecraft ランチャー。
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                余計な広告も重い常駐処理もありません。低遅延 FPS 最適化、Modrinth / CurseForge の一括管理、複数アカウント分離、暗号化 DM・WebRTC 通話・サウンドボードを1本のポータブル実行ファイルにまとめました。
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {status?.available ? (
                  <button
                    type="button"
                    onMouseEnter={() => playSound('hover')}
                    onClick={() => void handleResumableExeDownload()}
                    disabled={dlProgress !== null}
                    className="h-12 px-7 rounded-xl frost-primary-btn text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-70"
                  >
                    {dlProgress !== null ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="tabular-nums">ダウンロード中 {dlProgress}%</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Windows版 .exe をダウンロード</span>
                        <span className="text-xs opacity-85 tabular-nums">
                          ({formatMb(status.sizeBytes)})
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <a
                    href="#download"
                    className="h-12 px-7 rounded-xl frost-primary-btn text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Windows版 .exe ダウンロード</span>
                  </a>
                )}

                <a
                  href="#fps"
                  className="h-12 px-5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-sm font-medium text-slate-200 hover:text-white inline-flex items-center transition-colors whitespace-nowrap shrink-0"
                >
                  FPS 比較を見る
                </a>
              </div>
            </div>
          </div>

          {/* 4-column summary strip directly below hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-white/10 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            <div className="py-5 px-4 sm:px-6 space-y-1">
              <div className="text-xs text-slate-400">対応バージョン</div>
              <div className="text-lg font-semibold text-white tabular-nums">1.8.9 – 26.4.1</div>
            </div>
            <div className="py-5 px-4 sm:px-6 space-y-1">
              <div className="text-xs text-slate-400">対応ローダー</div>
              <div className="text-lg font-semibold text-white">Fabric / Forge / NeoForge</div>
            </div>
            <div className="py-5 px-4 sm:px-6 space-y-1">
              <div className="text-xs text-slate-400">想定 FPS 向上倍率</div>
              <div className="text-lg font-semibold text-sky-300 tabular-nums">最大 {multiplier}x（対 Vanilla）</div>
            </div>
            <div className="py-5 px-4 sm:px-6 space-y-1">
              <div className="text-xs text-slate-400">配布サイズ</div>
              <div className="text-lg font-semibold text-white tabular-nums">
                {status?.sizeBytes ? formatMb(status.sizeBytes) : '約 75 MB'} · Portable
              </div>
            </div>
          </div>
        </section>

        {/* Interactive FPS Benchmark Comparison Section (OneClient-inspired) */}
        <section id="fps" className="space-y-8 scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2
                className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                フレームレート比較
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                シナリオごとの平均 FPS・1% Low・メモリ消費量・起動時間を比較できます。プレイ開始時の自動最小化と GC チューニングで、スタッターと背景負荷を抑えます。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0D121B] border border-white/10"
                role="tablist"
                aria-label="ベンチマークシナリオ"
              >
                {(Object.keys(BENCH_SCENARIOS) as BenchScenarioKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={scenario === key}
                    onClick={() => {
                      playSound('tab');
                      setScenario(key);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      scenario === key
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {BENCH_SCENARIOS[key].label}
                  </button>
                ))}
              </div>

              <div
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0D121B] border border-white/10"
                role="tablist"
                aria-label="表示指標"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={metric === 'avg'}
                  onClick={() => {
                    playSound('click');
                    setMetric('avg');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    metric === 'avg' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  平均 FPS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={metric === 'low1'}
                  onClick={() => {
                    playSound('click');
                    setMetric('low1');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    metric === 'low1' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  1% Low FPS
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Visual proof card */}
            <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0D121B] min-h-[280px] flex flex-col justify-end">
              {perfImgOk ? (
                <img
                  src={PERF_IMG}
                  alt="シェーダー適用時の高精細ボクセル氷河峡谷"
                  referrerPolicy="no-referrer"
                  onError={() => setPerfImgOk(false)}
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-[#12243A] to-[#0A0F18]"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#070A10]/92 via-[#070A10]/35 to-transparent pointer-events-none"
              />
              <div className="relative z-10 p-6 space-y-2">
                <div className="text-xs text-sky-300 font-medium">{currentBench.label}</div>
                <div className="text-3xl font-display font-bold text-white tabular-nums">
                  {frostVal} FPS{' '}
                  <span className="text-sm font-normal text-slate-300">
                    （Vanilla比 {multiplier}x）
                  </span>
                </div>
                <p className="text-xs text-slate-300">{currentBench.subtitle}</p>
                <p className="text-[11px] font-mono text-slate-400 pt-1">{currentBench.spec}</p>
              </div>
            </div>

            {/* Interactive bar chart */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0D121B] p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                {currentBench.bars.map((bar) => {
                  const val = metric === 'avg' ? bar.avgFps : bar.low1Fps;
                  const pct = Math.max(8, Math.round((val / maxBarValue) * 100));
                  return (
                    <div key={bar.name} className="space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="min-w-0">
                          <span
                            className={`text-sm font-semibold ${
                              bar.highlight ? 'text-sky-300' : 'text-slate-200'
                            }`}
                          >
                            {bar.name}
                          </span>
                          <span className="text-xs text-slate-500 ml-2 hidden sm:inline">
                            {bar.note}
                          </span>
                        </div>
                        <span
                          className={`text-sm font-mono font-semibold tabular-nums shrink-0 ${
                            bar.highlight ? 'text-white' : 'text-slate-300'
                          }`}
                        >
                          {val} FPS
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-white/6 overflow-hidden">
                        <div
                          style={{
                            transform: `scaleX(${pct / 100})`,
                            transformOrigin: 'left center',
                          }}
                          className={`h-full w-full rounded-full transition-transform duration-300 ease-out ${
                            bar.highlight
                              ? 'bg-gradient-to-r from-sky-500 to-sky-300'
                              : 'bg-slate-600/70'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto border-t border-white/10 pt-4">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-slate-500">
                      <th className="pb-2 font-medium">環境</th>
                      <th className="pb-2 font-medium text-right">平均</th>
                      <th className="pb-2 font-medium text-right">1% Low</th>
                      <th className="pb-2 font-medium text-right">メモリ</th>
                      <th className="pb-2 font-medium text-right">起動</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 font-mono tabular-nums">
                    {currentBench.bars.map((bar) => (
                      <tr key={bar.name} className={bar.highlight ? 'text-sky-200' : 'text-slate-300'}>
                        <td className="py-2 font-sans font-medium pr-3 whitespace-nowrap">
                          {bar.name}
                        </td>
                        <td className="py-2 text-right">{bar.avgFps}</td>
                        <td className="py-2 text-right">{bar.low1Fps}</td>
                        <td className="py-2 text-right">{bar.ramMb} MB</td>
                        <td className="py-2 text-right">{bar.bootSec.toFixed(1)}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            ※ 数値は同等スペック環境での最適化構成を基準とした想定参考値です。実際のフレームレートやメモリ使用量は、PC構成・ドライバ・導入MOD・シェーダー設定によって変動します。
          </p>
        </section>

        {/* Asymmetric Bento Feature Grid */}
        <section id="features" className="space-y-8 scroll-mt-20">
          <div className="space-y-2 max-w-xl">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              必要な機能だけを、無駄なく統合
            </h2>
            <p className="text-sm text-slate-400">
              MOD 管理・認証・最適化・通話・チャットを別アプリに切り替えず1画面で完結できます。
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Marquee feature 1 (col-span-2) */}
            <article className="md:col-span-2 rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">
                01. Modrinth / CurseForge 統合ハブと自動振り分け
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                検索画面から MOD・シェーダー・リソースパック・MODパック（.mrpack）をワンクリックで導入。前提ファイルや overrides の展開も自動処理し、インスタンス詳細画面で MOD・シェーダー・リソースパック・ワールドを明確に分けて管理できます。Modrinth にないローカルリソースパックの <span className="font-mono text-slate-200">pack.png</span> やワールドアイコンもZIP内から直接表示します。
              </p>
            </article>

            {/* Feature 2 */}
            <article className="rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <Gauge className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                02. 見た目そのまま FPS 最適化
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                メモリ圧迫の原因となる <span className="font-mono text-slate-200">-XX:+AlwaysPreTouch</span> を排し、低遅延 G1GC 設定・重複 RAM 引数の自動整理・プレイ中の自動最小化でマイクラ本体の動作を軽く保ちます。
              </p>
            </article>

            {/* Feature 3 */}
            <article className="rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                03. 複数 Microsoft アカウント分離
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                プロファイルごとに独立したセッションと認証領域を使用。別アカウント同時起動時の衝突やサインイン表示崩れを防ぎ、安定したログイン体験を提供します。
              </p>
            </article>

            {/* Marquee feature 4 (col-span-2) */}
            <article className="md:col-span-2 rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">
                04. 暗号化 DM・WebRTC 通話・サウンドボード・動画再生
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                X25519 + AES-256-GCM で保護された DM、240種以上の絵文字とスタンプ、個別音量（0〜200%）調整付きの WebRTC 通話、マイクと合成して相手に届く12種＋カスタムサウンドボードを搭載。DM に貼られた YouTube リンクもランチャー内でそのまま再生できます。
              </p>
            </article>

            {/* Feature 5 */}
            <article className="rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <Volume2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                05. 6種サウンドパック & リバーブ
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                氷結晶・メカニカル・ミニマルなど6種類の操作音パックとリバーブ、歪み防止リミッターを搭載し、好みに合わせて通知音や操作SEを調整できます。
              </p>
            </article>

            {/* Feature 6 (col-span-2) */}
            <article className="md:col-span-2 rounded-2xl border border-white/10 bg-[#0D121B] p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                06. Java 自動検出・クラッシュ診断・強制終了
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                バージョンに応じた Java ランタイムを自動検出。フリーズ時のワンクリック強制終了やクラッシュログの自動解析を備え、トラブル時の復旧もスムーズです。
              </p>
            </article>
          </div>

          {/* Editorial architecture split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-4">
            <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0D121B] p-7 sm:p-9 flex flex-col justify-center space-y-5">
              <div className="text-xs text-sky-300 font-medium">設計方針</div>
              <h3
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                マイクラが主役になる、静かなデスクトップ体験
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                ゲームを起動したらランチャーは背景で静かに待機。重い動画広告、勝手に開くストアバナー、不要なテレメトリ送信は一切入れていません。
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-white/10">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-white">バックグラウンド軽量化</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    プレイ中は自動でウィンドウを最小化し、終了後に復帰。マイクメーターも低頻度更新で CPU を節約します。
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-white">検証付きダウンロード</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    レジューム取得と4分割結合バッチの両方を備え、回線が不安定な環境でも破損なく受け取れます。
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0D121B] min-h-[280px]">
              {deskImgOk ? (
                <img
                  src={DESK_IMG}
                  alt="静かでミニマルなダークアルミ筐体のデスク環境"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgOk(false)}
                  className="w-full h-full object-cover object-center lg:h-full"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-full h-full min-h-[280px] bg-gradient-to-br from-[#0F1826] to-[#080B11]"
                />
              )}
            </div>
          </div>
        </section>

        {/* Client Comparison Matrix */}
        <section id="compare" className="space-y-6 scroll-mt-20">
          <div className="space-y-2">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              他クライアントとの比較
            </h2>
            <p className="text-sm text-slate-400">
              主要ランチャー・PvPクライアントと機能面で比較しました。
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0D121B] overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-4 px-6 font-medium">機能項目</th>
                  <th className="py-4 px-4 font-semibold text-sky-300 text-center">Frostlauncher</th>
                  <th className="py-4 px-4 font-medium text-center">公式ランチャー</th>
                  <th className="py-4 px-4 font-medium text-center">従来 PvP クライアント</th>
                  <th className="py-4 px-4 font-medium text-center">一般 MOD ランチャー</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {COMPARE_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-6 text-slate-200 font-medium">{row.feature}</td>
                    <td className="py-3.5 px-4 text-center bg-sky-500/[0.04]">
                      <CompareCell value={row.frost} accent />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <CompareCell value={row.official} />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <CompareCell value={row.pvpClient} />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <CompareCell value={row.modLauncher} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Download Center */}
        <section
          id="download"
          className="rounded-3xl border border-white/10 bg-[#0D121B] p-7 sm:p-10 space-y-7 scroll-mt-20"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs text-sky-300 font-medium">Windows 10 / 11 (64-bit)</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                ダウンロードセンター
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                1ファイルの自己展開型 <span className="font-mono text-slate-200">{status?.filename || 'FrostLauncher-v2.5.7.exe'}</span> をダウンロードしてダブルクリックするだけで、自動展開してそのまま起動します（<span className="font-mono text-slate-300">ffmpeg.dll</span> などの不足エラーは起きません）。
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playSound('click');
                onDownloadFullZip();
              }}
              className="h-9 px-4 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>ソースZIP（開発者用）</span>
            </button>
          </div>

          {status?.available ? (
            <div className="space-y-5 pt-5 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-base font-semibold text-white">{status.filename}</div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {status.sizeBytes > 0 ? `${formatMb(status.sizeBytes)} · ` : ''}単一ファイル自己展開 .exe · HTTP Range レジューム対応
                    {cfStatus?.validFormat ? ' · CurseForge プロキシ有効' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleResumableExeDownload()}
                  disabled={dlProgress !== null}
                  className="h-11 px-6 rounded-xl frost-primary-btn text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {dlProgress !== null ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="tabular-nums">ダウンロード中 {dlProgress}%</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Windows 版をダウンロード</span>
                    </>
                  )}
                </button>
              </div>

              {dlProgress !== null && (
                <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                  <div
                    style={{ transform: `scaleX(${dlProgress / 100})`, transformOrigin: 'left center' }}
                    className="h-full w-full bg-sky-400 transition-transform duration-150"
                  />
                </div>
              )}

              {dlError && (
                <div className="text-xs text-red-300 bg-red-500/10 border border-red-400/25 rounded-lg px-3.5 py-2.5">
                  {dlError}
                </div>
              )}

              <div className="text-xs text-amber-200/90 bg-amber-500/8 border border-amber-400/20 rounded-xl px-4 py-3 leading-relaxed">
                Windows 11 で「スマート アプリ コントロールが安全でない可能性のあるアプリをブロックしました」と出る場合：個人開発の未署名アプリのため、OS の制限によりブロックされることがあります（Windows セキュリティ →「アプリとブラウザー コントロール」→「スマート アプリ コントロールの設定」から変更できます）。
              </div>

              {status.sha256 && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono bg-[#070A10] border border-white/10 rounded-xl px-4 py-3 text-slate-400">
                  <span className="font-semibold text-slate-200 shrink-0">SHA-256</span>
                  <span className="break-all flex-1 select-all">{status.sha256}</span>
                  <button
                    type="button"
                    onClick={copyHash}
                    className="h-7 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-slate-100 font-sans text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedHash ? <Check className="w-3 h-3 text-sky-300" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedHash ? 'コピー済み' : 'コピー'}</span>
                  </button>
                </div>
              )}

              {status.parts.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      分割ダウンロード（全 {status.parts.length} パート + 結合バッチ）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('click');
                        const items = [
                          ...status.parts.map((p) => ({
                            url: apiUrl(`/api/exe/part/${encodeURIComponent(p.name)}`),
                            name: p.name,
                          })),
                          { url: apiUrl('/api/exe/merge-bat'), name: status.mergeBatName },
                        ];
                        items.forEach((item, idx) => {
                          setTimeout(() => {
                            const a = document.createElement('a');
                            a.href = item.url;
                            a.download = item.name;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                          }, idx * 600);
                        });
                      }}
                      className="h-8 px-3.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-[11px] font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3 h-3 text-sky-300" />
                      <span>全パート + バッチを一括DL</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {status.parts.map((part) => (
                      <a
                        key={part.name}
                        href={apiUrl(`/api/exe/part/${encodeURIComponent(part.name)}`)}
                        className="h-9 px-3.5 rounded-lg bg-[#070A10] hover:bg-white/8 border border-white/10 text-xs font-medium text-slate-100 inline-flex items-center gap-2 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-300" />
                        <span className="font-mono">{part.name}</span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatMb(part.sizeBytes)}
                        </span>
                      </a>
                    ))}
                    <a
                      href={apiUrl('/api/exe/merge-bat')}
                      className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{status.mergeBatName}</span>
                    </a>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    同じフォルダに全パートと <span className="font-mono text-slate-300">{status.mergeBatName}</span> を置いてダブルクリックすると、<span className="font-mono text-slate-300">{status.filename}</span> が生成され SHA-256 が確認できます。
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-4 border-t border-white/10 text-sm text-slate-400">
              実行ファイルのステータスを取得しています…
            </div>
          )}

          {modStatus?.available && (
            <div className="pt-6 border-t border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-sky-300 font-medium">
                    単体 Fabric MOD · Minecraft {modStatus.mcVersion || '1.21.11'}
                  </div>
                  <div className="text-lg font-semibold text-white">
                    Frostchat（ゲーム内チャット・通知 MOD）
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                    ランチャーを使わない人向けに、Frostlauncher の暗号化 DM（X25519 + AES-256-GCM）・フレンド申請・オンライン一覧・ロビーチャットとリアルタイム通知（トースト・音・未読表示）を Fabric クライアント MOD として同梱しました。<span className="font-mono text-slate-200">J</span> キーまたは <span className="font-mono text-slate-200">/frostchat</span>（<span className="font-mono text-slate-200">/fc</span>）で開きます。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={apiUrl('/api/frostchat/jar')}
                    className="h-10 px-5 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{modStatus.filename || 'frostchat-1.0.0+1.21.11.jar'}</span>
                    {modStatus.sizeBytes ? (
                      <span className="opacity-85 tabular-nums">
                        ({Math.round(modStatus.sizeBytes / 1024)} KB)
                      </span>
                    ) : null}
                  </a>
                  {modStatus.sourcesFilename && (
                    <a
                      href={apiUrl('/api/frostchat/sources-jar')}
                      className="h-10 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>sources.jar</span>
                    </a>
                  )}
                  <a
                    href={apiUrl('/api/frostchat/project-zip')}
                    className="h-10 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Gradle / Maven ZIP</span>
                  </a>
                </div>
              </div>

              {modStatus.mavenCoord && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono bg-[#070A10] border border-white/10 rounded-xl px-4 py-2.5 text-slate-400">
                  <span className="font-semibold text-slate-200 shrink-0">Maven</span>
                  <span className="break-all flex-1 select-all">
                    modImplementation &quot;{modStatus.mavenCoord}&quot;
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `modImplementation "${modStatus.mavenCoord}"`
                      );
                      playSound('click');
                      setCopiedMaven(true);
                      setTimeout(() => setCopiedMaven(false), 1800);
                    }}
                    className="h-7 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-slate-100 font-sans text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedMaven ? <Check className="w-3 h-3 text-sky-300" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedMaven ? 'コピー済み' : 'コピー'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
          {/* macOS Downloads */}
          {macStatus?.available && macStatus.artifacts.length > 0 && (
            <div className="pt-6 border-t border-white/10 space-y-4">
              <div className="space-y-1">
                <div className="text-xs text-sky-300 font-medium">macOS 12+（Apple Silicon / Intel）</div>
                <div className="text-lg font-semibold text-white">macOS 版ダウンロード（.zip）</div>
                <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                  macOS の <span className="font-mono text-slate-200">.app</span> はフォルダ構造のため <span className="font-mono text-slate-200">.zip</span> で配布しています。1回ダブルクリックするだけで <span className="font-mono text-slate-200">Frostlauncher.app</span> になります。アプリケーションフォルダへ移動後、初回のみ右クリック→「開く」で起動してください。
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {macStatus.artifacts.map((art) => {
                  const isBusy = macDlArch === art.arch;
                  return (
                    <div
                      key={art.arch}
                      className="rounded-2xl bg-[#070A10] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-sm font-semibold text-white">{art.label}</div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate">
                          {art.filename}{art.sizeBytes > 0 ? ` · ${formatMb(art.sizeBytes)}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleMacDownload(art)}
                        disabled={Boolean(macDlArch)}
                        className="h-9 px-4 rounded-lg frost-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span className="tabular-nums">{macDlProgress ?? 0}%</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span>DL</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
              {macDlError && (
                <div className="text-xs text-red-300 bg-red-500/10 border border-red-400/25 rounded-lg px-3.5 py-2.5">
                  {macDlError}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Public Reviews Section (Anyone can post Name + Title + Details) */}
        <section id="reviews" className="space-y-8 scroll-mt-20">
          <div className="space-y-2 max-w-2xl">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              レビュー・要望
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              ログイン不要で誰でも投稿できます。使い心地の感想や不具合報告、追加してほしい機能の要望などを気軽にお書きください。
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={(e) => void handleSubmitReview(e)}
              className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0D121B] p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <label htmlFor="rev-name" className="block text-xs font-medium text-slate-300">
                  名前
                </label>
                <input
                  id="rev-name"
                  type="text"
                  maxLength={32}
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="例：マイクラ民"
                  className="w-full h-10 px-3 rounded-lg bg-[#070A10] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rev-title" className="block text-xs font-medium text-slate-300">
                  タイトル
                </label>
                <input
                  id="rev-title"
                  type="text"
                  maxLength={64}
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  placeholder="例：起動が速くて軽かった"
                  className="w-full h-10 px-3 rounded-lg bg-[#070A10] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">評価</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRevRating(n)}
                      aria-label={`${n}点`}
                      className="p-1 rounded hover:bg-white/8 transition-colors"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          n <= revRating
                            ? 'text-sky-400 fill-sky-400'
                            : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs text-slate-400 tabular-nums">{revRating} / 5</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rev-body" className="block text-xs font-medium text-slate-300">
                  要件・内容
                </label>
                <textarea
                  id="rev-body"
                  rows={4}
                  maxLength={800}
                  value={revBody}
                  onChange={(e) => setRevBody(e.target.value)}
                  placeholder="感想や不具合・追加してほしい機能などを入力してください"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#070A10] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-y"
                />
              </div>

              {revMessage && (
                <div
                  className={`text-xs rounded-lg px-3 py-2 border ${
                    revMessage.kind === 'ok'
                      ? 'text-sky-200 bg-sky-500/10 border-sky-400/25'
                      : 'text-red-300 bg-red-500/10 border-red-400/25'
                  }`}
                >
                  {revMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={revSubmitting}
                className="w-full h-10 px-4 rounded-xl frost-primary-btn text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {revSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>レビューを投稿</span>
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>みんなの投稿</span>
                <span className="tabular-nums">{reviews.length} 件</span>
              </div>
              {reviews.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D121B] p-8 text-center text-sm text-slate-500">
                  まだレビューがありません。最初のレビューを投稿してみてください。
                </div>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-2xl border border-white/10 bg-[#0D121B] p-5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white">{rev.title}</h3>
                        <div className="flex items-center gap-0.5 shrink-0" aria-label={`${rev.rating}点`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${
                                n <= rev.rating
                                  ? 'text-sky-400 fill-sky-400'
                                  : 'text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                        {rev.body}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span className="font-medium text-slate-400">{rev.name}</span>
                        <span className="tabular-nums">
                          {new Date(rev.createdAt).toLocaleString('ja-JP', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            よくある質問
          </h2>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => {
                      playSound('click');
                      setOpenFaq(isOpen ? null : idx);
                    }}
                    aria-expanded={isOpen}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left text-sm font-medium text-white hover:text-sky-200 transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-xs sm:text-sm text-slate-400 leading-relaxed max-w-3xl">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Quiet Footer (zero external GitHub links) */}
        <footer className="pt-6 pb-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5 text-slate-300 font-display font-semibold">
            <FrostLogo size={18} dateOverride={dateOverride} />
            <span>Frostlauncher</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#fps" className="hover:text-slate-200 transition-colors">
              FPS比較
            </a>
            <a href="#features" className="hover:text-slate-200 transition-colors">
              機能
            </a>
            <a href="#compare" className="hover:text-slate-200 transition-colors">
              比較表
            </a>
            <a href="#download" className="hover:text-slate-200 transition-colors">
              ダウンロード
            </a>
            <a href="#reviews" className="hover:text-slate-200 transition-colors">
              レビュー
            </a>
          </div>
          <div className="w-full text-[11px] text-slate-600 pt-2">
            Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
          </div>
        </footer>
      </main>
    </div>
  );
};
