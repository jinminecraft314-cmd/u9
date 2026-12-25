// Real microphone capture + client-side Noise Cancellation / Noise Gate pipeline.
// Uses native browser/OS constraints (noiseSuppression, echoCancellation, autoGainControl)
// plus optional Web Audio high-pass filter, hiss low-pass filter, dynamics compressor,
// and an adaptive smooth noise gate so background keyboard/fan noise stays silent.

import type { AudioDeviceConfig } from '../types/launcher';

export interface ProcessedMicHandle {
  /** Processed stream ready to pass into WebRTC or recorders. */
  stream: MediaStream;
  /** Raw hardware stream returned by getUserMedia. */
  rawStream: MediaStream;
  /** Current normalized level (0..100) before the gate. */
  getRawLevel: () => number;
  /** Current normalized level (0..100) after the gate/processing. */
  getProcessedLevel: () => number;
  /** Whether the noise gate is currently open (passing voice). */
  isGateOpen: () => boolean;
  /** Update gate/filter parameters live without re-opening the microphone. */
  updateConfig: (cfg: AudioDeviceConfig) => void;
  /** Release all tracks and Web Audio resources. */
  dispose: () => void;
}

export async function acquireRawMicStream(
  cfg: AudioDeviceConfig
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('NotSupported');
  }
  const ns = cfg.noiseSuppression !== false;
  const ec = cfg.echoCancellation !== false;
  const agc = cfg.autoGainControl !== false;

  const baseConstraints: MediaTrackConstraints = {
    noiseSuppression: ns,
    echoCancellation: ec,
    autoGainControl: agc,
    channelCount: 1,
  };

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: cfg.micDeviceId
        ? { ...baseConstraints, deviceId: { exact: cfg.micDeviceId } }
        : baseConstraints,
    });
  } catch (firstErr) {
    const errName = firstErr instanceof Error ? firstErr.name : '';
    if (
      errName === 'OverconstrainedError' ||
      errName === 'NotFoundError' ||
      errName === 'TypeError'
    ) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: {
            noiseSuppression: ns,
            echoCancellation: ec,
            autoGainControl: agc,
          },
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    }
    throw firstErr;
  }
}

export async function createProcessedMicHandle(
  cfg: AudioDeviceConfig
): Promise<ProcessedMicHandle> {
  const rawStream = await acquireRawMicStream(cfg);
  let liveCfg: AudioDeviceConfig = { ...cfg };

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!Ctx) {
    return {
      stream: rawStream,
      rawStream,
      getRawLevel: () => 0,
      getProcessedLevel: () => 0,
      isGateOpen: () => true,
      updateConfig: (next) => {
        liveCfg = { ...next };
      },
      dispose: () => {
        rawStream.getTracks().forEach((t) => t.stop());
      },
    };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctx({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(rawStream);

    // High-pass filter cuts low desk/AC/fan rumble (85 Hz when enabled, 10 Hz bypass)
    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = liveCfg.highPassFilter !== false ? 95 : 10;
    highPass.Q.value = 0.707;

    // Gentle low-pass removes high-frequency static hiss above human speech harmonics
    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = liveCfg.noiseSuppression !== false ? 11500 : 20000;
    lowPass.Q.value = 0.7;

    // Soft dynamics compressor keeps quiet voices clear & prevents sudden mic clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 24;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    const rawAnalyser = ctx.createAnalyser();
    rawAnalyser.fftSize = 256;
    rawAnalyser.smoothingTimeConstant = 0.45;
    const rawBuf = new Uint8Array(rawAnalyser.frequencyBinCount);

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const outAnalyser = ctx.createAnalyser();
    outAnalyser.fftSize = 256;
    outAnalyser.smoothingTimeConstant = 0.45;
    const outBuf = new Uint8Array(outAnalyser.frequencyBinCount);

    const dest = ctx.createMediaStreamDestination();

    source.connect(rawAnalyser);
    source.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(compressor);
    compressor.connect(gateGain);
    gateGain.connect(outAnalyser);
    gateGain.connect(dest);

    let lastRawLevel = 0;
    let lastOutLevel = 0;
    let gateOpen = true;
    let holdUntil = 0;
    let disposed = false;

    const readRmsLevel = (analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(100, Math.round(Math.sqrt(sum / buf.length) * 280));
    };

    const gateTimer = window.setInterval(() => {
      if (disposed || !ctx) return;
      const lvl = readRmsLevel(rawAnalyser, rawBuf);
      lastRawLevel = lvl;

      const gateEnabled = liveCfg.noiseGateEnabled !== false;
      const openThreshold = Math.max(2, Math.min(80, liveCfg.noiseGateThreshold ?? 7));
      const closeThreshold = openThreshold * 0.58; // hysteresis prevents rapid fluttering
      const now = performance.now();

      if (!gateEnabled) {
        gateOpen = true;
        gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.015);
      } else if (lvl >= openThreshold || (gateOpen && lvl >= closeThreshold)) {
        gateOpen = true;
        holdUntil = now + 420; // generous hangover preserves quiet syllable tails
        gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.008);
      } else if (now >= holdUntil) {
        gateOpen = false;
        gateGain.gain.setTargetAtTime(0.06, ctx.currentTime, 0.12);
      }

      lastOutLevel = gateOpen ? readRmsLevel(outAnalyser, outBuf) : Math.round(lvl * 0.06);
    }, 25);

    // Hint WebRTC/Opus encoder that this stream is human speech for optimal bitrate/jitter handling
    try {
      rawStream.getAudioTracks().forEach((t) => {
        if ('contentHint' in t) t.contentHint = 'speech';
      });
      dest.stream.getAudioTracks().forEach((t) => {
        if ('contentHint' in t) t.contentHint = 'speech';
      });
    } catch {
      // ignore unsupported contentHint
    }

    const applyFilterParams = () => {
      if (!ctx) return;
      highPass.frequency.setTargetAtTime(
        liveCfg.highPassFilter !== false ? 95 : 10,
        ctx.currentTime,
        0.02
      );
      lowPass.frequency.setTargetAtTime(
        liveCfg.noiseSuppression !== false ? 11500 : 20000,
        ctx.currentTime,
        0.02
      );
    };

    const useProcessedTrack =
      liveCfg.noiseGateEnabled !== false || liveCfg.highPassFilter !== false;

    return {
      stream: useProcessedTrack ? dest.stream : rawStream,
      rawStream,
      getRawLevel: () => lastRawLevel,
      getProcessedLevel: () => lastOutLevel,
      isGateOpen: () => gateOpen,
      updateConfig: (next) => {
        liveCfg = { ...next };
        applyFilterParams();
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        window.clearInterval(gateTimer);
        try {
          source.disconnect();
          highPass.disconnect();
          lowPass.disconnect();
          compressor.disconnect();
          gateGain.disconnect();
        } catch {
          // ignore
        }
        rawStream.getTracks().forEach((t) => t.stop());
        dest.stream.getTracks().forEach((t) => t.stop());
        if (ctx) {
          void ctx.close().catch(() => {});
          ctx = null;
        }
      },
    };
  } catch {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
    return {
      stream: rawStream,
      rawStream,
      getRawLevel: () => 0,
      getProcessedLevel: () => 0,
      isGateOpen: () => true,
      updateConfig: (next) => {
        liveCfg = { ...next };
      },
      dispose: () => {
        rawStream.getTracks().forEach((t) => t.stop());
      },
    };
  }
}
