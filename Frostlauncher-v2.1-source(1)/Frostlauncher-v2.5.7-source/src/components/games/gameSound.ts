// High-craft Web Audio API sound FX synthesizer for Frostlauncher Games
// Uses layered oscillators + filtered noise bursts for tactile cards, dice, wood clacks, and fanfare.

const SOUND_KEY = 'frostlauncher:game-sound-v1';

export type GameSfx =
  | 'click'
  | 'move'
  | 'place'
  | 'flip'
  | 'capture'
  | 'dice'
  | 'match'
  | 'boom'
  | 'score'
  | 'win'
  | 'lose'
  | 'shuffle'
  | 'deal'
  | 'cardSnap'
  | 'uno'
  | 'hit'
  | 'error'
  | 'tone0'
  | 'tone1'
  | 'tone2'
  | 'tone3';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function isGameSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setGameSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
}

function beep(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.12,
  delay = 0,
  endFreq?: number
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.025);
}

function noiseBurst(
  ctx: AudioContext,
  duration: number,
  filterFreq: number,
  filterType: BiquadFilterType = 'bandpass',
  Q = 1.6,
  volume = 0.1,
  delay = 0,
  endFilterFreq?: number
): void {
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, now);
  if (endFilterFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFilterFreq), now + duration);
  }
  filter.Q.value = Q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

export function playGameSound(sfx: GameSfx): void {
  if (!isGameSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;

  switch (sfx) {
    case 'click':
      noiseBurst(ctx, 0.028, 2200, 'highpass', 1.2, 0.045, 0);
      beep(ctx, 640, 0.045, 'sine', 0.055, 0, 460);
      break;

    case 'move':
    case 'place':
      // Crisp wooden board clack (layered transient + resonant body)
      noiseBurst(ctx, 0.032, 1650, 'bandpass', 2.4, 0.11, 0, 900);
      beep(ctx, 290, 0.075, 'triangle', 0.14, 0, 145);
      beep(ctx, 560, 0.035, 'sine', 0.05, 0.002, 260);
      break;

    case 'cardSnap':
      // Crisp tabletop card slap
      noiseBurst(ctx, 0.055, 1900, 'bandpass', 1.1, 0.14, 0, 620);
      beep(ctx, 210, 0.05, 'triangle', 0.08, 0, 95);
      break;

    case 'deal':
      // Soft sliding card whoosh
      noiseBurst(ctx, 0.085, 2800, 'bandpass', 1.8, 0.085, 0, 1200);
      beep(ctx, 520, 0.04, 'sine', 0.03, 0.02, 390);
      break;

    case 'shuffle': {
      // Realistic rapid card riffle cascade (10 staggered snaps)
      for (let i = 0; i < 10; i++) {
        const d = i * 0.034 + (i % 2 === 0 ? 0 : 0.006);
        const pitch = 1400 + i * 110 + (Math.random() - 0.5) * 200;
        noiseBurst(ctx, 0.038, pitch, 'bandpass', 2.2, 0.09, d, pitch * 0.65);
        beep(ctx, 260 + i * 18, 0.022, 'triangle', 0.028, d, 150);
      }
      noiseBurst(ctx, 0.07, 1100, 'lowpass', 1.0, 0.1, 0.37, 450);
      break;
    }

    case 'flip':
      noiseBurst(ctx, 0.06, 2600, 'bandpass', 1.7, 0.09, 0, 1100);
      beep(ctx, 390, 0.06, 'triangle', 0.085, 0.005, 620);
      beep(ctx, 640, 0.085, 'sine', 0.065, 0.045, 860);
      break;

    case 'capture':
    case 'hit':
      noiseBurst(ctx, 0.09, 1300, 'bandpass', 1.3, 0.16, 0, 320);
      beep(ctx, 240, 0.12, 'sawtooth', 0.08, 0, 85);
      beep(ctx, 540, 0.11, 'triangle', 0.1, 0.04, 760);
      break;

    case 'dice': {
      // Wooden/resin dice bouncing rhythm (fast -> slow settle)
      const hits = [0, 0.048, 0.095, 0.148, 0.215, 0.295];
      hits.forEach((d, idx) => {
        const vol = 0.11 - idx * 0.011;
        const f = 540 + ((idx * 173) % 340);
        noiseBurst(ctx, 0.024, f * 2.6, 'bandpass', 3.0, vol * 0.9, d, f * 1.4);
        beep(ctx, f, 0.036, 'triangle', vol * 0.8, d, f * 0.62);
      });
      break;
    }

    case 'match':
      beep(ctx, 523.25, 0.1, 'triangle', 0.1, 0);
      beep(ctx, 659.25, 0.11, 'triangle', 0.1, 0.06);
      beep(ctx, 783.99, 0.16, 'sine', 0.11, 0.12);
      break;

    case 'score':
      beep(ctx, 659.25, 0.08, 'triangle', 0.095, 0, 880);
      beep(ctx, 987.77, 0.13, 'sine', 0.075, 0.055);
      break;

    case 'uno':
      // Energetic bright brassy UNO call chord!
      beep(ctx, 523.25, 0.12, 'triangle', 0.12, 0);
      beep(ctx, 659.25, 0.12, 'triangle', 0.11, 0.045);
      beep(ctx, 783.99, 0.14, 'triangle', 0.11, 0.09);
      beep(ctx, 1046.5, 0.34, 'triangle', 0.15, 0.14);
      beep(ctx, 1318.5, 0.3, 'sine', 0.08, 0.16);
      break;

    case 'error':
      beep(ctx, 210, 0.11, 'sawtooth', 0.075, 0, 155);
      beep(ctx, 165, 0.15, 'triangle', 0.085, 0.08, 120);
      break;

    case 'boom':
      noiseBurst(ctx, 0.42, 720, 'lowpass', 0.8, 0.22, 0, 120);
      beep(ctx, 165, 0.34, 'sawtooth', 0.15, 0, 38);
      beep(ctx, 92, 0.38, 'square', 0.085, 0.02, 32);
      break;

    case 'win':
      // Warm triumphant 5-note fanfare chord
      beep(ctx, 523.25, 0.12, 'triangle', 0.13, 0);
      beep(ctx, 659.25, 0.12, 'triangle', 0.12, 0.085);
      beep(ctx, 783.99, 0.13, 'triangle', 0.12, 0.17);
      beep(ctx, 1046.5, 0.42, 'triangle', 0.15, 0.26);
      beep(ctx, 783.99, 0.38, 'sine', 0.08, 0.26);
      beep(ctx, 1318.5, 0.46, 'sine', 0.09, 0.32);
      break;

    case 'lose':
      beep(ctx, 392, 0.18, 'triangle', 0.11, 0, 349);
      beep(ctx, 329.63, 0.19, 'triangle', 0.1, 0.15, 293.66);
      beep(ctx, 261.63, 0.34, 'sawtooth', 0.075, 0.31, 185);
      break;

    case 'tone0':
      beep(ctx, 329.63, 0.22, 'sine', 0.14);
      break;
    case 'tone1':
      beep(ctx, 440, 0.22, 'sine', 0.14);
      break;
    case 'tone2':
      beep(ctx, 554.37, 0.22, 'sine', 0.14);
      break;
    case 'tone3':
      beep(ctx, 659.25, 0.22, 'sine', 0.14);
      break;
  }
}
