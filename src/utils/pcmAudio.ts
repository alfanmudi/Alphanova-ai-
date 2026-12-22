import type { LipSyncFrame } from '../types/avatar';
import {
  analyzeAnalyserToLipSync,
  createLipSyncSmootherState,
  SILENT_LIP_SYNC_FRAME,
  type LipSyncSmootherState,
  type WordVisemeHint,
} from './lipSync';

export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;

/**
 * Downsample Float32 audio samples from the browser's hardware sample rate
 * (often 44.1kHz or 48kHz on Android/iOS/desktop) down to exact 16kHz PCM16 LE
 * encoded as base64 for Gemini Live API.
 */
export function downsampleToPcm16Base64(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = LIVE_INPUT_SAMPLE_RATE
): string {
  if (input.length === 0) return '';

  let samples: Float32Array;
  if (Math.abs(inputSampleRate - targetSampleRate) < 1) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetSampleRate;
    const outputLength = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(outputLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outputLength) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
        accum += input[i];
        count += 1;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
  }

  const pcmBytes = new Uint8Array(samples.length * 2);
  const view = new DataView(pcmBytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < pcmBytes.length; i += chunkSize) {
    const sub = pcmBytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

/**
 * Compute normalized RMS audio energy (0..1) from a Float32 buffer.
 */
export function calculateRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / samples.length);
  return Math.min(1, rms * 3.5);
}

/**
 * Decode base64 raw 16-bit PCM little-endian bytes (24kHz mono) into Float32 samples.
 */
export function decodePcm16Base64(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(len / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const floatSamples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    floatSamples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floatSamples;
}

/**
 * Gapless 24kHz PCM player backed by Web Audio API with real-time AnalyserNode
 * lip-sync telemetry and instant interrupt/stop support.
 */
export class PcmAudioPlayer {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private rafId: number | null = null;
  private smootherState: LipSyncSmootherState = createLipSyncSmootherState();
  private onSpeakingChange?: (speaking: boolean) => void;
  private onLevel?: (level: number) => void;
  private onLipSync?: (frame: LipSyncFrame) => void;
  private getWordHint?: () => WordVisemeHint | null;

  constructor(callbacks?: {
    onSpeakingChange?: (speaking: boolean) => void;
    onLevel?: (level: number) => void;
    onLipSync?: (frame: LipSyncFrame) => void;
    getWordHint?: () => WordVisemeHint | null;
  }) {
    this.onSpeakingChange = callbacks?.onSpeakingChange;
    this.onLevel = callbacks?.onLevel;
    this.onLipSync = callbacks?.onLipSync;
    this.getWordHint = callbacks?.getWordHint;
  }

  private ensureAnalyser(ctx: AudioContext): AnalyserNode {
    if (!this.analyser || this.analyser.context !== ctx) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.22;
      analyser.connect(ctx.destination);
      this.analyser = analyser;
    }
    return this.analyser;
  }

  private startSamplingLoop(): void {
    if (this.rafId !== null) return;
    const tick = (now: number) => {
      if (this.activeSources.size === 0 || !this.analyser || !this.context) {
        this.rafId = null;
        this.onLevel?.(0);
        this.onLipSync?.(SILENT_LIP_SYNC_FRAME);
        return;
      }

      const wordHint = this.getWordHint ? this.getWordHint() : null;
      const frame = analyzeAnalyserToLipSync(
        this.analyser,
        this.context.sampleRate,
        this.smootherState,
        now,
        wordHint
      );
      this.onLevel?.(frame.level);
      this.onLipSync?.(frame);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopSamplingLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.smootherState = createLipSyncSmootherState();
  }

  public async ensureContext(): Promise<AudioContext> {
    if (!this.context || this.context.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.context = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
      this.ensureAnalyser(this.context);
    }
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    return this.context;
  }

  public enqueueBase64(base64: string): void {
    const samples = decodePcm16Base64(base64);
    if (samples.length === 0) return;

    if (!this.context || this.context.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.context = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
    }

    const ctx = this.context;
    const analyser = this.ensureAnalyser(ctx);
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const buffer = ctx.createBuffer(1, samples.length, LIVE_OUTPUT_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.04;
    }

    const wasEmpty = this.activeSources.size === 0;
    this.activeSources.add(source);
    if (wasEmpty) {
      this.onSpeakingChange?.(true);
      this.startSamplingLoop();
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.stopSamplingLoop();
        this.onSpeakingChange?.(false);
        this.onLevel?.(0);
        this.onLipSync?.(SILENT_LIP_SYNC_FRAME);
      }
    };

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
  }

  public stop(): void {
    this.stopSamplingLoop();
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.context && this.context.state !== 'closed') {
      this.nextStartTime = this.context.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    this.onSpeakingChange?.(false);
    this.onLevel?.(0);
    this.onLipSync?.(SILENT_LIP_SYNC_FRAME);
  }

  public async close(): Promise<void> {
    this.stop();
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.analyser = null;
    }
    if (this.context && this.context.state !== 'closed') {
      try {
        await this.context.close();
      } catch {
        // Ignore close error
      }
    }
    this.context = null;
  }
}
