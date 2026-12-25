// Serverless E2EE DM, Friend Request & Online Presence Relay over https://ntfy.sh
// Protocol design:
// - Per-user mailbox topic derived deterministically from Minecraft UUID (frostc1-<sha256[0..16]>)
// - Shared unencrypted online board topic: frostlauncher-online-v1 (1m heartbeat, 2m30s TTL)
// - End-to-End Encryption: X25519 (with ECDH P-256 fallback) + AES-256-GCM (random 12-byte IV)
// - Peer key pinning (keys.properties equivalent) in localStorage to detect impersonation
// - Encrypted image attachments resized to <=1024px PNG on <canvas>, plus encrypted file attachments

import type { OnlinePeer } from '../types/launcher';
import { getFrostDesktop } from './desktopBridge';

export const NTFY_BASE = 'https://ntfy.sh';
export const NTFY_BACKUP_BASE = 'https://ntfy.adminforge.de';
export const RELAY_CANDIDATES = [NTFY_BASE, NTFY_BACKUP_BASE] as const;
export const ONLINE_BOARD_TOPIC = 'frostlauncher-online-v1';
export const ONLINE_TTL_MS = 180 * 1000; // 3 minutes
export const HEARTBEAT_INTERVAL_MS = 90 * 1000; // 1 minute 30 seconds (prevents ntfy.sh 429!)

const IDENTITY_STORAGE_KEY = 'frost-identity-key-v1';
const TRUSTED_KEYS_STORAGE_KEY = 'frost-trusted-keys-v1';
const RELAY_MODE_STORAGE_KEY = 'frost-relay-mode-v1';
const DM_CLEARED_AT_STORAGE_KEY = 'frost-dm-cleared-at-v1';
export const DM_RESET_EPOCH_KEY = 'frost-dm-reset-epoch-v24';

export type RelayMode = 'auto' | 'primary' | 'backup';

const relayCooldownUntil = new Map<string, number>();

export function getRelayMode(): RelayMode {
  try {
    const raw = localStorage.getItem(RELAY_MODE_STORAGE_KEY);
    if (raw === 'primary' || raw === 'backup' || raw === 'auto') return raw;
  } catch {
    // ignore
  }
  return 'auto';
}

export function setRelayMode(mode: RelayMode): void {
  try {
    localStorage.setItem(RELAY_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  relayCooldownUntil.clear();
}

function getOrderedRelays(): string[] {
  const mode = getRelayMode();
  if (mode === 'primary') return [NTFY_BASE];
  if (mode === 'backup') return [NTFY_BACKUP_BASE];
  const now = Date.now();
  const ready = RELAY_CANDIDATES.filter((u) => (relayCooldownUntil.get(u) || 0) <= now);
  const cooling = RELAY_CANDIDATES.filter((u) => (relayCooldownUntil.get(u) || 0) > now);
  return [...ready, ...cooling];
}

export function markRelayStatus(base: string, status: number): void {
  if (status >= 200 && status < 300) {
    relayCooldownUntil.delete(base);
    return;
  }
  if (status === 429) {
    // Respect ntfy.sh 5-minute request window cooldown
    relayCooldownUntil.set(base, Date.now() + 90_000);
  } else if (status === 0 || status >= 500) {
    relayCooldownUntil.set(base, Date.now() + 25_000);
  }
}

export function getActiveRelayBase(): string {
  return getOrderedRelays()[0] || NTFY_BASE;
}

export function getRelayHealthSummary(): { active: string; primaryLimited: boolean } {
  const primaryLimited = (relayCooldownUntil.get(NTFY_BASE) || 0) > Date.now();
  return { active: getActiveRelayBase(), primaryLimited };
}

export function getDmClearedAtMs(): number {
  try {
    const raw = localStorage.getItem(DM_CLEARED_AT_STORAGE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function setDmClearedAtMs(ts: number = Date.now()): void {
  try {
    localStorage.setItem(DM_CLEARED_AT_STORAGE_KEY, String(ts));
  } catch {
    // ignore
  }
}

export function ensureOneTimeDmReset(): boolean {
  try {
    if (localStorage.getItem(DM_RESET_EPOCH_KEY) === 'done') return false;
    localStorage.setItem(DM_RESET_EPOCH_KEY, 'done');
    localStorage.setItem(DM_CLEARED_AT_STORAGE_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export type CryptoAlg = 'X25519' | 'P-256';

export interface IdentityKeyRecord {
  alg: CryptoAlg;
  publicKeyB64: string; // SPKI base64
  privateKeyJwk: JsonWebKey;
  createdAt: string;
}

export interface DecryptedEnvelope {
  v: 1;
  kind: 'dm' | 'dm_img' | 'dm_file';
  senderUuid: string;
  senderName: string;
  senderPubKey: string;
  alg: CryptoAlg;
  ts: number;
  text?: string;
  fileName?: string;
  mimeType?: string;
  fileB64?: string;
  fromInstanceName?: string;
}

export type IncomingRelayEvent =
  | {
      type: 'friend_req';
      id: string;
      senderUuid: string;
      senderName: string;
      senderPubKey: string;
      alg: CryptoAlg;
      gradient?: [string, string];
      ts: number;
    }
  | {
      type: 'friend_accept';
      id: string;
      senderUuid: string;
      senderName: string;
      senderPubKey: string;
      alg: CryptoAlg;
      gradient?: [string, string];
      ts: number;
    }
  | {
      type: 'friend_decline';
      id: string;
      senderUuid: string;
      senderName: string;
      ts: number;
    }
  | {
      type: 'encrypted';
      id: string;
      senderUuid: string;
      senderName: string;
      senderPubKey: string;
      alg: CryptoAlg;
      ivB64: string;
      ctB64: string;
      ts: number;
    }
  | {
      type: 'encrypted_att';
      id: string;
      url: string;
      fileName: string;
      ts: number;
    }
  | {
      type: 'dm_plain';
      id: string;
      channelId: string;
      senderUuid: string;
      senderName: string;
      content: string;
      timestamp: string;
      sticker?: { id: string; name: string; dataUrl: string };
      imageDataUrl?: string;
      imageName?: string;
      shareCard?: Record<string, unknown>;
      ts: number;
    }
  | {
      type: 'dm_test';
      id: string;
      senderUuid: string;
      senderName: string;
      ts: number;
    }
  | {
      type: 'vc_invite';
      id: string;
      roomId: string;
      callerUuid: string;
      callerName: string;
      isGroup?: boolean;
      groupName?: string;
      ts: number;
    }
  | {
      type: 'vc_decline';
      id: string;
      roomId: string;
      senderUuid: string;
      senderName: string;
      ts: number;
    }
  | {
      type: 'vc_cancel';
      id: string;
      roomId: string;
      senderUuid: string;
      senderName: string;
      ts: number;
    }
  | {
      type: 'group_invite';
      id: string;
      groupId: string;
      groupName: string;
      creatorUuid: string;
      creatorName: string;
      members: Array<{ uuid: string; name: string }>;
      ts: number;
    }
  | {
      type: 'group_msg';
      id: string;
      groupId: string;
      groupName?: string;
      senderUuid: string;
      senderName: string;
      content: string;
      timestamp: string;
      sticker?: { id: string; name: string; dataUrl: string };
      imageDataUrl?: string;
      imageName?: string;
      shareCard?: Record<string, unknown>;
      ts: number;
    }
  | {
      type: 'group_leave';
      id: string;
      groupId: string;
      senderUuid: string;
      senderName: string;
      ts: number;
    }
  | {
      type: 'msg_react';
      id: string;
      messageId: string;
      channelId: string;
      groupId?: string;
      emoji: string;
      action: 'add' | 'remove';
      senderUuid: string;
      senderName: string;
      ts: number;
    };

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Deterministic mailbox topic from Minecraft UUID, e.g. frostc1-c4d7a89b1234ef01 */
export async function deriveMailboxTopic(uuid: string): Promise<string> {
  const normalized = uuid.replace(/-/g, '').toLowerCase();
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`frost-mailbox:${normalized}`))
  );
  const hex = Array.from(digest.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `frostc1-${hex}`;
}

let trustedKeysMemoryCache: Record<string, string> | null = null;

/** Load or generate persistent identity keypair (prefers X25519, falls back to ECDH P-256). */
export async function getOrCreateIdentityKey(): Promise<IdentityKeyRecord> {
  const desktop = getFrostDesktop();
  if (desktop?.loadCryptoStore) {
    try {
      const store = await desktop.loadCryptoStore();
      if (store.ok) {
        if (store.trustedKeys) {
          trustedKeysMemoryCache = { ...store.trustedKeys };
        }
        if (
          store.identityKey?.publicKeyB64 &&
          store.identityKey?.privateKeyJwk &&
          store.identityKey?.alg
        ) {
          return store.identityKey;
        }
      }
    } catch {
      // fall through to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as IdentityKeyRecord;
      if (parsed?.publicKeyB64 && parsed?.privateKeyJwk && parsed?.alg) {
        if (desktop?.saveIdentityKey) {
          void desktop.saveIdentityKey(parsed).catch(() => {});
        }
        return parsed;
      }
    }
  } catch {
    // regenerate below
  }

  let alg: CryptoAlg = 'X25519';
  let kp: CryptoKeyPair;
  try {
    kp = (await crypto.subtle.generateKey(
      { name: 'X25519' } as unknown as AlgorithmIdentifier,
      true,
      ['deriveBits']
    )) as CryptoKeyPair;
  } catch {
    alg = 'P-256';
    kp = (await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits']
    )) as CryptoKeyPair;
  }

  const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
  const privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const record: IdentityKeyRecord = {
    alg,
    publicKeyB64: bufToB64(spki),
    privateKeyJwk: privJwk,
    createdAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
  if (desktop?.saveIdentityKey) {
    void desktop.saveIdentityKey(record).catch(() => {});
  }
  return record;
}

async function importPrivateKey(record: IdentityKeyRecord): Promise<CryptoKey> {
  if (record.alg === 'X25519') {
    return crypto.subtle.importKey(
      'jwk',
      record.privateKeyJwk,
      { name: 'X25519' } as unknown as AlgorithmIdentifier,
      false,
      ['deriveBits']
    );
  }
  return crypto.subtle.importKey(
    'jwk',
    record.privateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
}

async function importPeerPublicKey(pubKeyB64: string, alg: CryptoAlg): Promise<CryptoKey> {
  const bytes = b64ToBytes(pubKeyB64);
  if (alg === 'X25519') {
    return crypto.subtle.importKey(
      'spki',
      toArrayBuffer(bytes),
      { name: 'X25519' } as unknown as AlgorithmIdentifier,
      false,
      []
    );
  }
  return crypto.subtle.importKey(
    'spki',
    toArrayBuffer(bytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
}

async function deriveAesKey(
  myIdentity: IdentityKeyRecord,
  peerPubKeyB64: string,
  alg: CryptoAlg
): Promise<CryptoKey> {
  const priv = await importPrivateKey(myIdentity);
  const pub = await importPeerPublicKey(peerPubKeyB64, alg);
  const params =
    alg === 'X25519'
      ? ({ name: 'X25519', public: pub } as unknown as EcdhKeyDeriveParams)
      : ({ name: 'ECDH', public: pub } as EcdhKeyDeriveParams);
  const sharedBits = await crypto.subtle.deriveBits(params, priv, 256);
  const keyMaterial = await crypto.subtle.digest('SHA-256', sharedBits);
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptEnvelope(
  myIdentity: IdentityKeyRecord,
  peerPubKeyB64: string,
  peerAlg: CryptoAlg,
  envelope: DecryptedEnvelope
): Promise<{ ivB64: string; ctB64: string }> {
  const aesKey = await deriveAesKey(myIdentity, peerPubKeyB64, peerAlg);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(envelope));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    plain
  );
  return { ivB64: bufToB64(iv), ctB64: bufToB64(ct) };
}

export async function decryptEnvelope(
  myIdentity: IdentityKeyRecord,
  senderPubKeyB64: string,
  alg: CryptoAlg,
  ivB64: string,
  ctB64: string
): Promise<DecryptedEnvelope> {
  const aesKey = await deriveAesKey(myIdentity, senderPubKeyB64, alg);
  const iv = b64ToBytes(ivB64);
  const ct = b64ToBytes(ctB64);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(ct)
  );
  return JSON.parse(new TextDecoder().decode(plain)) as DecryptedEnvelope;
}

// Peer key pinning (keys.properties equivalent) for anti-spoofing
export function loadTrustedKeys(): Record<string, string> {
  if (trustedKeysMemoryCache) return { ...trustedKeysMemoryCache };
  try {
    const raw = localStorage.getItem(TRUSTED_KEYS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    trustedKeysMemoryCache = { ...parsed };
    return parsed;
  } catch {
    return {};
  }
}

export function pinTrustedKey(uuid: string, pubKeyB64: string): void {
  const keys = loadTrustedKeys();
  keys[uuid.toLowerCase()] = pubKeyB64;
  trustedKeysMemoryCache = { ...keys };
  try {
    localStorage.setItem(TRUSTED_KEYS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // ignore
  }
  const desktop = getFrostDesktop();
  if (desktop?.saveTrustedKeys) {
    void desktop.saveTrustedKeys(keys).catch(() => {});
  }
}

export function checkKeyMismatch(uuid: string, pubKeyB64: string): boolean {
  const keys = loadTrustedKeys();
  const saved = keys[uuid.toLowerCase()];
  if (!saved) return false;
  return saved !== pubKeyB64;
}

/** Resize any image File/Blob/DataURL down to <=1024px PNG for encrypted DM attachment. */
export async function resizeImageToPng1024(
  source: File | Blob | string
): Promise<{ pngBytes: Uint8Array; dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    if (typeof source === 'string') {
      el.src = source;
    } else {
      const url = URL.createObjectURL(source);
      el.onload = () => {
        URL.revokeObjectURL(url);
        resolve(el);
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('画像の読み込みに失敗しました'));
      };
      el.src = url;
    }
  });

  const maxDim = 1024;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvasが利用できません');
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG変換に失敗しました'))), 'image/png');
  });
  const ab = await blob.arrayBuffer();
  const pngBytes = new Uint8Array(ab);
  return {
    pngBytes,
    dataUrl: `data:image/png;base64,${bufToB64(pngBytes)}`,
    width,
    height,
  };
}

export async function fileToBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function bytesToBase64(bytes: Uint8Array): string {
  return bufToB64(bytes);
}

export function base64ToBlobUrl(b64: string, mimeType: string): string {
  const bytes = b64ToBytes(b64);
  const safeMime = mimeType.startsWith('image/')
    ? mimeType
    : 'application/octet-stream';
  return URL.createObjectURL(new Blob([toArrayBuffer(bytes)], { type: safeMime }));
}

function broadcastLocalDm(topic: string, payload: object): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('frost-p2p-dm-v1');
      ch.postMessage({ topic, payload, ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(
      `frost-p2p-dm-evt`,
      JSON.stringify({ topic, payload, nonce: Math.random().toString(36).slice(2), ts: Date.now() })
    );
  } catch {
    // ignore
  }
}

export async function publishRawToRelay(
  topic: string,
  bodyStr: string
): Promise<boolean> {
  const desktop = getFrostDesktop();
  const relays = getOrderedRelays();
  for (const base of relays) {
    if (desktop?.ntfyPublish) {
      try {
        const r = await desktop.ntfyPublish({ base, topic, body: bodyStr });
        markRelayStatus(base, r.status || (r.ok ? 200 : 0));
        if (r.ok) return true;
        continue;
      } catch {
        markRelayStatus(base, 0);
        continue;
      }
    }
    try {
      const res = await fetch(`${base}/${encodeURIComponent(topic)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        body: bodyStr,
        signal: AbortSignal.timeout(5500),
      });
      markRelayStatus(base, res.status);
      if (res.ok) return true;
    } catch {
      markRelayStatus(base, 0);
    }
  }
  return false;
}

export async function publishToNtfy(
  topic: string,
  payload: object
): Promise<boolean> {
  // Always deliver instantaneously via zero-server local P2P bus first (multi-window / multi-tab!)
  broadcastLocalDm(topic, payload);
  const bodyStr = JSON.stringify(payload);
  return publishRawToRelay(topic, bodyStr);
}

/** Upload an encrypted packet (e.g. <=1024px PNG image envelope) as an ntfy.sh binary attachment. */
export async function publishEncryptedAttachment(
  topic: string,
  payload: object,
  filename = 'image.frost.enc'
): Promise<boolean> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const b64 = bufToB64(bytes);
  const desktop = getFrostDesktop();
  if (desktop?.ntfyPublish) {
    try {
      const r = await desktop.ntfyPublish({
        topic,
        body: b64,
        filename,
        isBinaryBase64: true,
      });
      return r.ok;
    } catch {
      return false;
    }
  }
  try {
    const res = await fetch(`${NTFY_BASE}/${encodeURIComponent(topic)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        Filename: filename,
      },
      body: bytes,
      signal: AbortSignal.timeout(12000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Download an encrypted attachment uploaded via ntfy.sh or backup relay. */
export async function fetchEncryptedAttachmentJson(url: string): Promise<Record<string, unknown> | null> {
  if (
    !url.startsWith('https://ntfy.sh/file/') &&
    !url.startsWith('https://ntfy.adminforge.de/file/')
  ) {
    return null;
  }
  const desktop = getFrostDesktop();
  if (desktop?.ntfyFetchFile) {
    try {
      const r = await desktop.ntfyFetchFile(url);
      if (!r.ok || !r.base64) return null;
      const bytes = b64ToBytes(r.base64);
      return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function publishHeartbeat(params: {
  uuid: string;
  name: string;
  identity: IdentityKeyRecord;
  gradient?: [string, string];
  serverName?: string;
}): Promise<boolean> {
  const body = {
    t: 'hb',
    uuid: params.uuid,
    name: params.name,
    pubKey: params.identity.publicKeyB64,
    alg: params.identity.alg,
    gradient: params.gradient || ['#38BDF8', '#2563EB'],
    server: params.serverName || undefined,
    ts: Date.now(),
  };
  return publishToNtfy(ONLINE_BOARD_TOPIC, body);
}

async function pollTopicText(topic: string, since: string): Promise<string[]> {
  const results: string[] = [];
  const desktop = getFrostDesktop();
  const mode = getRelayMode();
  const bases = mode === 'auto' ? [getActiveRelayBase()] : getOrderedRelays();
  const tryBases =
    mode === 'auto' && !bases.includes(NTFY_BACKUP_BASE)
      ? [...bases, NTFY_BACKUP_BASE]
      : bases;

  for (const base of tryBases) {
    if (desktop?.ntfyPoll) {
      try {
        const r = await desktop.ntfyPoll({ base, topic, since });
        markRelayStatus(base, r.status || (r.ok ? 200 : 0));
        if (r.ok) {
          results.push(r.text || '');
          if (mode !== 'auto' || results.length > 0) break;
        }
        continue;
      } catch {
        markRelayStatus(base, 0);
        continue;
      }
    }
    try {
      const res = await fetch(
        `${base}/${encodeURIComponent(topic)}/json?poll=1&since=${encodeURIComponent(since)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      markRelayStatus(base, res.status);
      if (res.ok) {
        results.push(await res.text());
        break;
      }
    } catch {
      markRelayStatus(base, 0);
    }
  }
  return results;
}

export async function fetchOnlinePeers(): Promise<OnlinePeer[]> {
  try {
    const texts = await pollTopicText(ONLINE_BOARD_TOPIC, '3m');
    const byUuid = new Map<string, OnlinePeer>();
    const cutoff = Date.now() - ONLINE_TTL_MS;
    for (const text of texts) {
      for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const wrapper = JSON.parse(trimmed) as { event?: string; message?: string; time?: number };
          if (wrapper.event !== 'message' || !wrapper.message) continue;
          const data = JSON.parse(wrapper.message) as {
            t?: string;
            uuid?: string;
            name?: string;
            pubKey?: string;
            alg?: CryptoAlg;
            gradient?: [string, string];
            server?: string;
            ts?: number;
          };
          if (data.t !== 'hb' || !data.uuid || !data.name || !data.pubKey) continue;
          const seen = typeof data.ts === 'number' ? data.ts : (wrapper.time || 0) * 1000;
          if (seen < cutoff) continue;
          const existing = byUuid.get(data.uuid.toLowerCase());
          if (!existing || seen >= existing.lastSeenMs) {
            byUuid.set(data.uuid.toLowerCase(), {
              uuid: data.uuid,
              name: data.name,
              pubKey: data.pubKey,
              alg: data.alg === 'P-256' ? 'P-256' : 'X25519',
              gradient: data.gradient,
              server: data.server,
              lastSeenMs: seen,
            });
          }
        } catch {
          // skip malformed line
        }
      }
    }
    return Array.from(byUuid.values()).sort((a, b) => b.lastSeenMs - a.lastSeenMs);
  } catch {
    return [];
  }
}

export async function pollMailbox(
  topic: string,
  since = '2h'
): Promise<IncomingRelayEvent[]> {
  try {
    const texts = await pollTopicText(topic, since);
    const clearedAt = getDmClearedAtMs();
    const events: IncomingRelayEvent[] = [];
    const seen = new Set<string>();
    for (const text of texts) {
      for (const line of text.split('\n')) {
        const parsed = parseNtfyLine(line);
        if (!parsed) continue;
        if (seen.has(parsed.id)) continue;
        if (
          clearedAt > 0 &&
          (parsed.ts || 0) > 0 &&
          (parsed.ts || 0) < clearedAt &&
          (parsed.type === 'dm_plain' ||
            parsed.type === 'encrypted' ||
            parsed.type === 'encrypted_att' ||
            parsed.type === 'group_msg' ||
            parsed.type === 'msg_react')
        ) {
          continue;
        }
        seen.add(parsed.id);
        events.push(parsed);
      }
    }
    return events;
  } catch {
    return [];
  }
}

export function subscribeRelayRaw(
  topic: string,
  since: string,
  onRawLine: (line: string) => void
): () => void {
  const cleanups: Array<() => void> = [];
  const desktop = getFrostDesktop();
  const mode = getRelayMode();
  const subscribeBases =
    mode === 'primary'
      ? [NTFY_BASE]
      : mode === 'backup'
      ? [NTFY_BACKUP_BASE]
      : [NTFY_BASE, NTFY_BACKUP_BASE];

  for (const base of subscribeBases) {
    if (desktop?.ntfySubscribe && desktop?.onNtfyEvent) {
      const subId = `rl-${base.includes('adminforge') ? 'bk' : 'pr'}-${topic}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const offEvent = desktop.onNtfyEvent((msg) => {
        if (msg.subId !== subId) return;
        onRawLine(msg.data);
      });
      void desktop.ntfySubscribe({ base, subId, topic, since });
      cleanups.push(() => {
        offEvent();
        if (desktop.ntfyUnsubscribe) void desktop.ntfyUnsubscribe(subId);
      });
      continue;
    }

    let es: EventSource | null = null;
    try {
      es = new EventSource(`${base}/${encodeURIComponent(topic)}/sse?since=${encodeURIComponent(since)}`);
      es.onmessage = (e) => onRawLine(e.data);
      es.onerror = () => {
        markRelayStatus(base, 0);
      };
      cleanups.push(() => es?.close());
    } catch {
      // ignore SSE unsupported error
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}

export function parseNtfyLine(line: string): IncomingRelayEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const wrapper = JSON.parse(trimmed) as {
      id?: string;
      event?: string;
      message?: string;
      time?: number;
      attachment?: { name?: string; url?: string };
    };
    if (wrapper.event !== 'message') return null;

    if (
      wrapper.attachment?.url &&
      (wrapper.attachment.url.startsWith('https://ntfy.sh/file/') ||
        wrapper.attachment.url.startsWith('https://ntfy.adminforge.de/file/'))
    ) {
      const id = wrapper.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        type: 'encrypted_att',
        id,
        url: wrapper.attachment.url,
        fileName: wrapper.attachment.name || 'image.frost.enc',
        ts: (wrapper.time || Math.floor(Date.now() / 1000)) * 1000,
      };
    }

    if (!wrapper.message) return null;
    const data = JSON.parse(wrapper.message) as Partial<IncomingRelayEvent> & { id?: string };
    if (!data?.type) return null;
    const id = data.id || wrapper.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (
      data.type === 'friend_req' ||
      data.type === 'friend_accept' ||
      data.type === 'friend_decline' ||
      data.type === 'encrypted' ||
      data.type === 'dm_plain' ||
      data.type === 'dm_test' ||
      data.type === 'vc_invite' ||
      data.type === 'vc_decline' ||
      data.type === 'vc_cancel' ||
      data.type === 'group_invite' ||
      data.type === 'group_msg' ||
      data.type === 'group_leave' ||
      data.type === 'msg_react'
    ) {
      return { ...data, id } as IncomingRelayEvent;
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeMailbox(
  topic: string,
  onEvent: (ev: IncomingRelayEvent) => void
): () => void {
  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('frost-p2p-dm-v1');
      bc.onmessage = (e) => {
        const data = e.data as { topic?: string; payload?: IncomingRelayEvent };
        if (data?.topic === topic && data.payload && data.payload.type) {
          onEvent(data.payload);
        }
      };
    }
  } catch {
    bc = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== 'frost-p2p-dm-evt' || !e.newValue) return;
    try {
      const data = JSON.parse(e.newValue) as { topic?: string; payload?: IncomingRelayEvent };
      if (data?.topic === topic && data.payload && data.payload.type) {
        onEvent(data.payload);
      }
    } catch {
      // ignore
    }
  };
  window.addEventListener('storage', onStorage);

  const unsubRelay = subscribeRelayRaw(topic, '10m', (raw) => {
    const ev = parseNtfyLine(raw);
    if (!ev) return;
    const clearedAt = getDmClearedAtMs();
    if (
      clearedAt > 0 &&
      (ev.ts || 0) > 0 &&
      (ev.ts || 0) < clearedAt &&
      (ev.type === 'dm_plain' ||
        ev.type === 'encrypted' ||
        ev.type === 'encrypted_att' ||
        ev.type === 'group_msg' ||
        ev.type === 'msg_react')
    ) {
      return;
    }
    onEvent(ev);
  });

  return () => {
    if (bc) bc.close();
    window.removeEventListener('storage', onStorage);
    unsubRelay();
  };
}

// --- Shared Room Chat Relay (lobby, multi, custom rooms) ---
export const ROOM_CHAT_PREFIX = 'frostlauncher-room-';

export interface IncomingRoomMessage {
  id: string;
  roomId: string;
  senderUuid: string;
  senderName: string;
  content: string;
  inviteInstanceName?: string;
  ts: number;
}

export function roomChatTopic(roomId: string): string {
  const safe = roomId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 48);
  return `${ROOM_CHAT_PREFIX}${safe}-v1`;
}

export async function publishRoomMessage(
  roomId: string,
  payload: IncomingRoomMessage
): Promise<boolean> {
  return publishToNtfy(roomChatTopic(roomId), {
    t: 'room_msg',
    ...payload,
  });
}

function parseRoomLine(line: string, fallbackRoomId: string): IncomingRoomMessage | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const wrapper = JSON.parse(trimmed) as { id?: string; event?: string; message?: string; time?: number };
    if (wrapper.event !== 'message' || !wrapper.message) return null;
    const data = JSON.parse(wrapper.message) as Partial<IncomingRoomMessage> & { t?: string };
    if (data.t !== 'room_msg' || !data.senderName || !data.content) return null;
    return {
      id: data.id || wrapper.id || `rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: data.roomId || fallbackRoomId,
      senderUuid: data.senderUuid || '',
      senderName: data.senderName,
      content: data.content,
      inviteInstanceName: data.inviteInstanceName,
      ts: typeof data.ts === 'number' ? data.ts : (wrapper.time || 0) * 1000,
    };
  } catch {
    return null;
  }
}

export async function pollRoomMessages(
  roomId: string,
  since = '12h'
): Promise<IncomingRoomMessage[]> {
  try {
    const texts = await pollTopicText(roomChatTopic(roomId), since);
    const out: IncomingRoomMessage[] = [];
    const seen = new Set<string>();
    for (const text of texts) {
      for (const line of text.split('\n')) {
        const parsed = parseRoomLine(line, roomId);
        if (parsed && !seen.has(parsed.id)) {
          seen.add(parsed.id);
          out.push(parsed);
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function subscribeRoomMessages(
  roomId: string,
  onMessage: (msg: IncomingRoomMessage) => void
): () => void {
  return subscribeRelayRaw(roomChatTopic(roomId), '2m', (raw) => {
    const msg = parseRoomLine(raw, roomId);
    if (msg) onMessage(msg);
  });
}

