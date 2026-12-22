import type { AvatarLipWeights, AvatarViseme, LipSyncFrame } from '../types/avatar';

export const SILENT_WEIGHTS: AvatarLipWeights = {
  rest: 1,
  mid: 0,
  open: 0,
  round: 0,
};

export const SILENT_LIP_SYNC_FRAME: LipSyncFrame = {
  level: 0,
  viseme: 'rest',
  jawOpen: 0,
  roundness: 0,
  weights: SILENT_WEIGHTS,
  headPitch: 0,
  mouthVelocity: 0,
  lowBand: 0,
  midBand: 0,
  highBand: 0,
};

export interface WordVisemeSegment {
  viseme: 'rest' | 'mid' | 'open' | 'round';
  openTarget: number;
  roundTarget: number;
  start: number;
  end: number;
  isClosure: boolean;
}

export interface WordVisemeHint {
  viseme: 'rest' | 'mid' | 'open' | 'round';
  openTarget: number;
  roundTarget: number;
  /** Strength of phonetic cue (0 = none, 1 = strong closed bilabial or rounded vowel) */
  confidence: number;
  /** True when the current character is a bilabial (m, b, p) or pause closure */
  isClosure: boolean;
}

export interface AcousticMetricsInput {
  /** Raw time-domain RMS amplitude (0..1 typical range before adaptive gain) */
  rawRms: number;
  /** Normalized low band energy (120–620 Hz: F0 + F1 rounded vowels o, u) */
  rawLow: number;
  /** Normalized mid band energy (620–1850 Hz: F1/F2 open vowels a, e) */
  rawMid: number;
  /** Normalized high band energy (1850–4800 Hz: fricatives / i / consonants) */
  rawHigh: number;
  /** Optional phonetic hint synchronized to the spoken word */
  wordHint?: WordVisemeHint | null;
}

export interface LipSyncSmootherState {
  level: number;
  fastEnv: number;
  slowEnv: number;
  peakRms: number;
  jawOpen: number;
  roundness: number;
  headPitch: number;
  lowBand: number;
  midBand: number;
  highBand: number;
  prevJawOpen: number;
  weights: AvatarLipWeights;
  lastViseme: AvatarViseme;
  lastSwitchAt: number;
  lastSampleAt: number;
  timeDomainBuf: Float32Array<ArrayBuffer> | null;
  freqBuf: Uint8Array<ArrayBuffer> | null;
}

export function createLipSyncSmootherState(): LipSyncSmootherState {
  return {
    level: 0,
    fastEnv: 0,
    slowEnv: 0,
    peakRms: 0.14,
    jawOpen: 0,
    roundness: 0,
    headPitch: 0,
    lowBand: 0,
    midBand: 0,
    highBand: 0,
    prevJawOpen: 0,
    weights: { ...SILENT_WEIGHTS },
    lastViseme: 'rest',
    lastSwitchAt: 0,
    lastSampleAt: 0,
    timeDomainBuf: null,
    freqBuf: null,
  };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Strip markdown syntax so word-viseme timelines align tightly with spoken words.
 */
export function stripMarkdownForLipSync(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>#-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize 4 frame weights so they stay in [0,1] and sum cleanly to 1.
 */
export function normalizeWeights(raw: AvatarLipWeights): AvatarLipWeights {
  const rest = Math.max(0, raw.rest);
  const mid = Math.max(0, raw.mid);
  const open = Math.max(0, raw.open);
  const round = Math.max(0, raw.round);
  const total = rest + mid + open + round;
  if (total <= 1e-5) {
    return { rest: 1, mid: 0, open: 0, round: 0 };
  }
  return {
    rest: rest / total,
    mid: mid / total,
    open: open / total,
    round: round / total,
  };
}

/**
 * Classify a Kiswahili/English character or digraph into an articulated lip target.
 */
function classifyPhonemeToken(token: string): {
  viseme: 'rest' | 'mid' | 'open' | 'round';
  openTarget: number;
  roundTarget: number;
  durationWeight: number;
  isClosure: boolean;
} {
  if (/^[.!?;:]$/.test(token)) {
    return { viseme: 'rest', openTarget: 0, roundTarget: 0, durationWeight: 2.1, isClosure: true };
  }
  if (/^[,—–]$/.test(token)) {
    return { viseme: 'rest', openTarget: 0, roundTarget: 0, durationWeight: 1.35, isClosure: true };
  }
  if (/^\s+$/.test(token)) {
    return { viseme: 'rest', openTarget: 0.06, roundTarget: 0, durationWeight: 0.52, isClosure: true };
  }
  // Bilabial closures (lips physically meet: m, b, p)
  if (token === 'm' || token === 'b' || token === 'p') {
    return { viseme: 'rest', openTarget: 0.04, roundTarget: 0.1, durationWeight: 0.62, isClosure: true };
  }
  // Rounded vowels & glides (o, u, oo, uu, w)
  if (token === 'oo' || token === 'uu') {
    return { viseme: 'round', openTarget: 0.52, roundTarget: 1, durationWeight: 2.1, isClosure: false };
  }
  if (token === 'o' || token === 'u') {
    return { viseme: 'round', openTarget: 0.5, roundTarget: 0.92, durationWeight: 1.4, isClosure: false };
  }
  if (token === 'w') {
    return { viseme: 'round', openTarget: 0.28, roundTarget: 0.88, durationWeight: 0.8, isClosure: false };
  }
  // Open vowels (jaw drops clearly downward: a, aa, e, ee)
  if (token === 'aa') {
    return { viseme: 'open', openTarget: 1, roundTarget: 0, durationWeight: 2.1, isClosure: false };
  }
  if (token === 'a') {
    return { viseme: 'open', openTarget: 0.96, roundTarget: 0, durationWeight: 1.5, isClosure: false };
  }
  if (token === 'ee') {
    return { viseme: 'open', openTarget: 0.78, roundTarget: 0, durationWeight: 1.9, isClosure: false };
  }
  if (token === 'e') {
    return { viseme: 'open', openTarget: 0.72, roundTarget: 0, durationWeight: 1.35, isClosure: false };
  }
  // Close/spread vowels (i, ii, y)
  if (token === 'ii') {
    return { viseme: 'mid', openTarget: 0.42, roundTarget: 0, durationWeight: 1.85, isClosure: false };
  }
  if (token === 'i' || token === 'y') {
    return { viseme: 'mid', openTarget: 0.38, roundTarget: 0, durationWeight: 1.28, isClosure: false };
  }
  // Fricatives & labiodentals (f, v, sh, ch, s, z)
  if (token === 'sh' || token === 'ch' || token === 'th' || token === 'ng' || token === 'ny') {
    return { viseme: 'mid', openTarget: 0.26, roundTarget: 0.16, durationWeight: 0.8, isClosure: false };
  }
  if (token === 'f' || token === 'v') {
    return { viseme: 'mid', openTarget: 0.18, roundTarget: 0.08, durationWeight: 0.65, isClosure: false };
  }
  // General consonants (t, d, k, g, l, r, n, h, s, z, j, c, q, x)
  return { viseme: 'mid', openTarget: 0.3, roundTarget: 0.04, durationWeight: 0.62, isClosure: false };
}

/**
 * Build a normalized [0..1] word-to-viseme articulation timeline from spoken
 * Kiswahili or English text so lip movement opens/closes on real syllables.
 */
export function buildWordVisemeTimeline(text: string): WordVisemeSegment[] {
  const cleaned = stripMarkdownForLipSync(text).toLowerCase();
  if (!cleaned) return [];

  const tokens: string[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1] ?? '';
    const pair = ch + next;
    if (
      pair === 'aa' ||
      pair === 'ee' ||
      pair === 'ii' ||
      pair === 'oo' ||
      pair === 'uu' ||
      pair === 'sh' ||
      pair === 'ch' ||
      pair === 'th' ||
      pair === 'ng' ||
      pair === 'ny'
    ) {
      tokens.push(pair);
      i += 1;
      continue;
    }
    if (/[a-z0-9\s.,!?;:—–]/.test(ch)) {
      if (/\d/.test(ch)) {
        // Treat digits as spoken syllable beats
        tokens.push('a');
      } else {
        tokens.push(ch);
      }
    }
  }

  if (tokens.length === 0) return [];

  const classified = tokens.map(classifyPhonemeToken);
  const totalWeight = classified.reduce((sum, item) => sum + item.durationWeight, 0);
  if (totalWeight <= 0) return [];

  const segments: WordVisemeSegment[] = [];
  let cursor = 0;
  for (const item of classified) {
    const span = item.durationWeight / totalWeight;
    segments.push({
      viseme: item.viseme,
      openTarget: item.openTarget,
      roundTarget: item.roundTarget,
      start: cursor,
      end: cursor + span,
      isClosure: item.isClosure,
    });
    cursor += span;
  }

  return segments;
}

/**
 * Sample the current articulated word shape at normalized playback progress (0..1).
 */
export function sampleWordVisemeAt(
  timeline: WordVisemeSegment[],
  progress: number
): WordVisemeHint | null {
  if (timeline.length === 0) return null;
  const p = clamp01(progress);

  let idx = timeline.length - 1;
  for (let i = 0; i < timeline.length; i++) {
    if (p <= timeline[i].end) {
      idx = i;
      break;
    }
  }

  const cur = timeline[idx];
  const prev = timeline[Math.max(0, idx - 1)];
  const next = timeline[Math.min(timeline.length - 1, idx + 1)];
  const span = Math.max(1e-5, cur.end - cur.start);
  const localT = clamp01((p - cur.start) / span);

  // Smoothly ease across phoneme boundaries so lips glide rather than snap
  let openTarget = cur.openTarget;
  let roundTarget = cur.roundTarget;
  if (localT < 0.25 && prev !== cur) {
    const blend = smoothstep(0, 0.25, localT);
    openTarget = prev.openTarget + (cur.openTarget - prev.openTarget) * blend;
    roundTarget = prev.roundTarget + (cur.roundTarget - prev.roundTarget) * blend;
  } else if (localT > 0.78 && next !== cur) {
    const blend = smoothstep(0.78, 1, localT);
    openTarget = cur.openTarget + (next.openTarget - cur.openTarget) * blend;
    roundTarget = cur.roundTarget + (next.roundTarget - cur.roundTarget) * blend;
  }

  return {
    viseme: cur.viseme,
    openTarget: clamp01(openTarget),
    roundTarget: clamp01(roundTarget),
    confidence: cur.isClosure ? 0.78 : cur.viseme === 'round' ? 0.72 : 0.6,
    isClosure: cur.isClosure,
  };
}

/**
 * Derive a lightweight phonetic hint from the trailing streamed characters of a
 * live voice transcript so live speech gains natural lip closures and rounding.
 */
export function getStreamingWordHint(text: string): WordVisemeHint | null {
  const cleaned = stripMarkdownForLipSync(text).toLowerCase();
  if (!cleaned) return null;
  const tail = cleaned.slice(-3);
  const lastTwo = tail.slice(-2);
  const token =
    lastTwo === 'oo' ||
    lastTwo === 'uu' ||
    lastTwo === 'aa' ||
    lastTwo === 'ee' ||
    lastTwo === 'ii' ||
    lastTwo === 'sh' ||
    lastTwo === 'ch' ||
    lastTwo === 'th' ||
    lastTwo === 'ng' ||
    lastTwo === 'ny'
      ? lastTwo
      : tail.slice(-1);

  const info = classifyPhonemeToken(token);
  return {
    viseme: info.viseme,
    openTarget: info.openTarget,
    roundTarget: info.roundTarget,
    confidence: info.isClosure ? 0.58 : info.viseme === 'round' ? 0.52 : 0.42,
    isClosure: info.isClosure,
  };
}

/**
 * Pure acoustic + phonetic lip-sync solver (unit-testable with zero DOM APIs).
 * Produces continuous jaw opening, lip rounding, cross-blend frame weights,
 * and subtle organic head pitch synchronized to actual speech syllables.
 */
export function computeLipSyncFromMetrics(
  input: AcousticMetricsInput,
  state: LipSyncSmootherState,
  nowMs: number
): LipSyncFrame {
  const dtMs =
    state.lastSampleAt > 0
      ? Math.max(8, Math.min(80, nowMs - state.lastSampleAt))
      : 16.7;
  state.lastSampleAt = nowMs;
  const dtScale = dtMs / 16.7;

  // 1) Adaptive dynamic range tracker (prevents quiet speech staying shut or loud speech pinned open)
  const rawRms = clamp01(input.rawRms);
  if (rawRms > state.peakRms) {
    state.peakRms = state.peakRms + (rawRms - state.peakRms) * 0.45;
  } else {
    // Gently decay peak back toward natural baseline (~0.13)
    const decayRate = Math.min(1, 0.012 * dtScale);
    state.peakRms = Math.max(0.11, state.peakRms - (state.peakRms - Math.max(0.11, rawRms)) * decayRate);
  }

  const normalizedGain = 1 / Math.max(0.11, state.peakRms * 1.08);
  const scaledRms = clamp01(rawRms * normalizedGain);

  // 2) Dual-envelope syllable tracking (detects up/down dips between syllables & words)
  const fastAlpha = scaledRms > state.fastEnv ? 0.72 : 0.52;
  const slowAlpha = scaledRms > state.slowEnv ? 0.18 : 0.11;
  state.fastEnv += (scaledRms - state.fastEnv) * (1 - Math.pow(1 - fastAlpha, dtScale));
  state.slowEnv += (scaledRms - state.slowEnv) * (1 - Math.pow(1 - slowAlpha, dtScale));

  const bandSmooth = (prev: number, next: number) => {
    const a = next > prev ? 0.66 : 0.46;
    return prev + (clamp01(next) - prev) * (1 - Math.pow(1 - a, dtScale));
  };

  state.lowBand = bandSmooth(state.lowBand, input.rawLow);
  state.midBand = bandSmooth(state.midBand, input.rawMid);
  state.highBand = bandSmooth(state.highBand, input.rawHigh);
  state.level = state.fastEnv;

  // Silence gate: ALWAYS close cleanly when speech stops (zero fake idle movement)
  if (state.level < 0.045) {
    const closeAlpha = 1 - Math.pow(1 - 0.56, dtScale);
    state.jawOpen = state.jawOpen < 0.015 ? 0 : state.jawOpen * (1 - closeAlpha);
    state.roundness = state.roundness < 0.015 ? 0 : state.roundness * (1 - closeAlpha);
    state.headPitch = Math.abs(state.headPitch) < 0.04 ? 0 : state.headPitch * (1 - closeAlpha * 0.7);
    const velocity = Math.max(-1, Math.min(1, (state.jawOpen - state.prevJawOpen) * 4));
    state.prevJawOpen = state.jawOpen;

    state.weights = normalizeWeights({
      rest: 1 - state.jawOpen * 0.5,
      mid: state.jawOpen * 0.5,
      open: 0,
      round: 0,
    });
    state.lastViseme = state.jawOpen < 0.08 ? 'rest' : 'mid';
    state.lastSwitchAt = nowMs;

    return {
      level: state.level,
      viseme: state.lastViseme,
      jawOpen: state.jawOpen,
      roundness: state.roundness,
      weights: state.weights,
      headPitch: state.headPitch,
      mouthVelocity: velocity,
      lowBand: state.lowBand,
      midBand: state.midBand,
      highBand: state.highBand,
    };
  }

  // 3) Compute syllable crest vs trough factor so lips visibly pump open-close-open-close!
  const syllableRatio = state.fastEnv / Math.max(0.06, state.slowEnv);
  const troughDip =
    syllableRatio < 0.88
      ? clamp01((0.88 - syllableRatio) / 0.42) // closing smoothly inside syllable dip
      : 0;
  const crestBoost =
    syllableRatio > 1.06
      ? clamp01((syllableRatio - 1.06) / 0.55) // opening clearly on syllable peak
      : 0;

  // 4) Acoustic vowel targets (open a/e vs rounded o/u vs spread i/consonant)
  const formantTotal = Math.max(0.06, state.lowBand + state.midBand + state.highBand);
  const roundedBias = state.lowBand / Math.max(0.05, state.midBand + state.highBand * 0.55);
  const acousticRound = clamp01(
    (roundedBias - 0.92) * 0.92 * smoothstep(0.08, 0.34, state.lowBand)
  );
  const openEnergy = clamp01(
    state.level * 0.72 + (state.midBand / formantTotal) * 0.46 + crestBoost * 0.32 - troughDip * 0.58
  );

  let targetJaw = clamp01(openEnergy - acousticRound * 0.22);
  let targetRound = acousticRound;

  // 5) Fuse spoken word phonetic hint when available (closes lips on m/b/p, rounds on o/u, drops jaw on a/e)
  const hint = input.wordHint;
  if (hint && hint.confidence > 0) {
    const c = clamp01(hint.confidence);
    if (hint.isClosure) {
      // Pull jaw gently upward toward closed lips without fighting loud sustained vowels
      const closureStrength = c * (0.48 + troughDip * 0.42);
      targetJaw = targetJaw * (1 - closureStrength) + hint.openTarget * closureStrength;
      targetRound = targetRound * (1 - c * 0.5) + hint.roundTarget * (c * 0.5);
    } else {
      const scaledOpen = hint.openTarget * clamp01(0.45 + state.level * 0.75 + crestBoost * 0.25);
      targetJaw = targetJaw * (1 - c * 0.58) + scaledOpen * (c * 0.58);
      targetRound = targetRound * (1 - c * 0.65) + hint.roundTarget * (c * 0.65);
    }
  }

  // Ensure crisp dynamic motion on active speech
  targetJaw = clamp01(targetJaw * (1 - troughDip * 0.36));

  // Snappy asymmetrical jaw inertia (fast drop down on vowels, firm rise up on consonants)
  const jawRate = targetJaw > state.jawOpen ? 0.76 : 0.62;
  const roundRate = targetRound > state.roundness ? 0.64 : 0.52;
  state.jawOpen += (targetJaw - state.jawOpen) * (1 - Math.pow(1 - jawRate, dtScale));
  state.roundness += (targetRound - state.roundness) * (1 - Math.pow(1 - roundRate, dtScale));

  const mouthVelocity = Math.max(-1, Math.min(1, (state.jawOpen - state.prevJawOpen) * 4.5));
  state.prevJawOpen = state.jawOpen;

  // 6) Derive continuous photorealistic frame cross-blend weights summing to 1
  const j = state.jawOpen;
  const r = state.roundness;

  const restW = clamp01(1 - smoothstep(0.05, 0.42, j) - r * 0.55);
  const roundW = clamp01(r * smoothstep(0.14, 0.42, j + r * 0.35) * 1.15);
  const openW = clamp01(smoothstep(0.36, 0.84, j) * (1 - roundW * 0.68));
  const midW = clamp01(
    Math.sin(clamp01(j) * Math.PI) * (1 - roundW * 0.65) +
      (1 - restW - openW - roundW) * 0.5
  );

  const weights = normalizeWeights({
    rest: restW,
    mid: midW,
    open: openW,
    round: roundW,
  });

  // 7) Subtle organic head nod / pitch driven by syllable stress & jaw motion
  const targetPitch = Math.max(
    -1.6,
    Math.min(2.2, (state.jawOpen - 0.25) * 2.1 + crestBoost * 0.9 - troughDip * 0.5)
  );
  const pitchAlpha = 1 - Math.pow(1 - 0.22, dtScale);
  state.headPitch += (targetPitch - state.headPitch) * pitchAlpha;

  // 8) Dominant discrete viseme (for compatibility / blink gating / debugging)
  const ordered: Array<[AvatarViseme, number]> = [
    ['rest', weights.rest],
    ['mid', weights.mid],
    ['open', weights.open],
    ['round', weights.round],
  ];
  ordered.sort((a, b) => b[1] - a[1]);
  const candidate = ordered[0][0];

  const minHoldMs = candidate === 'rest' ? 18 : 28;
  if (candidate !== state.lastViseme && nowMs - state.lastSwitchAt >= minHoldMs) {
    state.lastViseme = candidate;
    state.lastSwitchAt = nowMs;
  }

  return {
    level: state.level,
    viseme: state.lastViseme,
    jawOpen: state.jawOpen,
    roundness: state.roundness,
    weights,
    headPitch: state.headPitch,
    mouthVelocity,
    lowBand: state.lowBand,
    midBand: state.midBand,
    highBand: state.highBand,
  };
}

/**
 * Compute real-time lip-sync viseme, jaw articulation & cross-blend weights from
 * an active Web Audio AnalyserNode connected to the AI speech output.
 */
export function analyzeAnalyserToLipSync(
  analyser: AnalyserNode,
  sampleRate: number,
  state: LipSyncSmootherState,
  nowMs: number = performance.now(),
  wordHint: WordVisemeHint | null = null
): LipSyncFrame {
  const fftSize = analyser.fftSize;
  const binCount = analyser.frequencyBinCount;

  if (!state.timeDomainBuf || state.timeDomainBuf.length !== fftSize) {
    state.timeDomainBuf = new Float32Array(new ArrayBuffer(fftSize * 4));
  }
  if (!state.freqBuf || state.freqBuf.length !== binCount) {
    state.freqBuf = new Uint8Array(new ArrayBuffer(binCount));
  }

  analyser.getFloatTimeDomainData(state.timeDomainBuf);
  analyser.getByteFrequencyData(state.freqBuf);

  // 1) True time-domain RMS amplitude
  let sumSq = 0;
  for (let i = 0; i < fftSize; i++) {
    const s = state.timeDomainBuf[i];
    sumSq += s * s;
  }
  const rawRms = Math.sqrt(sumSq / fftSize);

  // 2) Calibrated speech formant band energies (supports male & female voices)
  const hzPerBin = sampleRate / fftSize;
  const avgBand = (minHz: number, maxHz: number): number => {
    const start = Math.max(0, Math.floor(minHz / hzPerBin));
    const end = Math.min(binCount - 1, Math.ceil(maxHz / hzPerBin));
    if (end < start) return 0;
    let sum = 0;
    for (let i = start; i <= end; i++) {
      sum += state.freqBuf![i];
    }
    return Math.min(1, (sum / ((end - start + 1) * 255)) * 1.75);
  };

  return computeLipSyncFromMetrics(
    {
      rawRms,
      rawLow: avgBand(120, 620),
      rawMid: avgBand(620, 1850),
      rawHigh: avgBand(1850, 4800),
      wordHint,
    },
    state,
    nowMs
  );
}

/**
 * Lightweight pub/sub bus so any message "Listen" TTS playback drives the
 * human avatar's mouth movements in real time without prop drilling.
 */
export interface TtsLipSyncSnapshot {
  speaking: boolean;
  frame: LipSyncFrame;
  sourceId: string | null;
}

type TtsListener = (snapshot: TtsLipSyncSnapshot) => void;

class TtsLipSyncBus {
  private listeners = new Set<TtsListener>();
  private snapshot: TtsLipSyncSnapshot = {
    speaking: false,
    frame: SILENT_LIP_SYNC_FRAME,
    sourceId: null,
  };

  subscribe(listener: TtsListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(next: TtsLipSyncSnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  getSnapshot(): TtsLipSyncSnapshot {
    return this.snapshot;
  }
}

export const ttsLipSyncBus = new TtsLipSyncBus();
