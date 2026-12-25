// Zero-server P2P WebRTC Voice Chat engine for Frostlauncher.
// Uses:
//   1. Electron native Node HTTPS ntfy.sh signaling (bypasses file:// Origin: null 40399 block!)
//   2. Instant local BroadcastChannel + localStorage signaling (0ms same-PC multi-window calls)
//   3. Optional manual SDP Invite Code (FROSTVC:...) fallback
// Features:
//   - Short hashed ntfy.sh topics (<= 28 chars, fixes DM VC failing past 64-char limit!)
//   - Live VAD speaking indicator (green ring glow)
//   - Mid-call mic switching, mic mute, speaker deafen, sink selection
//   - Per-user volume control (0%–200% boost via Web Audio GainNode + sink switching)
//   - Real-time custom soundboard mixing directly into WebRTC outgoing audio + cue toast

import type { VcParticipant } from '../types/launcher';
import { getFrostDesktop } from './desktopBridge';
import { playSoundboardPresetInto, type SoundboardPresetId } from './sounds';

// Dedicated VC relay endpoints (completely isolated from DM mailbox / ntfyDm.ts)
const VC_RELAYS = ['https://ntfy.sh', 'https://ntfy.adminforge.de'] as const;

function vcBytesToB64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function vcB64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function vcPublishRaw(topic: string, bodyStr: string): Promise<boolean> {
  const desktop = getFrostDesktop();
  const isLarge = bodyStr.length > 3600;
  const filename = 'vc-sig.json';

  for (const base of VC_RELAYS) {
    if (desktop?.ntfyPublish) {
      try {
        if (isLarge) {
          const b64 = vcBytesToB64(new TextEncoder().encode(bodyStr));
          const r = await desktop.ntfyPublish({
            base,
            topic,
            body: b64,
            filename,
            isBinaryBase64: true,
          });
          if (r.ok) return true;
        } else {
          const r = await desktop.ntfyPublish({ base, topic, body: bodyStr });
          if (r.ok) return true;
        }
        continue;
      } catch {
        continue;
      }
    }
    try {
      const res = isLarge
        ? await fetch(`${base}/${encodeURIComponent(topic)}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/octet-stream',
              Filename: filename,
            },
            body: new TextEncoder().encode(bodyStr),
            signal: AbortSignal.timeout(8000),
          })
        : await fetch(`${base}/${encodeURIComponent(topic)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            body: bodyStr,
            signal: AbortSignal.timeout(5500),
          });
      if (res.ok) return true;
    } catch {
      // try backup relay
    }
  }
  return false;
}

async function vcFetchAttachmentJson(url: string): Promise<unknown | null> {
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
      return JSON.parse(new TextDecoder().decode(vcB64ToBytes(r.base64)));
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return JSON.parse(await res.text());
  } catch {
    return null;
  }
}

async function vcPollTopicText(topic: string, since: string): Promise<string[]> {
  const results: string[] = [];
  const desktop = getFrostDesktop();
  for (const base of VC_RELAYS) {
    if (desktop?.ntfyPoll) {
      try {
        const r = await desktop.ntfyPoll({ base, topic, since });
        if (r.ok && r.text) results.push(r.text);
      } catch {
        // ignore single relay failure
      }
      continue;
    }
    try {
      const res = await fetch(
        `${base}/${encodeURIComponent(topic)}/json?poll=1&since=${encodeURIComponent(since)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (res.ok) results.push(await res.text());
    } catch {
      // ignore single relay failure
    }
  }
  return results;
}

function vcSubscribeTopic(
  topic: string,
  since: string,
  onRawLine: (line: string) => void
): () => void {
  const cleanups: Array<() => void> = [];
  const desktop = getFrostDesktop();

  for (const base of VC_RELAYS) {
    if (desktop?.ntfySubscribe && desktop?.onNtfyEvent) {
      const subId = `vc-${base.includes('adminforge') ? 'bk' : 'pr'}-${topic}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    { urls: 'stun:stun.relay.metered.ca:80' },
  ],
  iceCandidatePoolSize: 4,
};

interface SignalMsg {
  t: 'join' | 'ping' | 'leave' | 'mute' | 'offer' | 'answer' | 'ice' | 'sb_play' | 'screen_stop';
  sigId?: string;
  roomId?: string;
  peerId: string;
  targetPeerId?: string;
  uuid?: string;
  name?: string;
  muted?: boolean;
  deafened?: boolean;
  soundName?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  ts: number;
}

interface VadHandle {
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode;
  data: Uint8Array<ArrayBuffer>;
}

interface PeerAudioPipeline {
  source: MediaStreamAudioSourceNode;
  gainNode: GainNode;
}

interface PeerEntry {
  peerId: string;
  uuid: string;
  name: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  connectionState: 'connecting' | 'connected' | 'disconnected' | 'failed';
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  remoteStream: MediaStream | null;
  remoteScreenStream: MediaStream | null;
  screenSender: RTCRtpSender | null;
  audioPipeline: PeerAudioPipeline | null;
  vad: VadHandle | null;
  lastSeenMs: number;
  makingOffer: boolean;
  lastOfferSentAt: number;
  pendingIce: RTCIceCandidateInit[];
}

/**
 * Compact bundled SDP ICE candidates so inline JSON fits comfortably under ntfy.sh's 4KB body limit.
 * Also tunes Opus fmtp (usedtx=0 prevents cutting off quiet voice tails; useinbandfec=1 smooths packet loss).
 */
function compactSdp(sdp: string): string {
  const lines = sdp.split(/\r?\n/);
  const out: string[] = [];
  let hostV4Count = 0;
  let hostV6Count = 0;
  let opusPt: string | null = null;

  for (const line of lines) {
    const rtpmapMatch = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
    if (rtpmapMatch) opusPt = rtpmapMatch[1];

    if (line.startsWith('a=candidate:')) {
      const lower = line.toLowerCase();
      if (lower.includes(' tcp ')) continue;
      if (lower.includes(' typ relay')) {
        out.push(line);
      } else if (lower.includes(' typ srflx')) {
        out.push(line);
      } else if (lower.includes(' typ host')) {
        const parts = line.split(/\s+/);
        const addr = parts[4] || '';
        const isV6 = addr.includes(':');
        if (isV6) {
          if (hostV6Count < 1 && !addr.toLowerCase().startsWith('fe80:')) {
            hostV6Count++;
            out.push(line);
          }
        } else if (hostV4Count < 4) {
          hostV4Count++;
          out.push(line);
        }
      } else {
        out.push(line);
      }
      continue;
    }

    if (opusPt && line.startsWith(`a=fmtp:${opusPt} `)) {
      let updated = line;
      if (!updated.includes('usedtx=')) updated += ';usedtx=0';
      else updated = updated.replace(/usedtx=\d+/, 'usedtx=0');
      if (!updated.includes('useinbandfec=')) updated += ';useinbandfec=1';
      else updated = updated.replace(/useinbandfec=\d+/, 'useinbandfec=1');
      if (!updated.includes('stereo=')) updated += ';stereo=0';
      else updated = updated.replace(/stereo=\d+/, 'stereo=0');
      if (!updated.includes('minptime=')) updated += ';minptime=10';
      if (!updated.includes('maxaveragebitrate=')) updated += ';maxaveragebitrate=64000';
      else updated = updated.replace(/maxaveragebitrate=\d+/, 'maxaveragebitrate=64000');
      out.push(updated);
      continue;
    }

    out.push(line);
  }
  return out.join('\r\n');
}

function makeSigId(): string {
  return `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Deterministic short ntfy.sh topic (always 26 chars, well under ntfy.sh's 64-char limit).
 * Fixes DM VC where `dm:<uuid1>__<uuid2>` previously exceeded 64 characters and failed!
 */
export function vcSignalTopic(roomId: string): string {
  const input = roomId.trim().toLowerCase();
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `frost-vc-${hex1}${hex2}-v3`;
}

function encodeInviteToken(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `FROSTVC:${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

function decodeInviteToken<T>(token: string): T | null {
  try {
    const clean = token.trim().replace(/^FROSTVC:/i, '');
    const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((clean.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export interface RtcVcSessionOptions {
  roomId: string;
  localStream: MediaStream;
  uuid: string;
  name: string;
  muted: boolean;
  deafened: boolean;
  speakerDeviceId?: string;
  initialPeerVolumes?: Record<string, number>;
  /** True for caller (deterministically initiates bundled Offer), false for callee. */
  preferOffer?: boolean;
  onParticipants: (list: VcParticipant[]) => void;
  onError: (msg: string) => void;
  onSoundboardPlayed?: (senderName: string, soundName: string) => void;
  onMicLevel?: (level: number) => void;
  onLocalScreenStream?: (stream: MediaStream | null) => void;
  onRemoteScreenStream?: (peerId: string, name: string, stream: MediaStream | null) => void;
}

export class RtcVcSession {
  readonly roomId: string;
  readonly topic: string;
  readonly peerId: string;

  private localStream: MediaStream;
  private outgoingStream: MediaStream;
  private localScreenStream: MediaStream | null = null;
  private localScreenMaxBitrate = 2_500_000;
  private outgoingDest: MediaStreamAudioDestinationNode | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micGainNode: GainNode | null = null;
  private mixerKeepAliveGain: GainNode | null = null;
  private mixerActive = false;
  private resumeHandler: (() => void) | null = null;

  private uuid: string;
  private name: string;
  private muted: boolean;
  private deafened: boolean;
  private selfSpeaking = false;
  private speakerDeviceId?: string;
  private peerVolumes = new Map<string, number>();
  private preferOffer: boolean;
  private seenSignalIds = new Set<string>();
  private onParticipants: (list: VcParticipant[]) => void;
  private onError: (msg: string) => void;
  private onSoundboardPlayed?: (senderName: string, soundName: string) => void;
  private onMicLevel?: (level: number) => void;
  private onLocalScreenStream?: (stream: MediaStream | null) => void;
  private onRemoteScreenStream?: (peerId: string, name: string, stream: MediaStream | null) => void;
  private sbRevertTimer: number | null = null;

  private peers = new Map<string, PeerEntry>();
  private bc: BroadcastChannel | null = null;
  private storageHandler: ((e: StorageEvent) => void) | null = null;
  private unsubRelay: (() => void) | null = null;
  private pingTimer: number | null = null;
  private localPingTimer: number | null = null;
  private pollTimer: number | null = null;
  private pruneTimer: number | null = null;
  private vadTimer: number | null = null;
  private lastRemotePingAt = 0;
  private lastPollAt = 0;
  private audioCtx: AudioContext | null = null;
  private localVad: VadHandle | null = null;
  private audioContainer: HTMLDivElement | null = null;
  private closed = false;
  private manualPc: RTCPeerConnection | null = null;

  constructor(opts: RtcVcSessionOptions) {
    this.roomId = opts.roomId;
    this.topic = vcSignalTopic(opts.roomId);
    this.peerId = `vc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.localStream = opts.localStream;
    this.outgoingStream = opts.localStream;
    this.uuid = opts.uuid;
    this.name = opts.name;
    this.muted = opts.muted;
    this.deafened = opts.deafened;
    this.speakerDeviceId = opts.speakerDeviceId;
    this.preferOffer = Boolean(opts.preferOffer);
    this.onParticipants = opts.onParticipants;
    this.onError = opts.onError;
    this.onSoundboardPlayed = opts.onSoundboardPlayed;
    this.onMicLevel = opts.onMicLevel;
    this.onLocalScreenStream = opts.onLocalScreenStream;
    this.onRemoteScreenStream = opts.onRemoteScreenStream;

    if (opts.initialPeerVolumes) {
      for (const [k, v] of Object.entries(opts.initialPeerVolumes)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          this.peerVolumes.set(k.toLowerCase(), Math.max(0, Math.min(2, v)));
        }
      }
    }
  }

  private handleRawRelayLine(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const wrapper = JSON.parse(trimmed) as {
        event?: string;
        message?: string;
        attachment?: { url?: string };
      };
      if (wrapper.event && wrapper.event !== 'message') return;
      if (wrapper.attachment?.url) {
        void vcFetchAttachmentJson(wrapper.attachment.url).then((fetched) => {
          if (fetched && typeof fetched === 'object') {
            void this.handleSignal(fetched as SignalMsg);
          }
        });
        return;
      }
      if (!wrapper.message) return;
      const msg = JSON.parse(wrapper.message) as SignalMsg;
      void this.handleSignal(msg);
    } catch {
      // ignore malformed line
    }
  }

  private getAudioCtx(): AudioContext | null {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    }
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.audioCtx = new Ctor({ latencyHint: 'interactive' });
      this.audioCtx.addEventListener('statechange', () => {
        if (this.audioCtx?.state === 'running' && !this.closed && this.mixerActive) {
          this.switchSendersToTrack(this.outgoingDest?.stream.getAudioTracks()[0] || null);
        }
      });
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private switchSendersToTrack(track: MediaStreamTrack | null): void {
    if (!track) return;
    for (const entry of this.peers.values()) {
      const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender && sender.track !== track) {
        void sender.replaceTrack(track).catch(() => {});
      }
    }
  }

  private engageSoundboardMixer(holdMs: number): void {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.outgoingDest || ctx.state !== 'running') return;
    const mixedTrack = this.outgoingDest.stream.getAudioTracks()[0];
    if (!mixedTrack) return;
    mixedTrack.enabled = true;
    this.mixerActive = true;
    this.outgoingStream = this.outgoingDest.stream;
    this.switchSendersToTrack(mixedTrack);
    this.syncMicGain();

    if (this.sbRevertTimer) clearTimeout(this.sbRevertTimer);
    this.sbRevertTimer = window.setTimeout(() => {
      if (this.closed) return;
      this.mixerActive = false;
      this.outgoingStream = this.localStream;
      const rawTrack = this.localStream.getAudioTracks()[0] || null;
      if (rawTrack) rawTrack.enabled = !this.muted && !this.deafened;
      this.switchSendersToTrack(rawTrack);
      this.sbRevertTimer = null;
    }, Math.max(800, holdMs + 350));
  }

  private setupOutgoingMixer(): void {
    // Always default to the raw native WebRTC mic track (0ms extra latency, zero Web Audio jitter/choppiness!)
    this.outgoingStream = this.localStream;
    this.mixerActive = false;
    const ctx = this.getAudioCtx();
    if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return;
    try {
      const dest = ctx.createMediaStreamDestination();
      const micSource = ctx.createMediaStreamSource(this.localStream);
      const micGain = ctx.createGain();
      micGain.gain.value = !this.muted && !this.deafened ? 1 : 0;
      micSource.connect(micGain);
      micGain.connect(dest);

      this.outgoingDest = dest;
      this.micSourceNode = micSource;
      this.micGainNode = micGain;
      this.mixerKeepAliveGain = null;
    } catch {
      this.outgoingDest = null;
      this.mixerActive = false;
    }
  }

  private createVad(stream: MediaStream): VadHandle | null {
    const ctx = this.getAudioCtx();
    if (!ctx || stream.getAudioTracks().length === 0) return null;
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      return {
        analyser,
        source,
        data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      };
    } catch {
      return null;
    }
  }

  private readVadRms(vad: VadHandle | null): number {
    if (!vad) return 0;
    vad.analyser.getByteTimeDomainData(vad.data);
    let sum = 0;
    for (let i = 0; i < vad.data.length; i++) {
      const v = (vad.data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / vad.data.length);
  }

  private getVolumeForPeer(entry: PeerEntry): number {
    const byUuid = entry.uuid ? this.peerVolumes.get(entry.uuid.toLowerCase()) : undefined;
    if (typeof byUuid === 'number') return byUuid;
    const byId = this.peerVolumes.get(entry.peerId.toLowerCase());
    if (typeof byId === 'number') return byId;
    return 1;
  }

  private ensurePeerBoostPipeline(entry: PeerEntry): void {
    if (entry.audioPipeline || !entry.remoteStream) return;
    const ctx = this.getAudioCtx();
    if (!ctx) return;
    try {
      const source = ctx.createMediaStreamSource(entry.remoteStream);
      const gainNode = ctx.createGain();
      gainNode.gain.value = 0;
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      entry.audioPipeline = { source, gainNode };
    } catch {
      entry.audioPipeline = null;
    }
  }

  private applyVolumeToPeer(entry: PeerEntry): void {
    const vol = this.deafened ? 0 : this.getVolumeForPeer(entry);
    // Always keep the raw WebRTC MediaStream bound to <audio> (prevents Chromium crbug 933677 silence!)
    const directVol = Math.max(0, Math.min(1, vol));
    entry.audioEl.muted = this.deafened;
    entry.audioEl.volume = directVol;
    if (!this.deafened && vol > 1) {
      // Only create Web Audio boost graph when actually boosting above 100%
      this.ensurePeerBoostPipeline(entry);
      if (entry.audioPipeline) {
        entry.audioPipeline.gainNode.gain.value = vol - 1;
      }
    } else if (entry.audioPipeline) {
      entry.audioPipeline.gainNode.gain.value = 0;
    }
    if (!this.deafened && entry.audioEl.srcObject && entry.audioEl.paused) {
      void entry.audioEl.play().catch(() => {});
    }
  }

  setPeerVolume(uuidOrPeerId: string, volume: number): void {
    const key = uuidOrPeerId.toLowerCase();
    const clamped = Math.max(0, Math.min(2, volume));
    this.peerVolumes.set(key, clamped);
    for (const entry of this.peers.values()) {
      if (entry.uuid.toLowerCase() === key || entry.peerId.toLowerCase() === key) {
        this.applyVolumeToPeer(entry);
      }
    }
  }

  /** Play a custom soundboard clip directly into the WebRTC call AND local speakers. */
  async playSoundboard(soundName: string, dataUrl: string): Promise<boolean> {
    const ctx = this.getAudioCtx();
    try {
      void this.sendSignal({
        t: 'sb_play',
        roomId: this.roomId,
        peerId: this.peerId,
        uuid: this.uuid,
        name: this.name,
        soundName,
        ts: Date.now(),
      });

      if (ctx) {
        if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
        const buf = dataUrlToArrayBuffer(dataUrl);
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        this.engageSoundboardMixer(Math.min(12000, Math.round(decoded.duration * 1000)));
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        const gain = ctx.createGain();
        gain.gain.value = 0.9;
        src.connect(gain);

        if (this.outgoingDest) {
          gain.connect(this.outgoingDest);
        }
        if (!this.deafened) {
          gain.connect(ctx.destination);
        }
        src.start(0);
        return true;
      }

      if (!this.deafened) {
        const audio = new Audio(dataUrl);
        audio.volume = 0.85;
        await audio.play();
      }
      return true;
    } catch {
      this.onError('サウンドの再生に失敗しました（別の音声ファイルをお試しください）');
      return false;
    }
  }

  /** Play a built-in synthesized Web Audio soundboard effect into both VC call & local speakers. */
  async playPresetSoundboard(presetId: SoundboardPresetId, soundName: string): Promise<boolean> {
    const ctx = this.getAudioCtx();
    void this.sendSignal({
      t: 'sb_play',
      roomId: this.roomId,
      peerId: this.peerId,
      uuid: this.uuid,
      name: this.name,
      soundName,
      ts: Date.now(),
    });
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      this.engageSoundboardMixer(2400);
      if (this.outgoingDest) {
        playSoundboardPresetInto(presetId, ctx, this.outgoingDest, 0.9);
      }
      if (!this.deafened) {
        playSoundboardPresetInto(presetId, ctx, ctx.destination, 0.9);
      }
      return true;
    } catch {
      return false;
    }
  }

  start(): void {
    if (typeof RTCPeerConnection === 'undefined') {
      this.onError('この環境はWebRTC音声通話に対応していません。');
      return;
    }

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.width = '0';
    container.style.height = '0';
    container.style.overflow = 'hidden';
    container.style.pointerEvents = 'none';
    container.style.opacity = '0';
    document.body.appendChild(container);
    this.audioContainer = container;

    this.setupOutgoingMixer();
    this.localVad = this.createVad(this.localStream);

    // Ensure AudioContext & remote <audio> elements resume on any user interaction
    this.resumeHandler = () => {
      if (this.closed) return;
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      for (const entry of this.peers.values()) {
        if (!this.deafened && entry.audioEl.srcObject && entry.audioEl.paused) {
          void entry.audioEl.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', this.resumeHandler, { passive: true });
    window.addEventListener('keydown', this.resumeHandler, { passive: true });

    // 1. Instant local P2P bus (BroadcastChannel — 0ms across windows/tabs!)
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.bc = new BroadcastChannel('frost-p2p-vc-v1');
        this.bc.onmessage = (ev) => {
          const msg = ev.data as SignalMsg;
          if (msg && (!msg.roomId || msg.roomId === this.roomId)) {
            void this.handleSignal(msg);
          }
        };
      }
    } catch {
      this.bc = null;
    }

    // 2. Fallback localStorage event bus
    this.storageHandler = (e: StorageEvent) => {
      if (e.key !== 'frost-p2p-vc-evt' || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as { msg?: SignalMsg };
        if (parsed.msg && (!parsed.msg.roomId || parsed.msg.roomId === this.roomId)) {
          void this.handleSignal(parsed.msg);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', this.storageHandler);

    // 3. Dedicated VC-only relay listener (isolated from DM mailbox!)
    this.unsubRelay = vcSubscribeTopic(this.topic, '2m', (raw) => {
      this.handleRawRelayLine(raw);
    });

    this.emitParticipants();
    this.lastRemotePingAt = Date.now();
    void this.sendSignal({
      t: 'join',
      roomId: this.roomId,
      peerId: this.peerId,
      uuid: this.uuid,
      name: this.name,
      muted: this.muted,
      deafened: this.deafened,
      ts: Date.now(),
    });

    // Fast zero-network local ping for same-PC multi-window VC
    this.localPingTimer = window.setInterval(() => {
      if (this.closed) return;
      this.sendLocalSignal({
        t: 'ping',
        roomId: this.roomId,
        peerId: this.peerId,
        uuid: this.uuid,
        name: this.name,
        muted: this.muted,
        deafened: this.deafened,
        ts: Date.now(),
      });
    }, 8000);

    // Active VC-only poll fallback (runs ONLY while no peer is connected, never touches DM!)
    this.pollTimer = window.setInterval(() => {
      if (this.closed) return;
      const connectedCount = Array.from(this.peers.values()).filter(
        (p) => p.connectionState === 'connected'
      ).length;
      if (connectedCount > 0) return;
      if (Date.now() - this.lastPollAt < 4500) return;
      this.lastPollAt = Date.now();

      void vcPollTopicText(this.topic, '2m').then((texts) => {
        if (this.closed) return;
        for (const text of texts) {
          for (const line of text.split('\n')) {
            this.handleRawRelayLine(line);
          }
        }
      });
    }, 2500);

    // Active remote relay ping (5s while waiting to connect, stops once connected)
    this.pingTimer = window.setInterval(() => {
      if (this.closed) return;
      const connectedCount = Array.from(this.peers.values()).filter(
        (p) => p.connectionState === 'connected'
      ).length;
      if (connectedCount > 0) return;
      if (Date.now() - this.lastRemotePingAt < 5000) return;
      this.lastRemotePingAt = Date.now();
      void this.sendSignal({
        t: 'ping',
        roomId: this.roomId,
        peerId: this.peerId,
        uuid: this.uuid,
        name: this.name,
        muted: this.muted,
        deafened: this.deafened,
        ts: Date.now(),
      });
    }, 3000);

    this.pruneTimer = window.setInterval(() => {
      const cutoff = Date.now() - 95_000;
      let changed = false;
      for (const [id, entry] of this.peers.entries()) {
        if (entry.lastSeenMs < cutoff && entry.connectionState !== 'connected') {
          this.removePeer(id);
          changed = true;
        }
      }
      if (changed) this.emitParticipants();
    }, 6000);

    // Live Voice Activity Detection + shared mic level meter loop (single AudioContext!)
    this.vadTimer = window.setInterval(() => {
      if (this.closed) return;
      let changed = false;
      const selfRms = !this.muted && !this.deafened ? this.readVadRms(this.localVad) : 0;
      if (this.onMicLevel) {
        this.onMicLevel(Math.min(100, Math.round(selfRms * 260)));
      }
      const nowSelfSpeaking = selfRms > 0.032;
      if (nowSelfSpeaking !== this.selfSpeaking) {
        this.selfSpeaking = nowSelfSpeaking;
        changed = true;
      }
      for (const entry of this.peers.values()) {
        const sp = !entry.muted && !this.deafened && this.readVadRms(entry.vad) > 0.032;
        if (sp !== entry.speaking) {
          entry.speaking = sp;
          changed = true;
        }
      }
      if (changed) this.emitParticipants();
    }, 140);
  }

  // Hot-swap microphone mid-call without dropping peer connections
  async replaceMicStream(newStream: MediaStream): Promise<void> {
    const newTrack = newStream.getAudioTracks()[0];
    if (!newTrack) return;
    newTrack.enabled = !this.muted && !this.deafened;

    const oldStream = this.localStream;
    this.localStream = newStream;

    if (this.outgoingDest && this.audioCtx && this.micGainNode) {
      try {
        this.micSourceNode?.disconnect();
      } catch {
        // ignore
      }
      try {
        const nextSrc = this.audioCtx.createMediaStreamSource(newStream);
        nextSrc.connect(this.micGainNode);
        this.micSourceNode = nextSrc;
      } catch {
        // ignore
      }
      if (!this.mixerActive) {
        this.outgoingStream = newStream;
        for (const entry of this.peers.values()) {
          const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (sender) {
            await sender.replaceTrack(newTrack).catch(() => {});
          } else {
            entry.pc.addTrack(newTrack, newStream);
          }
        }
      }
    } else {
      this.outgoingStream = newStream;
      for (const entry of this.peers.values()) {
        const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (sender) {
          await sender.replaceTrack(newTrack).catch(() => {});
        } else {
          entry.pc.addTrack(newTrack, newStream);
        }
      }
    }

    try {
      this.localVad?.source.disconnect();
    } catch {
      // ignore
    }
    this.localVad = this.createVad(newStream);

    oldStream.getTracks().forEach((t) => t.stop());
  }

  async createInviteOfferCode(): Promise<string> {
    const entry = this.getOrCreatePeer(`direct-${Date.now().toString(36)}`, 'p2p-peer', 'P2P Friend');
    this.manualPc = entry.pc;
    const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
    await entry.pc.setLocalDescription(offer);
    await this.waitIceComplete(entry.pc, 2500);
    return encodeInviteToken({
      k: 'offer',
      peerId: this.peerId,
      uuid: this.uuid,
      name: this.name,
      sdp: entry.pc.localDescription?.toJSON(),
    });
  }

  async acceptOfferCreateAnswerCode(offerCode: string): Promise<string | null> {
    const data = decodeInviteToken<{
      k: string;
      peerId: string;
      uuid: string;
      name: string;
      sdp: RTCSessionDescriptionInit;
    }>(offerCode);
    if (!data || data.k !== 'offer' || !data.sdp) return null;

    const entry = this.getOrCreatePeer(data.peerId, data.uuid, data.name);
    this.manualPc = entry.pc;
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    const answer = await entry.pc.createAnswer();
    await entry.pc.setLocalDescription(answer);
    await this.waitIceComplete(entry.pc, 2500);
    return encodeInviteToken({
      k: 'answer',
      peerId: this.peerId,
      uuid: this.uuid,
      name: this.name,
      sdp: entry.pc.localDescription?.toJSON(),
    });
  }

  async acceptAnswerCode(answerCode: string): Promise<boolean> {
    const data = decodeInviteToken<{
      k: string;
      peerId: string;
      uuid: string;
      name: string;
      sdp: RTCSessionDescriptionInit;
    }>(answerCode);
    if (!data || data.k !== 'answer' || !data.sdp || !this.manualPc) return false;
    await this.manualPc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    for (const entry of this.peers.values()) {
      if (entry.pc === this.manualPc) {
        entry.name = data.name || entry.name;
        entry.uuid = data.uuid || entry.uuid;
        this.applyVolumeToPeer(entry);
      }
    }
    this.emitParticipants();
    return true;
  }

  private waitIceComplete(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let sawSrflx = false;
      let earlyTimer: ReturnType<typeof setTimeout> | null = null;
      const done = () => {
        pc.removeEventListener('icegatheringstatechange', onState);
        pc.removeEventListener('icecandidate', onCand);
        clearTimeout(timer);
        if (earlyTimer) clearTimeout(earlyTimer);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const onCand = (ev: RTCPeerConnectionIceEvent) => {
        if (ev.candidate?.candidate?.includes(' typ srflx') && !sawSrflx) {
          sawSrflx = true;
          // Once we have a public STUN reflexive candidate, wait briefly for more then proceed
          earlyTimer = setTimeout(done, 700);
        }
      };
      const timer = setTimeout(done, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCand);
    });
  }

  private syncMicGain(): void {
    const active = !this.muted && !this.deafened;
    this.localStream.getAudioTracks().forEach((t) => (t.enabled = active));
    if (this.micGainNode) {
      this.micGainNode.gain.value = active ? 1 : 0;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMicGain();
    void this.sendSignal({
      t: 'mute',
      roomId: this.roomId,
      peerId: this.peerId,
      muted: this.muted,
      deafened: this.deafened,
      ts: Date.now(),
    });
    this.emitParticipants();
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    this.syncMicGain();
    for (const entry of this.peers.values()) {
      this.applyVolumeToPeer(entry);
    }
    void this.sendSignal({
      t: 'mute',
      roomId: this.roomId,
      peerId: this.peerId,
      muted: this.muted,
      deafened: this.deafened,
      ts: Date.now(),
    });
    this.emitParticipants();
  }

  setSpeakerDevice(deviceId: string): void {
    this.speakerDeviceId = deviceId;
    for (const entry of this.peers.values()) {
      const sinkCapable = entry.audioEl as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (typeof sinkCapable.setSinkId === 'function') {
        void sinkCapable.setSinkId(deviceId || '').catch(() => {});
      }
    }
  }

  isScreenSharing(): boolean {
    return Boolean(this.localScreenStream && this.localScreenStream.getVideoTracks().some((t) => t.readyState === 'live'));
  }

  async startScreenShare(opts: {
    width: number;
    height: number;
    fps: number;
    audio?: boolean;
  }): Promise<boolean> {
    if (this.closed) return false;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.onError('この環境は画面共有に対応していません');
      return false;
    }
    this.stopScreenShare(false);

    try {
      const width = Math.max(640, Math.min(1920, Math.round(opts.width || 1280)));
      const height = Math.max(360, Math.min(1080, Math.round(opts.height || 720)));
      const fps = Math.max(10, Math.min(60, Math.round(opts.fps || 30)));
      this.localScreenMaxBitrate =
        height >= 1080
          ? fps >= 60
            ? 8_000_000
            : 5_500_000
          : height >= 720
          ? fps >= 60
            ? 4_500_000
            : 3_000_000
          : 1_500_000;

      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: width, max: width },
        height: { ideal: height, max: height },
        frameRate: { ideal: fps, max: fps },
      };

      let stream: MediaStream;
      if (opts.audio) {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: videoConstraints,
            audio: true,
          });
        } catch (audioErr) {
          const aMsg = audioErr instanceof Error ? audioErr.message : '';
          if (/audio|notreadable|notsupported|could not start/i.test(aMsg)) {
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: videoConstraints,
              audio: false,
            });
            this.onError('システム音声の取得に対応していないため、映像のみで画面共有を開始しました');
          } else {
            throw audioErr;
          }
        }
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraints,
          audio: false,
        });
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      if ('contentHint' in videoTrack) {
        videoTrack.contentHint = fps >= 30 ? 'motion' : 'detail';
      }
      videoTrack.addEventListener('ended', () => {
        if (this.localScreenStream === stream) {
          this.stopScreenShare(true);
        }
      });

      this.localScreenStream = stream;
      this.onLocalScreenStream?.(stream);

      for (const entry of this.peers.values()) {
        await this.attachScreenTrackToPeer(entry, videoTrack, stream, true);
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel|denied|abort|not allowed/i.test(msg)) {
        this.onError(`画面共有の開始に失敗しました: ${msg || '不明なエラー'}`);
      }
      return false;
    }
  }

  stopScreenShare(notify = true): void {
    const stream = this.localScreenStream;
    this.localScreenStream = null;
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    for (const entry of this.peers.values()) {
      if (entry.screenSender) {
        try {
          entry.pc.removeTrack(entry.screenSender);
        } catch {
          // ignore
        }
        entry.screenSender = null;
        if (notify && !this.closed && entry.pc.signalingState === 'stable') {
          void this.createAndSendOffer(entry);
        }
      }
    }
    if (notify && !this.closed) {
      void this.sendSignal({
        t: 'screen_stop',
        roomId: this.roomId,
        peerId: this.peerId,
        ts: Date.now(),
      });
    }
    this.onLocalScreenStream?.(null);
  }

  private async attachScreenTrackToPeer(
    entry: PeerEntry,
    videoTrack: MediaStreamTrack,
    stream: MediaStream,
    renegotiate: boolean
  ): Promise<void> {
    try {
      if (entry.screenSender) {
        await entry.screenSender.replaceTrack(videoTrack);
      } else {
        const sender = entry.pc.addTrack(videoTrack, stream);
        entry.screenSender = sender;
      }
      try {
        const params = entry.screenSender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        params.encodings[0].maxBitrate = this.localScreenMaxBitrate;
        params.encodings[0].maxFramerate = 60;
        params.degradationPreference = 'maintain-resolution';
        await entry.screenSender.setParameters(params);
      } catch {
        // ignore optional bitrate hint error
      }
      if (renegotiate && !this.closed && entry.pc.signalingState === 'stable') {
        await this.createAndSendOffer(entry);
      }
    } catch {
      // ignore closed peer error
    }
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.stopScreenShare(false);
    void this.sendSignal({
      t: 'leave',
      roomId: this.roomId,
      peerId: this.peerId,
      ts: Date.now(),
    });
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.localPingTimer) clearInterval(this.localPingTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.pruneTimer) clearInterval(this.pruneTimer);
    if (this.vadTimer) clearInterval(this.vadTimer);
    if (this.sbRevertTimer) {
      clearTimeout(this.sbRevertTimer);
      this.sbRevertTimer = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    if (this.storageHandler) {
      window.removeEventListener('storage', this.storageHandler);
      this.storageHandler = null;
    }
    if (this.resumeHandler) {
      window.removeEventListener('pointerdown', this.resumeHandler);
      window.removeEventListener('keydown', this.resumeHandler);
      this.resumeHandler = null;
    }
    if (this.unsubRelay) {
      this.unsubRelay();
      this.unsubRelay = null;
    }
    for (const id of Array.from(this.peers.keys())) {
      this.removePeer(id);
    }
    try {
      this.localVad?.source.disconnect();
      this.micSourceNode?.disconnect();
      this.micGainNode?.disconnect();
      this.mixerKeepAliveGain?.disconnect();
    } catch {
      // ignore
    }
    this.localVad = null;
    this.micSourceNode = null;
    this.micGainNode = null;
    this.mixerKeepAliveGain = null;
    this.outgoingDest = null;
    this.mixerActive = false;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.audioContainer) {
      this.audioContainer.remove();
      this.audioContainer = null;
    }
  }

  private sendLocalSignal(msg: SignalMsg): void {
    try {
      this.bc?.postMessage(msg);
    } catch {
      // ignore
    }
    try {
      localStorage.setItem(
        'frost-p2p-vc-evt',
        JSON.stringify({ msg, nonce: Math.random().toString(36).slice(2) })
      );
    } catch {
      // ignore
    }
  }

  private async sendSignal(msg: SignalMsg): Promise<void> {
    const withId: SignalMsg = msg.sigId ? msg : { ...msg, sigId: makeSigId() };

    // 1. Instant local BroadcastChannel + localStorage (zero server)
    this.sendLocalSignal(withId);

    // Never send trickle ICE over remote relays (candidates are bundled inside Offer/Answer SDP!)
    if (withId.t === 'ice') return;

    // 2. Send ONLY to dedicated VC room topic (frost-vc-<hash16>-v3), never DM mailboxes
    await vcPublishRaw(this.topic, JSON.stringify(withId));
  }

  private getOrCreatePeer(peerId: string, uuid = '', name = 'Player'): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) {
      if (uuid) existing.uuid = uuid;
      if (name) existing.name = name;
      existing.lastSeenMs = Date.now();
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.muted = this.deafened;
    const sinkCapable = audioEl as HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (this.speakerDeviceId && typeof sinkCapable.setSinkId === 'function') {
      void sinkCapable.setSinkId(this.speakerDeviceId).catch(() => {});
    }
    this.audioContainer?.appendChild(audioEl);

    const streamToSend = this.outgoingStream || this.localStream;
    streamToSend.getTracks().forEach((track) => {
      pc.addTrack(track, streamToSend);
    });

    const entry: PeerEntry = {
      peerId,
      uuid,
      name,
      muted: false,
      deafened: false,
      speaking: false,
      connectionState: 'connecting',
      pc,
      audioEl,
      remoteStream: null,
      remoteScreenStream: null,
      screenSender: null,
      audioPipeline: null,
      vad: null,
      lastSeenMs: Date.now(),
      makingOffer: false,
      lastOfferSentAt: 0,
      pendingIce: [],
    };
    this.peers.set(peerId, entry);

    const activeScreenTrack = this.localScreenStream?.getVideoTracks()[0];
    if (activeScreenTrack && this.localScreenStream && activeScreenTrack.readyState === 'live') {
      void this.attachScreenTrackToPeer(entry, activeScreenTrack, this.localScreenStream, false);
    }

    pc.ontrack = (ev) => {
      if (ev.track?.kind === 'video') {
        const videoStream = ev.streams?.[0] || new MediaStream([ev.track]);
        entry.remoteScreenStream = videoStream;
        this.onRemoteScreenStream?.(entry.peerId, entry.name, videoStream);
        ev.track.addEventListener('ended', () => {
          if (entry.remoteScreenStream === videoStream) {
            entry.remoteScreenStream = null;
            this.onRemoteScreenStream?.(entry.peerId, entry.name, null);
          }
        });
        return;
      }

      const stream = ev.streams?.[0] || (ev.track ? new MediaStream([ev.track]) : null);
      if (!stream) return;

      // Always bind the raw WebRTC MediaStream directly to <audio> (0ms extra Web Audio lag + crbug 933677 safe!)
      entry.remoteStream = stream;
      audioEl.srcObject = stream;

      if (entry.audioPipeline) {
        try {
          entry.audioPipeline.source.disconnect();
          entry.audioPipeline.gainNode.disconnect();
        } catch {
          // ignore
        }
        entry.audioPipeline = null;
      }

      this.applyVolumeToPeer(entry);
      const ctx = this.getAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      void audioEl.play().catch(() => {
        // Retry for Electron autoplay policies
        setTimeout(() => {
          void audioEl.play().catch(() => {});
        }, 400);
      });

      try {
        entry.vad?.source.disconnect();
      } catch {
        // ignore
      }
      entry.vad = this.createVad(stream);
    };

    pc.onicecandidate = (ev) => {
      // Send trickle ICE ONLY over instant local BroadcastChannel/localStorage (never flood ntfy.sh!)
      if (ev.candidate && !this.closed) {
        this.sendLocalSignal({
          t: 'ice',
          sigId: makeSigId(),
          roomId: this.roomId,
          peerId: this.peerId,
          targetPeerId: peerId,
          candidate: ev.candidate.toJSON(),
          ts: Date.now(),
        });
      }
    };

    const handleStateUpdate = () => {
      const st = pc.connectionState;
      const ist = pc.iceConnectionState;
      if (st === 'connected' || ist === 'connected' || ist === 'completed') {
        entry.connectionState = 'connected';
      } else if (st === 'failed' || ist === 'failed') {
        entry.connectionState = 'failed';
        // Attempt automatic bundled ICE restart once if we are the offerer
        if ((this.preferOffer || this.peerId < peerId) && !entry.makingOffer && !this.closed) {
          void this.createAndSendOffer(entry, true);
        }
      } else if (st === 'disconnected' || st === 'closed' || ist === 'closed') {
        entry.connectionState = 'disconnected';
      } else {
        entry.connectionState = 'connecting';
      }
      this.emitParticipants();
    };
    pc.onconnectionstatechange = handleStateUpdate;
    pc.oniceconnectionstatechange = handleStateUpdate;

    this.emitParticipants();
    return entry;
  }

  private removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.vad?.source.disconnect();
      entry.audioPipeline?.source.disconnect();
      entry.audioPipeline?.gainNode.disconnect();
    } catch {
      // ignore
    }
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    if (entry.remoteScreenStream) {
      entry.remoteScreenStream = null;
      this.onRemoteScreenStream?.(entry.peerId, entry.name, null);
    }
    entry.audioEl.remove();
    this.peers.delete(peerId);
  }

  private async handleSignal(msg: SignalMsg): Promise<void> {
    if (this.closed || !msg || msg.peerId === this.peerId) return;
    if (msg.targetPeerId && msg.targetPeerId !== this.peerId) return;
    // Tolerate moderate PC clock skew while still ignoring stale replayed signals older than 150s
    if (typeof msg.ts === 'number' && msg.ts > 0 && Date.now() - msg.ts > 150_000) return;

    // Deduplicate signals arriving simultaneously via SSE, active poll, and BroadcastChannel
    if (msg.sigId) {
      if (this.seenSignalIds.has(msg.sigId)) return;
      this.seenSignalIds.add(msg.sigId);
      if (this.seenSignalIds.size > 240) {
        const oldest = this.seenSignalIds.values().next().value;
        if (oldest) this.seenSignalIds.delete(oldest);
      }
    }

    if (msg.t === 'sb_play') {
      if (msg.soundName && this.onSoundboardPlayed) {
        this.onSoundboardPlayed(msg.name || 'フレンド', msg.soundName);
      }
      return;
    }

    if (msg.t === 'screen_stop') {
      const existing = this.peers.get(msg.peerId);
      if (existing?.remoteScreenStream) {
        existing.remoteScreenStream = null;
        this.onRemoteScreenStream?.(existing.peerId, existing.name, null);
      }
      return;
    }

    if (msg.t === 'leave') {
      this.removePeer(msg.peerId);
      this.emitParticipants();
      return;
    }

    const entry = this.getOrCreatePeer(msg.peerId, msg.uuid, msg.name);
    if (typeof msg.muted === 'boolean') entry.muted = msg.muted;
    if (typeof msg.deafened === 'boolean') entry.deafened = msg.deafened;

    if (msg.t === 'join' || msg.t === 'ping') {
      // Deterministic offerer selection: preferOffer OR lexicographically smaller peerId
      // Works reliably even if both peers joined without an invite target or callee arrived first.
      const shouldOffer =
        this.preferOffer || (!entry.pc.remoteDescription && this.peerId < msg.peerId);
      const cooldownOk = Date.now() - entry.lastOfferSentAt > 4500;
      if (
        shouldOffer &&
        entry.connectionState !== 'connected' &&
        !entry.makingOffer &&
        entry.pc.signalingState === 'stable' &&
        cooldownOk
      ) {
        await this.createAndSendOffer(entry);
      }
      this.emitParticipants();
      return;
    }

    if (msg.t === 'offer' && msg.sdp) {
      try {
        if (entry.pc.signalingState !== 'stable') {
          const polite = !this.preferOffer || this.peerId > msg.peerId;
          if (!polite) return;
          await entry.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of entry.pendingIce.splice(0)) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        // Bundle all gathered ICE candidates into the Answer SDP (2 messages total per call!)
        await this.waitIceComplete(entry.pc, 3800);
        const localDesc = entry.pc.localDescription ? entry.pc.localDescription.toJSON() : answer;
        const compactedSdp: RTCSessionDescriptionInit = {
          type: localDesc.type,
          sdp: localDesc.sdp ? compactSdp(localDesc.sdp) : localDesc.sdp,
        };
        await this.sendSignal({
          t: 'answer',
          roomId: this.roomId,
          peerId: this.peerId,
          targetPeerId: entry.peerId,
          uuid: this.uuid,
          name: this.name,
          muted: this.muted,
          deafened: this.deafened,
          sdp: compactedSdp,
          ts: Date.now(),
        });
      } catch {
        // ignore offer collision
      }
      return;
    }

    if (msg.t === 'answer' && msg.sdp) {
      try {
        if (entry.pc.signalingState !== 'have-local-offer') return;
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of entry.pendingIce.splice(0)) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
      } catch {
        // ignore
      }
      return;
    }

    if (msg.t === 'ice' && msg.candidate) {
      try {
        if (entry.pc.remoteDescription) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } else {
          entry.pendingIce.push(msg.candidate);
        }
      } catch {
        // ignore
      }
    }
  }

  private async createAndSendOffer(entry: PeerEntry, iceRestart = false): Promise<void> {
    if (entry.makingOffer || this.closed) return;
    entry.makingOffer = true;
    entry.lastOfferSentAt = Date.now();
    try {
      const offer = await entry.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        iceRestart,
      });
      await entry.pc.setLocalDescription(offer);
      // Bundle all gathered ICE candidates into the Offer SDP (zero remote trickle-ICE flood!)
      await this.waitIceComplete(entry.pc, 3800);
      const localDesc = entry.pc.localDescription ? entry.pc.localDescription.toJSON() : offer;
      const compactedSdp: RTCSessionDescriptionInit = {
        type: localDesc.type,
        sdp: localDesc.sdp ? compactSdp(localDesc.sdp) : localDesc.sdp,
      };
      await this.sendSignal({
        t: 'offer',
        roomId: this.roomId,
        peerId: this.peerId,
        targetPeerId: entry.peerId,
        uuid: this.uuid,
        name: this.name,
        muted: this.muted,
        deafened: this.deafened,
        sdp: compactedSdp,
        ts: Date.now(),
      });
    } catch {
      // ignore
    } finally {
      entry.makingOffer = false;
    }
  }

  private emitParticipants(): void {
    const list: VcParticipant[] = [
      {
        peerId: this.peerId,
        uuid: this.uuid,
        name: this.name,
        muted: this.muted,
        deafened: this.deafened,
        speaking: this.selfSpeaking,
        connectionState: 'connected',
        isSelf: true,
      },
      ...Array.from(this.peers.values()).map((p) => ({
        peerId: p.peerId,
        uuid: p.uuid,
        name: p.name,
        muted: p.muted,
        deafened: p.deafened,
        speaking: p.speaking,
        connectionState: p.connectionState,
      })),
    ];
    this.onParticipants(list);
  }
}
