// Mojang profile + full Minecraft version manifest helpers via server proxy & Electron IPC.
import { apiUrl } from './apiBase';
import { getFrostDesktop } from './desktopBridge';

export interface MojangProfile {
  name: string;
  uuid: string;
  rawId: string;
  avatarUrl: string;
  bodyUrl: string;
  skinUrl: string;
  skinProxyUrl?: string;
  skinDataUrl?: string;
  skinModel?: 'classic' | 'slim';
  capeUrl?: string;
  capeProxyUrl?: string;
  capeDataUrl?: string;
  capeName?: string;
  availableCapes?: Array<{ name: string; url: string; dataUrl?: string; source?: 'mojang' | 'optifine' }>;
}

export interface MinecraftVersionItem {
  id: string;
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha' | string;
  releaseTime: string;
}

export interface MinecraftVersionManifest {
  latest: { release: string; snapshot: string };
  versions: MinecraftVersionItem[];
}

export async function lookupMojangProfile(mcid: string): Promise<MojangProfile> {
  const clean = mcid.trim();

  // In Electron desktop app, fetch directly via Node.js IPC (zero CORS, includes real Mojang/OptiFine capes!)
  const desktop = getFrostDesktop();
  if (desktop && typeof desktop.fetchSkin === 'function') {
    try {
      const ipc = await desktop.fetchSkin(clean);
      if (ipc.ok && ipc.name && ipc.uuid) {
        return {
          name: ipc.name,
          uuid: ipc.uuid,
          rawId: ipc.uuid.replace(/-/g, ''),
          avatarUrl: `https://mc-heads.net/avatar/${encodeURIComponent(ipc.name)}/64`,
          bodyUrl: `https://mc-heads.net/body/${encodeURIComponent(ipc.name)}/180`,
          skinUrl: ipc.skinDataUrl || `https://mc-heads.net/skin/${encodeURIComponent(ipc.name)}`,
          skinProxyUrl: ipc.skinDataUrl,
          skinDataUrl: ipc.skinDataUrl,
          skinModel: ipc.skinModel || 'classic',
          capeUrl: ipc.capeDataUrl,
          capeDataUrl: ipc.capeDataUrl,
          capeName: ipc.capeName,
          availableCapes: ipc.availableCapes,
        };
      }
    } catch {
      // Fall through to HTTP lookup
    }
  }

  try {
    const res = await fetch(apiUrl(`/api/mojang/profile/${encodeURIComponent(clean)}`));
    if (res.ok) {
      const data = (await res.json()) as MojangProfile;
      return {
        ...data,
        skinProxyUrl: data.skinProxyUrl?.startsWith('/') ? apiUrl(data.skinProxyUrl) : data.skinProxyUrl,
        capeProxyUrl: data.capeProxyUrl?.startsWith('/') ? apiUrl(data.capeProxyUrl) : data.capeProxyUrl,
      };
    }
    if (res.status === 404) {
      throw new Error('MCIDが見つかりませんでした');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'MCIDが見つかりませんでした') {
      throw err;
    }
  }

  const fbRes = await fetch(
    `https://playerdb.co/api/player/minecraft/${encodeURIComponent(clean)}`
  );
  if (!fbRes.ok) {
    throw new Error('MCIDが見つかりませんでした');
  }
  const json = (await fbRes.json()) as {
    success?: boolean;
    data?: { player?: { username?: string; id?: string; raw_id?: string } };
  };
  const player = json.data?.player;
  if (!json.success || !player?.username || !player?.id) {
    throw new Error('MCIDが見つかりませんでした');
  }
  return {
    name: player.username,
    uuid: player.id,
    rawId: player.raw_id || player.id.replace(/-/g, ''),
    avatarUrl: `https://mc-heads.net/avatar/${encodeURIComponent(player.username)}/64`,
    bodyUrl: `https://mc-heads.net/body/${encodeURIComponent(player.username)}/180`,
    skinUrl: `https://mc-heads.net/skin/${encodeURIComponent(player.username)}`,
  };
}

// Deterministic offline v3-like UUID fallback when logging in offline or API is unreachable
export async function deriveOfflineUuid(username: string): Promise<string> {
  const data = new TextEncoder().encode(`OfflinePlayer:${username.toLowerCase()}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const hex = Array.from(hash.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-3${hex.slice(13, 16)}-${((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0')}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

let cachedManifest: MinecraftVersionManifest | null = null;

// Comprehensive fallback release list in case upstream manifest is unreachable
const FALLBACK_VERSIONS: MinecraftVersionItem[] = [
  '26.4.1', '26.4', '26.3', '26.2', '26.1.2', '26.1.1', '26.1',
  '1.21.11', '1.21.10', '1.21.9', '1.21.8', '1.21.7', '1.21.6',
  '1.21.5', '1.21.4', '1.21.3', '1.21.2', '1.21.1', '1.21',
  '1.20.6', '1.20.5', '1.20.4', '1.20.3', '1.20.2', '1.20.1', '1.20',
  '1.19.4', '1.19.3', '1.19.2', '1.19.1', '1.19',
  '1.18.2', '1.18.1', '1.18',
  '1.17.1', '1.17',
  '1.16.5', '1.16.4', '1.16.3', '1.16.2', '1.16.1', '1.16',
  '1.15.2', '1.15.1', '1.15',
  '1.14.4', '1.14.3', '1.14.2', '1.14.1', '1.14',
  '1.13.2', '1.13.1', '1.13',
  '1.12.2', '1.12.1', '1.12',
  '1.11.2', '1.11',
  '1.10.2', '1.10',
  '1.9.4', '1.9.2', '1.9',
  '1.8.9', '1.8.8', '1.8',
  '1.7.10', '1.7.2', '1.6.4', '1.5.2', '1.4.7', '1.2.5', '1.0',
].map((id) => ({ id, type: 'release', releaseTime: '' }));

export async function fetchAllMinecraftVersions(): Promise<MinecraftVersionManifest> {
  if (cachedManifest) return cachedManifest;
  try {
    const res = await fetch(apiUrl('/api/mojang/versions'));
    if (!res.ok) throw new Error('proxy failed');
    const data = (await res.json()) as MinecraftVersionManifest;
    if (Array.isArray(data.versions) && data.versions.length > 0) {
      cachedManifest = data;
      return data;
    }
  } catch {
    // Try direct Mojang manifest as fallback
    try {
      const res = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
      if (res.ok) {
        const raw = (await res.json()) as MinecraftVersionManifest;
        if (Array.isArray(raw.versions) && raw.versions.length > 0) {
          cachedManifest = raw;
          return raw;
        }
      }
    } catch {
      // ignore
    }
  }
  return {
    latest: { release: '26.4.1', snapshot: '26.4.1' },
    versions: FALLBACK_VERSIONS,
  };
}
