// Studio-grade Web Audio foley, ambient shimmer reverb, notification & soundboard engine for Frostlauncher.
// Features master DynamicsCompressor limiting, stereo micro-panning, procedural frost shimmer reverb,
// 6 distinctive sound packs, expanded notification cues, and 12 built-in synthesized VC soundboard effects.

export type FrostSoundId =
  | 'click'
  | 'hover'
  | 'tab'
  | 'launch'
  | 'stop'
  | 'forceKill'
  | 'modInstall'
  | 'chatSend'
  | 'dmReceive'
  | 'friendOnline'
  | 'groupInvite'
  | 'notify'
  | 'reaction'
  | 'vcJoin'
  | 'vcLeave'
  | 'ring'
  | 'mute'
  | 'unmute'
  | 'deafen'
  | 'undeafen'
  | 'toggleOn'
  | 'toggleOff'
  | 'accountSwitch'
  | 'downloadDone'
  | 'screenshot'
  | 'levelUp'
  | 'coin'
  | 'iceCrack'
  | 'bell'
  | 'pop'
  | 'error';

export type SoundPackId = 'frost' | 'crystal' | 'cyber' | 'mechanical' | 'retro' | 'minimal';

export type SoundboardPresetId =
  | 'airhorn'
  | 'rimshot'
  | 'dramatic'
  | 'levelup'
  | 'coin'
  | 'applause'
  | 'laser'
  | 'powerup'
  | 'icecrack'
  | 'bell'
  | 'sadtrombone'
  | 'sparkle';

export interface SoundboardPreset {
  id: SoundboardPresetId;
  name: string;
  emoji: string;
  color: string;
}

export const SOUNDBOARD_PRESETS: SoundboardPreset[] = [
  { id: 'airhorn', name: 'エアホーン', emoji: '📢', color: 'from-rose-500/30 to-orange-500/20' },
  { id: 'rimshot', name: 'バドゥムツ!', emoji: '🥁', color: 'from-amber-500/30 to-yellow-500/20' },
  { id: 'dramatic', name: 'ドン！衝撃', emoji: '💥', color: 'from-red-500/30 to-rose-500/20' },
  { id: 'levelup', name: 'レベルアップ', emoji: '🆙', color: 'from-emerald-500/30 to-cyan-500/20' },
  { id: 'coin', name: 'コイン', emoji: '🪙', color: 'from-yellow-400/30 to-amber-500/20' },
  { id: 'applause', name: '拍手', emoji: '👏', color: 'from-sky-500/30 to-indigo-500/20' },
  { id: 'laser', name: 'レーザー', emoji: '🔫', color: 'from-fuchsia-500/30 to-violet-500/20' },
  { id: 'powerup', name: 'パワーアップ', emoji: '⚡', color: 'from-cyan-400/30 to-blue-500/20' },
  { id: 'icecrack', name: '氷クラック', emoji: '🧊', color: 'from-sky-300/30 to-cyan-500/20' },
  { id: 'bell', name: 'ゴングベル', emoji: '🔔', color: 'from-amber-400/30 to-orange-500/20' },
  { id: 'sadtrombone', name: '残念…', emoji: '🎺', color: 'from-slate-500/30 to-indigo-500/20' },
  { id: 'sparkle', name: 'キラキラ', emoji: '✨', color: 'from-pink-400/30 to-sky-400/20' },
];

export interface SoundConfig {
  enabled: boolean;
  volume: number; // 0.0 to 1.0
  pack?: SoundPackId;
  reverb?: boolean;
}

const SOUND_STORAGE_KEY = 'frost-launcher-sound-v3';
const VALID_PACKS: readonly SoundPackId[] = [
  'frost',
  'crystal',
  'cyber',
  'mechanical',
  'retro',
  'minimal',
];

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let compressor: DynamicsCompressorNode | null = null;
let reverbNode: ConvolverNode | null = null;
let reverbGain: GainNode | null = null;
let currentConfig: SoundConfig = loadSoundConfig();
let currentSinkId = '';
let lastHoverAt = 0;

export function loadSoundConfig(): SoundConfig {
  try {
    const raw =
      localStorage.getItem(SOUND_STORAGE_KEY) ||
      localStorage.getItem('frost-launcher-sound-v2');
    if (!raw) return { enabled: true, volume: 0.48, pack: 'frost', reverb: true };
    const parsed = JSON.parse(raw) as Partial<SoundConfig>;
    const pack: SoundPackId =
      parsed.pack && (VALID_PACKS as readonly string[]).includes(parsed.pack)
        ? parsed.pack
        : 'frost';
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.48,
      pack,
      reverb: typeof parsed.reverb === 'boolean' ? parsed.reverb : true,
    };
  } catch {
    return { enabled: true, volume: 0.48, pack: 'frost', reverb: true };
  }
}

export function setSoundConfig(cfg: SoundConfig): void {
  const pack: SoundPackId =
    cfg.pack && (VALID_PACKS as readonly string[]).includes(cfg.pack)
      ? cfg.pack
      : currentConfig.pack || 'frost';
  currentConfig = {
    enabled: cfg.enabled,
    volume: Math.max(0, Math.min(1, cfg.volume)),
    pack,
    reverb: typeof cfg.reverb === 'boolean' ? cfg.reverb : currentConfig.reverb ?? true,
  };
  if (masterGain && sharedCtx) {
    masterGain.gain.setTargetAtTime(currentConfig.enabled ? 1 : 0, sharedCtx.currentTime, 0.015);
  }
  if (reverbGain && sharedCtx) {
    reverbGain.gain.setTargetAtTime(currentConfig.reverb ? 0.22 : 0, sharedCtx.currentTime, 0.02);
  }
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(currentConfig));
  } catch {
    // ignore storage errors
  }
}

export async function applyOutputDevice(deviceId: string): Promise<boolean> {
  currentSinkId = deviceId;
  if (!sharedCtx) return true;
  const sinkCapable = sharedCtx as AudioContext & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (typeof sinkCapable.setSinkId === 'function') {
    try {
      await sinkCapable.setSinkId(deviceId || '');
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function buildFrostImpulseResponse(ctx: AudioContext, durationSec = 1.25, decay = 3.1): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

function getAudioGraph(): { ctx: AudioContext; out: AudioNode; wet: AudioNode | null } | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
    compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(16, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(4, sharedCtx.currentTime);
    compressor.attack.setValueAtTime(0.004, sharedCtx.currentTime);
    compressor.release.setValueAtTime(0.14, sharedCtx.currentTime);

    masterGain = sharedCtx.createGain();
    masterGain.gain.setValueAtTime(currentConfig.enabled ? 1 : 0, sharedCtx.currentTime);

    reverbNode = sharedCtx.createConvolver();
    reverbNode.buffer = buildFrostImpulseResponse(sharedCtx, 1.15, 3.2);
    reverbGain = sharedCtx.createGain();
    reverbGain.gain.setValueAtTime(currentConfig.reverb === false ? 0 : 0.22, sharedCtx.currentTime);

    compressor.connect(masterGain);
    reverbNode.connect(reverbGain);
    reverbGain.connect(masterGain);
    masterGain.connect(sharedCtx.destination);
    if (currentSinkId) void applyOutputDevice(currentSinkId);
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return {
    ctx: sharedCtx,
    out: compressor || sharedCtx.destination,
    wet: currentConfig.reverb === false ? null : reverbNode,
  };
}

function createStereoOut(ctx: AudioContext, dest: AudioNode, pan = 0): AudioNode {
  if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.001) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
    panner.connect(dest);
    return panner;
  }
  return dest;
}

// Harmonic glass/kalimba/synth tone with subtle pitch glide and optional shimmer reverb send
function chime(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  durationSec: number,
  delaySec: number,
  gainPeak: number,
  opts?: {
    glideTo?: number;
    overtoneRatio?: number;
    overtoneLevel?: number;
    pan?: number;
    wave?: OscillatorType;
    overWave?: OscillatorType;
    wet?: AudioNode | null;
    wetLevel?: number;
    attackSec?: number;
  }
) {
  const start = ctx.currentTime + delaySec;
  const out = createStereoOut(ctx, dest, opts?.pan || 0);
  const osc = ctx.createOscillator();
  const over = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const overEnv = ctx.createGain();

  osc.type = opts?.wave || 'sine';
  osc.frequency.setValueAtTime(freq, start);
  if (opts?.glideTo && opts.glideTo > 20) {
    osc.frequency.exponentialRampToValueAtTime(opts.glideTo, start + durationSec * 0.68);
  }

  over.type = opts?.overWave || 'triangle';
  over.frequency.setValueAtTime(freq * (opts?.overtoneRatio || 2), start);
  overEnv.gain.setValueAtTime(opts?.overtoneLevel ?? 0.16, start);
  overEnv.gain.exponentialRampToValueAtTime(0.0008, start + durationSec * 0.45);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(7600, freq * 4.2), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.35), start + durationSec);
  filter.Q.setValueAtTime(0.9, start);

  const atk = opts?.attackSec ?? 0.007;
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(gainPeak, start + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(filter);
  over.connect(overEnv);
  overEnv.connect(filter);
  filter.connect(env);
  env.connect(out);

  if (opts?.wet && (opts?.wetLevel ?? 0.25) > 0) {
    const send = ctx.createGain();
    send.gain.setValueAtTime(opts?.wetLevel ?? 0.25, start);
    env.connect(send);
    send.connect(opts.wet);
  }

  osc.start(start);
  over.start(start);
  osc.stop(start + durationSec + 0.05);
  over.stop(start + durationSec + 0.05);
}

// Tactile ceramic/mechanical switch burst
function tactileClick(
  ctx: AudioContext,
  dest: AudioNode,
  centerHz: number,
  gainPeak: number,
  durationSec = 0.024,
  delaySec = 0,
  q = 2.4,
  pan = 0
) {
  const start = ctx.currentTime + delaySec;
  const out = createStereoOut(ctx, dest, pan);
  const len = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.pow(1 - i / len, 3.6);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(centerHz, start);
  bp.Q.setValueAtTime(q, start);

  const g = ctx.createGain();
  g.gain.setValueAtTime(gainPeak, start);

  src.connect(bp);
  bp.connect(g);
  g.connect(out);
  src.start(start);
}

// Noise burst helper (for applause, snare, ice crack, whoosh)
function noiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  delaySec: number,
  durationSec: number,
  gainPeak: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd?: number,
  q = 1.2,
  pan = 0
) {
  const start = ctx.currentTime + delaySec;
  const out = createStereoOut(ctx, dest, pan);
  const len = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.8);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqStart, start);
  if (freqEnd && freqEnd > 30) {
    filter.frequency.exponentialRampToValueAtTime(freqEnd, start + durationSec);
  }
  filter.Q.setValueAtTime(q, start);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.02, durationSec * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
  src.connect(filter);
  filter.connect(g);
  g.connect(out);
  src.start(start);
}

// Airy crystalline frost sweep for Launch / Download Complete
function frostWhoosh(
  ctx: AudioContext,
  dest: AudioNode,
  gainPeak: number,
  durationSec = 0.42,
  delaySec = 0,
  wet?: AudioNode | null
) {
  const start = ctx.currentTime + delaySec;
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(850, start);
  filter.frequency.exponentialRampToValueAtTime(4600, start + durationSec * 0.68);
  filter.frequency.exponentialRampToValueAtTime(1400, start + durationSec);
  filter.Q.setValueAtTime(1.4, start);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(gainPeak, start + durationSec * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  if (wet) {
    const send = ctx.createGain();
    send.gain.setValueAtTime(0.28, start);
    g.connect(send);
    send.connect(wet);
  }
  src.start(start);
}

// Unlock audio cleanly on first gesture so sounds never drop
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (sharedCtx && sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

/** Synthesize a built-in soundboard effect directly into any AudioNode (local speakers or WebRTC mixer). */
export function playSoundboardPresetInto(
  presetId: SoundboardPresetId,
  ctx: AudioContext,
  dest: AudioNode,
  volume = 0.75,
  wet?: AudioNode | null
): void {
  const v = Math.max(0.05, Math.min(1.2, volume));
  switch (presetId) {
    case 'airhorn': {
      const freqs = [293.66, 369.99, 440, 587.33];
      for (const offset of [0, 0.22, 0.44]) {
        const dur = offset === 0.44 ? 0.58 : 0.19;
        freqs.forEach((f, idx) => {
          chime(ctx, dest, f, dur, offset, 0.055 * v, {
            wave: 'sawtooth',
            overWave: 'square',
            overtoneRatio: 1.008,
            overtoneLevel: 0.22,
            pan: (idx - 1.5) * 0.2,
            wet,
            wetLevel: 0.18,
          });
        });
      }
      break;
    }
    case 'rimshot': {
      // Kick-tom (Ba)
      chime(ctx, dest, 165, 0.14, 0, 0.24 * v, { glideTo: 65, overtoneLevel: 0.08 });
      // Snare (Dum)
      noiseBurst(ctx, dest, 0.16, 0.14, 0.18 * v, 'bandpass', 1800, 900, 0.9);
      chime(ctx, dest, 220, 0.11, 0.16, 0.14 * v, { glideTo: 130, wave: 'triangle' });
      // Cymbal crash (Tss!)
      noiseBurst(ctx, dest, 0.34, 0.65, 0.18 * v, 'highpass', 5200, 2600, 0.7);
      noiseBurst(ctx, dest, 0.34, 0.48, 0.1 * v, 'bandpass', 9500, 7200, 1.5);
      break;
    }
    case 'dramatic': {
      // Japanese "Don!" cinematic boom
      chime(ctx, dest, 128, 0.62, 0, 0.32 * v, { glideTo: 36, wave: 'sine', overtoneLevel: 0.14, wet, wetLevel: 0.35 });
      chime(ctx, dest, 92, 0.5, 0, 0.18 * v, { glideTo: 30, wave: 'sawtooth', overtoneLevel: 0.06 });
      noiseBurst(ctx, dest, 0, 0.28, 0.2 * v, 'lowpass', 1200, 140, 1.1);
      break;
    }
    case 'levelup': {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((n, i) => {
        chime(ctx, dest, n, 0.36 + i * 0.05, i * 0.075, 0.11 * v, {
          wave: 'triangle',
          overtoneRatio: 2,
          overtoneLevel: 0.22,
          pan: (i - 2) * 0.18,
          wet,
          wetLevel: 0.35,
        });
      });
      frostWhoosh(ctx, dest, 0.05 * v, 0.4, 0.15, wet);
      break;
    }
    case 'coin': {
      chime(ctx, dest, 987.77, 0.09, 0, 0.16 * v, { wave: 'square', overtoneLevel: 0.08 });
      chime(ctx, dest, 1318.51, 0.38, 0.075, 0.15 * v, {
        wave: 'square',
        overtoneRatio: 2,
        overtoneLevel: 0.12,
        wet,
        wetLevel: 0.25,
      });
      break;
    }
    case 'applause': {
      for (let i = 0; i < 16; i++) {
        const delay = i * 0.055 + Math.random() * 0.04;
        const pan = (Math.random() - 0.5) * 0.9;
        noiseBurst(ctx, dest, delay, 0.065 + Math.random() * 0.04, 0.11 * v, 'bandpass', 1200 + Math.random() * 1400, 900, 1.6, pan);
      }
      break;
    }
    case 'laser': {
      chime(ctx, dest, 1800, 0.22, 0, 0.16 * v, { glideTo: 180, wave: 'sawtooth', overtoneRatio: 1.5, overtoneLevel: 0.14 });
      chime(ctx, dest, 920, 0.18, 0.04, 0.1 * v, { glideTo: 110, wave: 'square', overtoneLevel: 0.08 });
      break;
    }
    case 'powerup': {
      const steps = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
      steps.forEach((f, i) => {
        chime(ctx, dest, f, 0.14, i * 0.045, 0.12 * v, {
          wave: 'sawtooth',
          overtoneRatio: 2,
          overtoneLevel: 0.15,
          pan: (i - 3) * 0.12,
          wet,
          wetLevel: 0.22,
        });
      });
      break;
    }
    case 'icecrack': {
      for (let i = 0; i < 5; i++) {
        const d = i * 0.045 + Math.random() * 0.025;
        noiseBurst(ctx, dest, d, 0.045, 0.14 * v, 'highpass', 3600 + i * 700, 2200, 2.2, (i - 2) * 0.22);
        chime(ctx, dest, 2200 + i * 480, 0.16, d, 0.06 * v, {
          glideTo: 1100 + i * 240,
          overtoneRatio: 2.75,
          overtoneLevel: 0.2,
          wet,
          wetLevel: 0.4,
        });
      }
      break;
    }
    case 'bell': {
      // Rich metallic temple/arena bell with inharmonic partials
      const base = 523.25;
      [1, 2.0, 2.756, 4.07].forEach((ratio, i) => {
        chime(ctx, dest, base * ratio, 1.35 / (i * 0.45 + 1), 0, (0.14 / (i + 1)) * v, {
          wave: 'sine',
          overtoneLevel: 0.05,
          wet,
          wetLevel: 0.45,
        });
      });
      break;
    }
    case 'sadtrombone': {
      const notes: Array<[number, number, number, number]> = [
        [293.66, 285, 0, 0.34],
        [277.18, 268, 0.32, 0.34],
        [261.63, 250, 0.64, 0.34],
        [246.94, 210, 0.96, 0.72],
      ];
      for (const [f, g, d, dur] of notes) {
        chime(ctx, dest, f, dur, d, 0.14 * v, {
          glideTo: g,
          wave: 'sawtooth',
          overtoneRatio: 2,
          overtoneLevel: 0.14,
          wet,
          wetLevel: 0.25,
        });
      }
      break;
    }
    case 'sparkle': {
      const notes = [1046.5, 1318.51, 1567.98, 2093.0, 2637.02, 3135.96];
      notes.forEach((n, i) => {
        chime(ctx, dest, n, 0.42, i * 0.048, 0.075 * v, {
          overtoneRatio: 3,
          overtoneLevel: 0.18,
          pan: (i % 2 === 0 ? -1 : 1) * 0.35,
          wet,
          wetLevel: 0.5,
        });
      });
      break;
    }
  }
}

/** Play a built-in soundboard preset locally through the launcher master bus. */
export function playSoundboardPreset(presetId: SoundboardPresetId, force = true): void {
  if (!force && !currentConfig.enabled) return;
  const graph = getAudioGraph();
  if (!graph) return;
  const vol = Math.max(0.15, currentConfig.volume * 1.15);
  playSoundboardPresetInto(presetId, graph.ctx, graph.out, vol, graph.wet);
}

export function playSound(id: FrostSoundId, force = false): void {
  if (!force && !currentConfig.enabled) return;
  if (currentConfig.volume <= 0.001 && !force) return;

  if (id === 'hover') {
    const now = performance.now();
    if (now - lastHoverAt < 55) return;
    lastHoverAt = now;
  }

  const graph = getAudioGraph();
  if (!graph) return;
  const { ctx, out, wet } = graph;
  const pack = currentConfig.pack || 'frost';
  const v = Math.max(0.05, force && currentConfig.volume <= 0 ? 0.42 : currentConfig.volume);
  const scale = pack === 'minimal' ? 0.55 : 1.0;
  const isMech = pack === 'mechanical';
  const isRetro = pack === 'retro';
  const isCyber = pack === 'cyber';
  const isCrystal = pack === 'crystal';
  const baseWave: OscillatorType = isRetro ? 'square' : isCyber ? 'sawtooth' : 'sine';
  const wetSend = pack === 'minimal' || isMech ? null : wet;

  switch (id) {
    case 'hover':
      tactileClick(ctx, out, isMech ? 1850 : isCyber ? 3900 : 3100, 0.024 * v * scale, 0.012, 0, 3.2);
      break;
    case 'click':
      if (isMech) {
        tactileClick(ctx, out, 1600, 0.14 * v, 0.019, 0, 1.9);
        chime(ctx, out, 190, 0.042, 0, 0.05 * v, { glideTo: 120, overtoneLevel: 0.04 });
      } else if (isRetro) {
        chime(ctx, out, 660, 0.05, 0, 0.045 * v, { wave: 'square', glideTo: 880, overtoneLevel: 0.02 });
      } else if (isCyber) {
        tactileClick(ctx, out, 3200, 0.08 * v, 0.015);
        chime(ctx, out, 940, 0.06, 0, 0.032 * v, { wave: 'sawtooth', glideTo: 1240, wet: wetSend, wetLevel: 0.15 });
      } else if (isCrystal) {
        chime(ctx, out, 1396.91, 0.14, 0, 0.036 * v, { overtoneRatio: 3, overtoneLevel: 0.18, wet: wetSend, wetLevel: 0.4 });
      } else {
        tactileClick(ctx, out, 2500, 0.08 * v * scale, 0.018);
        chime(ctx, out, 1080, 0.055, 0, 0.03 * v * scale, { glideTo: 820, overtoneRatio: 3, overtoneLevel: 0.12 });
      }
      break;
    case 'tab':
      tactileClick(ctx, out, isMech ? 1400 : 1950, 0.065 * v * scale, 0.018);
      chime(ctx, out, isMech ? 340 : isRetro ? 523 : 740, 0.085, 0, 0.034 * v * scale, {
        wave: baseWave,
        glideTo: isMech ? 410 : isRetro ? 659 : 920,
        overtoneLevel: 0.12,
        wet: wetSend,
        wetLevel: 0.18,
      });
      break;
    case 'toggleOn':
      tactileClick(ctx, out, 2400, 0.07 * v * scale, 0.016);
      chime(ctx, out, 587.33, 0.12, 0, 0.055 * v * scale, { wave: baseWave, pan: -0.15, wet: wetSend, wetLevel: 0.2 });
      chime(ctx, out, 880, 0.19, 0.042, 0.058 * v * scale, { wave: baseWave, pan: 0.15, wet: wetSend, wetLevel: 0.28 });
      break;
    case 'toggleOff':
      tactileClick(ctx, out, 1450, 0.065 * v * scale, 0.016);
      chime(ctx, out, 740, 0.11, 0, 0.048 * v * scale, { wave: baseWave, glideTo: 493.88 });
      break;
    case 'accountSwitch':
      tactileClick(ctx, out, 2200, 0.06 * v * scale, 0.015);
      chime(ctx, out, 523.25, 0.14, 0, 0.05 * v * scale, { wave: baseWave, pan: -0.2, wet: wetSend });
      chime(ctx, out, 659.25, 0.17, 0.05, 0.05 * v * scale, { wave: baseWave, pan: 0, wet: wetSend });
      chime(ctx, out, 1046.5, 0.28, 0.1, 0.052 * v * scale, { wave: baseWave, pan: 0.2, wet: wetSend, wetLevel: 0.35 });
      break;
    case 'launch':
      chime(ctx, out, 110, 0.32, 0, 0.1 * v, { glideTo: 60, overtoneLevel: 0.04 });
      frostWhoosh(ctx, out, 0.075 * v * scale, 0.48, 0.01, wetSend);
      chime(ctx, out, 349.23, 0.52, 0.01, 0.074 * v * scale, { wave: baseWave, pan: -0.32, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 523.25, 0.55, 0.065, 0.07 * v * scale, { wave: baseWave, pan: -0.12, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 659.25, 0.58, 0.12, 0.068 * v * scale, { wave: baseWave, pan: 0.12, wet: wetSend, wetLevel: 0.32 });
      chime(ctx, out, 783.99, 0.66, 0.175, 0.062 * v * scale, { wave: baseWave, pan: 0.32, overtoneRatio: 3, overtoneLevel: 0.16, wet: wetSend, wetLevel: 0.36 });
      chime(ctx, out, 1046.5, 0.82, 0.23, 0.052 * v * scale, { wave: isRetro ? 'square' : 'sine', pan: 0, wet: wetSend, wetLevel: 0.45 });
      break;
    case 'stop':
      chime(ctx, out, 493.88, 0.22, 0, 0.055 * v * scale, { wave: baseWave, glideTo: 392, pan: 0.12, wet: wetSend });
      chime(ctx, out, 329.63, 0.3, 0.065, 0.052 * v * scale, { wave: baseWave, glideTo: 261.63, pan: -0.12, wet: wetSend });
      break;
    case 'forceKill':
      tactileClick(ctx, out, 560, 0.18 * v, 0.045);
      chime(ctx, out, 196, 0.22, 0, 0.1 * v, { glideTo: 82, wave: 'sawtooth', overtoneLevel: 0.08 });
      break;
    case 'modInstall':
    case 'downloadDone':
      frostWhoosh(ctx, out, 0.036 * v * scale, 0.28, 0, wetSend);
      chime(ctx, out, 587.33, 0.2, 0, 0.058 * v * scale, { wave: baseWave, pan: -0.2, wet: wetSend });
      chime(ctx, out, 880, 0.28, 0.058, 0.064 * v * scale, { wave: baseWave, pan: 0, wet: wetSend });
      chime(ctx, out, 1174.66, 0.42, 0.118, 0.06 * v * scale, { wave: baseWave, pan: 0.2, overtoneRatio: 3, overtoneLevel: 0.15, wet: wetSend, wetLevel: 0.38 });
      break;
    case 'chatSend':
      tactileClick(ctx, out, 2800, 0.05 * v * scale, 0.015);
      chime(ctx, out, 784, 0.1, 0, 0.044 * v * scale, { wave: baseWave, glideTo: 1046.5, wet: wetSend, wetLevel: 0.2 });
      break;
    case 'dmReceive':
      chime(ctx, out, 659.25, 0.16, 0, 0.062 * v * scale, { wave: baseWave, pan: -0.18, wet: wetSend, wetLevel: 0.32 });
      chime(ctx, out, 987.77, 0.24, 0.07, 0.066 * v * scale, { wave: baseWave, pan: 0.0, overtoneRatio: 2, overtoneLevel: 0.14, wet: wetSend, wetLevel: 0.35 });
      chime(ctx, out, 1318.51, 0.38, 0.14, 0.058 * v * scale, { wave: 'sine', pan: 0.18, overtoneRatio: 3, overtoneLevel: 0.12, wet: wetSend, wetLevel: 0.42 });
      break;
    case 'friendOnline':
      chime(ctx, out, 523.25, 0.16, 0, 0.048 * v * scale, { wave: 'sine', pan: -0.22, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 783.99, 0.32, 0.075, 0.054 * v * scale, { wave: 'sine', pan: 0.22, overtoneRatio: 3, overtoneLevel: 0.12, wet: wetSend, wetLevel: 0.4 });
      break;
    case 'groupInvite':
      chime(ctx, out, 587.33, 0.18, 0, 0.058 * v * scale, { wave: baseWave, pan: -0.24, wet: wetSend });
      chime(ctx, out, 739.99, 0.2, 0.065, 0.058 * v * scale, { wave: baseWave, pan: 0, wet: wetSend });
      chime(ctx, out, 880, 0.26, 0.13, 0.062 * v * scale, { wave: baseWave, pan: 0.24, wet: wetSend, wetLevel: 0.32 });
      chime(ctx, out, 1174.66, 0.42, 0.2, 0.052 * v * scale, { wave: 'sine', pan: 0, wet: wetSend, wetLevel: 0.42 });
      break;
    case 'notify':
      chime(ctx, out, 880, 0.26, 0, 0.068 * v * scale, { wave: baseWave, pan: -0.16, wet: wetSend, wetLevel: 0.32 });
      chime(ctx, out, 1318.51, 0.42, 0.082, 0.065 * v * scale, { wave: baseWave, pan: 0.16, overtoneRatio: 3, overtoneLevel: 0.14, wet: wetSend, wetLevel: 0.4 });
      break;
    case 'reaction':
      chime(ctx, out, 1046.5, 0.12, 0, 0.046 * v * scale, { wave: baseWave, glideTo: 1396.91, wet: wetSend, wetLevel: 0.25 });
      break;
    case 'vcJoin':
      chime(ctx, out, 440, 0.19, 0, 0.06 * v * scale, { wave: baseWave, pan: -0.25, wet: wetSend, wetLevel: 0.28 });
      chime(ctx, out, 554.37, 0.24, 0.062, 0.06 * v * scale, { wave: baseWave, pan: 0, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 659.25, 0.38, 0.124, 0.065 * v * scale, { wave: baseWave, pan: 0.25, overtoneRatio: 2, overtoneLevel: 0.16, wet: wetSend, wetLevel: 0.38 });
      break;
    case 'vcLeave':
      chime(ctx, out, 659.25, 0.18, 0, 0.052 * v * scale, { wave: baseWave, pan: 0.2, wet: wetSend });
      chime(ctx, out, 440, 0.3, 0.065, 0.05 * v * scale, { wave: baseWave, glideTo: 369.99, pan: -0.2, wet: wetSend });
      break;
    case 'ring':
      chime(ctx, out, 587.33, 0.2, 0, 0.078 * v * scale, { wave: baseWave, pan: -0.22, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 880, 0.26, 0.14, 0.082 * v * scale, { wave: baseWave, pan: 0.22, overtoneRatio: 3, overtoneLevel: 0.14, wet: wetSend, wetLevel: 0.35 });
      chime(ctx, out, 587.33, 0.2, 0.36, 0.074 * v * scale, { wave: baseWave, pan: -0.22, wet: wetSend, wetLevel: 0.3 });
      chime(ctx, out, 880, 0.34, 0.5, 0.078 * v * scale, { wave: baseWave, pan: 0.22, overtoneRatio: 3, overtoneLevel: 0.14, wet: wetSend, wetLevel: 0.35 });
      break;
    case 'mute':
      tactileClick(ctx, out, 1200, 0.07 * v * scale, 0.015);
      chime(ctx, out, 440, 0.12, 0, 0.048 * v * scale, { glideTo: 311.13 });
      break;
    case 'unmute':
      tactileClick(ctx, out, 2100, 0.07 * v * scale, 0.015);
      chime(ctx, out, 415.3, 0.11, 0, 0.05 * v * scale, { glideTo: 554.37, wet: wetSend, wetLevel: 0.2 });
      break;
    case 'deafen':
      chime(ctx, out, 392, 0.13, 0, 0.05 * v * scale, { glideTo: 293.66, pan: -0.15 });
      chime(ctx, out, 293.66, 0.18, 0.06, 0.048 * v * scale, { glideTo: 220, pan: 0.15 });
      break;
    case 'undeafen':
      chime(ctx, out, 329.63, 0.13, 0, 0.052 * v * scale, { glideTo: 440, pan: -0.15, wet: wetSend });
      chime(ctx, out, 493.88, 0.18, 0.06, 0.055 * v * scale, { glideTo: 659.25, pan: 0.15, wet: wetSend, wetLevel: 0.25 });
      break;
    case 'screenshot':
      noiseBurst(ctx, out, 0, 0.045, 0.16 * v, 'bandpass', 2400, 1200, 2.0);
      tactileClick(ctx, out, 3400, 0.1 * v, 0.02, 0.03);
      break;
    case 'levelUp':
      playSoundboardPresetInto('levelup', ctx, out, v * 0.72, wetSend);
      break;
    case 'coin':
      playSoundboardPresetInto('coin', ctx, out, v * 0.65, wetSend);
      break;
    case 'iceCrack':
      playSoundboardPresetInto('icecrack', ctx, out, v * 0.75, wetSend);
      break;
    case 'bell':
      playSoundboardPresetInto('bell', ctx, out, v * 0.7, wetSend);
      break;
    case 'pop':
      chime(ctx, out, 420, 0.085, 0, 0.095 * v * scale, { glideTo: 920, overtoneLevel: 0.06 });
      break;
    case 'error':
      chime(ctx, out, 277.18, 0.17, 0, 0.068 * v * scale, { glideTo: 233.08, wave: 'triangle', overtoneLevel: 0.08 });
      chime(ctx, out, 207.65, 0.28, 0.095, 0.064 * v * scale, { glideTo: 185, wave: 'triangle', overtoneLevel: 0.08 });
      break;
  }
}
