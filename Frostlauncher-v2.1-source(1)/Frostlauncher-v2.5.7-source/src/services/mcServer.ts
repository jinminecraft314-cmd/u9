import { apiUrl } from './apiBase';

export interface McServerStatus {
  online: boolean;
  host: string;
  playersOnline: number;
  playersMax: number;
  version: string;
  motd: string;
  icon?: string;
  checkedAt: number;
}

const SAFE_HOST_RE = /^[A-Za-z0-9._-]{1,120}(:\d{1,5})?$/;

export function isValidServerAddress(address: string): boolean {
  return SAFE_HOST_RE.test(address.trim());
}

export async function fetchMcServerStatus(address: string): Promise<McServerStatus> {
  const host = address.trim();
  if (!isValidServerAddress(host)) {
    throw new Error('有効なサーバーアドレス（例: mc.hypixel.net）を入力してください');
  }

  try {
    const res = await fetch(apiUrl(`/api/mc/status?host=${encodeURIComponent(host)}`));
    if (res.ok) {
      return (await res.json()) as McServerStatus;
    }
  } catch {
    // Standalone Electron (file://) fallback directly to public mcsrvstat.us API
  }

  const fallback = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(host)}`);
  if (!fallback.ok) {
    throw new Error('サーバー状態を取得できませんでした');
  }
  const raw = (await fallback.json()) as {
    online?: boolean;
    version?: string;
    players?: { online?: number; max?: number };
    motd?: { clean?: string[] };
    icon?: string;
  };
  return {
    online: Boolean(raw.online),
    host,
    playersOnline: raw.players?.online ?? 0,
    playersMax: raw.players?.max ?? 0,
    version: raw.version || '',
    motd: Array.isArray(raw.motd?.clean) ? raw.motd.clean.join(' ').trim() : '',
    icon:
      typeof raw.icon === 'string' && raw.icon.startsWith('data:image/')
        ? raw.icon
        : undefined,
    checkedAt: Date.now(),
  };
}

export function formatPlaytimeSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}秒`;
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}時間 ${mins}分` : `${hours}時間`;
  }
  return secs > 0 && mins < 10 ? `${mins}分 ${secs}秒` : `${mins}分`;
}

export function formatRelativeTime(ts?: number): string {
  if (!ts) return '未参加';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'たった今';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}時間前`;
  return `${Math.floor(diffSec / 86400)}日前`;
}
