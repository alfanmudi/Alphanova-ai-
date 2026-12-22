export type MusicGenre = 'bongo' | 'afrobeat' | 'gospel' | 'hiphop' | 'pop' | 'taarab';

export interface MusicTrackBlueprint {
  genre: MusicGenre;
  bpm: number;
  chords: string[];
}

const CHORD_FREQS: Record<string, number[]> = {
  C: [261.63, 329.63, 392.0],
  Cm: [261.63, 311.13, 392.0],
  D: [293.66, 369.99, 440.0],
  Dm: [293.66, 349.23, 440.0],
  E: [329.63, 415.3, 493.88],
  Em: [329.63, 392.0, 493.88],
  F: [349.23, 440.0, 523.25],
  Fm: [349.23, 415.3, 523.25],
  G: [392.0, 493.88, 587.33],
  Gm: [392.0, 466.16, 587.33],
  A: [440.0, 554.37, 659.25],
  Am: [440.0, 523.25, 659.25],
  B: [493.88, 622.25, 739.99],
  Bm: [493.88, 587.33, 739.99],
  Bb: [466.16, 587.33, 698.46],
  Eb: [311.13, 392.0, 466.16],
  Ab: [415.3, 523.25, 622.25],
};

function getChordNotes(name: string): number[] {
  return CHORD_FREQS[name] ?? CHORD_FREQS.C;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 0.4);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleKick(ctx: BaseAudioContext, dest: AudioNode, time: number, gainAmt = 0.72) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
  gain.gain.setValueAtTime(gainAmt, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.25);
}

function scheduleSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  gainAmt = 0.28
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1900, time);
  filter.Q.setValueAtTime(0.9, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainAmt, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + 0.18);

  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(190, time);
  body.frequency.exponentialRampToValueAtTime(110, time + 0.08);
  bodyGain.gain.setValueAtTime(gainAmt * 0.65, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
  body.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(time);
  body.stop(time + 0.1);
}

function scheduleHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  gainAmt = 0.11,
  open = false
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(7200, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainAmt, time);
  const dur = open ? 0.16 : 0.055;
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + dur + 0.01);
}

function scheduleRim(ctx: BaseAudioContext, dest: AudioNode, time: number, gainAmt = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(920, time);
  osc.frequency.exponentialRampToValueAtTime(420, time + 0.035);
  gain.gain.setValueAtTime(gainAmt, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.06);
}

function scheduleChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freqs: number[],
  time: number,
  duration: number,
  genre: MusicGenre
) {
  const padGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(genre === 'gospel' ? 1400 : genre === 'taarab' ? 2100 : 1800, time);
  padGain.gain.setValueAtTime(0.0001, time);

  if (genre === 'bongo' || genre === 'afrobeat') {
    padGain.gain.linearRampToValueAtTime(0.11, time + 0.015);
    padGain.gain.exponentialRampToValueAtTime(0.018, time + duration * 0.6);
    padGain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  } else {
    padGain.gain.linearRampToValueAtTime(0.09, time + 0.06);
    padGain.gain.exponentialRampToValueAtTime(0.045, time + duration * 0.75);
    padGain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  }

  filter.connect(padGain);
  padGain.connect(dest);

  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    osc.type = genre === 'gospel' ? 'sawtooth' : genre === 'hiphop' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }
}

function scheduleBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  rootFreq: number,
  time: number,
  duration: number
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(rootFreq * 0.25, time);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(340, time);
  gain.gain.setValueAtTime(0.24, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function schedulePluck(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 2, time);
  gain.gain.setValueAtTime(0.09, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

interface GenrePattern {
  kick: number[];
  snare: number[];
  rim: number[];
  hat: number[];
  bassSteps: number[];
  pluckSteps: number[];
}

const GENRE_PATTERNS: Record<MusicGenre, GenrePattern> = {
  bongo: {
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    rim: [3, 10, 15],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    bassSteps: [0, 6, 10, 14],
    pluckSteps: [0, 3, 6, 11, 14],
  },
  afrobeat: {
    kick: [0, 3, 8, 10],
    snare: [4, 12],
    rim: [2, 6, 11, 14],
    hat: [0, 1, 2, 4, 6, 7, 8, 10, 12, 14, 15],
    bassSteps: [0, 3, 8, 10, 13],
    pluckSteps: [0, 3, 6, 8, 12],
  },
  gospel: {
    kick: [0, 8, 10],
    snare: [4, 12],
    rim: [7, 15],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    bassSteps: [0, 8],
    pluckSteps: [0, 4, 8, 12],
  },
  hiphop: {
    kick: [0, 7, 10],
    snare: [4, 12],
    rim: [],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    bassSteps: [0, 7, 10],
    pluckSteps: [0, 11],
  },
  pop: {
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    rim: [14],
    hat: [2, 6, 10, 14],
    bassSteps: [0, 4, 8, 12],
    pluckSteps: [0, 2, 6, 8, 10, 14],
  },
  taarab: {
    kick: [0, 6, 12],
    snare: [],
    rim: [4, 10, 14],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    bassSteps: [0, 8],
    pluckSteps: [0, 2, 4, 7, 10, 12, 14],
  },
};

function scheduleBeatTimeline(
  ctx: BaseAudioContext,
  beatBus: GainNode,
  blueprint: MusicTrackBlueprint,
  startOffsetSec: number,
  totalDurationSec: number
) {
  const bpm = Math.max(68, Math.min(148, blueprint.bpm));
  const stepDur = 60 / bpm / 4; // 16th note duration
  const barDur = stepDur * 16;
  const chords = blueprint.chords.length > 0 ? blueprint.chords : ['C', 'G', 'Am', 'F'];
  const pattern = GENRE_PATTERNS[blueprint.genre] ?? GENRE_PATTERNS.bongo;
  const noiseBuf = createNoiseBuffer(ctx);

  const totalBars = Math.ceil(totalDurationSec / barDur);

  for (let bar = 0; bar < totalBars; bar += 1) {
    const barStart = startOffsetSec + bar * barDur;
    if (barStart >= startOffsetSec + totalDurationSec) break;

    const chordName = chords[bar % chords.length];
    const chordNotes = getChordNotes(chordName);
    const rootNote = chordNotes[0];

    scheduleChord(ctx, beatBus, chordNotes, barStart, Math.min(barDur, totalDurationSec - bar * barDur), blueprint.genre);

    for (let step = 0; step < 16; step += 1) {
      const t = barStart + step * stepDur;
      if (t >= startOffsetSec + totalDurationSec) break;

      if (pattern.kick.includes(step)) {
        scheduleKick(ctx, beatBus, t, blueprint.genre === 'hiphop' ? 0.85 : 0.65);
      }
      if (pattern.snare.includes(step)) {
        scheduleSnare(ctx, beatBus, noiseBuf, t, blueprint.genre === 'pop' ? 0.3 : 0.25);
      }
      if (pattern.rim.includes(step)) {
        scheduleRim(ctx, beatBus, t, 0.19);
      }
      if (pattern.hat.includes(step)) {
        scheduleHat(ctx, beatBus, noiseBuf, t, 0.095, step === 14 && blueprint.genre === 'pop');
      }
      if (pattern.bassSteps.includes(step)) {
        scheduleBass(ctx, beatBus, rootNote, t, stepDur * 3.2);
      }
      if (pattern.pluckSteps.includes(step)) {
        const note = chordNotes[step % chordNotes.length];
        schedulePluck(ctx, beatBus, note, t, stepDur * 2.1);
      }
    }
  }
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}

export async function renderMixedSongToWav(params: {
  blueprint: MusicTrackBlueprint;
  vocalBase64?: string | null;
  beatVolume: number;
  vocalVolume: number;
  includeVocal: boolean;
}): Promise<Blob> {
  const sampleRate = 44100;
  let vocalBuffer: AudioBuffer | null = null;

  if (params.includeVocal && params.vocalBase64) {
    const tempCtx = new AudioContext();
    try {
      vocalBuffer = await tempCtx.decodeAudioData(base64ToArrayBuffer(params.vocalBase64));
    } finally {
      await tempCtx.close().catch(() => {});
    }
  }

  const introSec = 1.6;
  const outroSec = 2.4;
  const totalSec = vocalBuffer ? introSec + vocalBuffer.duration + outroSec : 24;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.9, 0);
  master.gain.setValueAtTime(0.9, Math.max(0, totalSec - 1.8));
  master.gain.linearRampToValueAtTime(0.0001, totalSec);
  master.connect(offline.destination);

  const beatBus = offline.createGain();
  beatBus.gain.setValueAtTime(Math.max(0, Math.min(1, params.beatVolume)) * 0.52, 0);
  beatBus.connect(master);

  scheduleBeatTimeline(offline, beatBus, params.blueprint, 0, totalSec);

  if (vocalBuffer) {
    const vocalSrc = offline.createBufferSource();
    vocalSrc.buffer = vocalBuffer;
    const vocalBus = offline.createGain();
    vocalBus.gain.setValueAtTime(Math.max(0, Math.min(1.4, params.vocalVolume)), 0);
    vocalSrc.connect(vocalBus);
    vocalBus.connect(master);
    vocalSrc.start(introSec);
  }

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

export interface ActiveMusicPlayback {
  stop: () => void;
  durationSec: number;
  setBeatVolume: (v: number) => void;
  setVocalVolume: (v: number) => void;
}

export async function startMusicPlayback(params: {
  blueprint: MusicTrackBlueprint;
  vocalBase64?: string | null;
  beatVolume: number;
  vocalVolume: number;
  includeVocal: boolean;
  onProgress: (elapsedSec: number, durationSec: number) => void;
  onEnded: () => void;
}): Promise<ActiveMusicPlayback> {
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  let vocalBuffer: AudioBuffer | null = null;
  if (params.includeVocal && params.vocalBase64) {
    vocalBuffer = await ctx.decodeAudioData(base64ToArrayBuffer(params.vocalBase64));
  }

  const introSec = vocalBuffer ? 1.5 : 0;
  const outroSec = vocalBuffer ? 2.2 : 0;
  const durationSec = vocalBuffer ? introSec + vocalBuffer.duration + outroSec : 32;

  const master = ctx.createGain();
  const startAt = ctx.currentTime + 0.08;
  master.gain.setValueAtTime(0.9, startAt);
  master.gain.setValueAtTime(0.9, startAt + Math.max(0, durationSec - 1.6));
  master.gain.linearRampToValueAtTime(0.0001, startAt + durationSec);
  master.connect(ctx.destination);

  const beatBus = ctx.createGain();
  beatBus.gain.setValueAtTime(Math.max(0, Math.min(1, params.beatVolume)) * 0.52, startAt);
  beatBus.connect(master);

  scheduleBeatTimeline(ctx, beatBus, params.blueprint, startAt, durationSec);

  let vocalBus: GainNode | null = null;
  if (vocalBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = vocalBuffer;
    vocalBus = ctx.createGain();
    vocalBus.gain.setValueAtTime(Math.max(0, Math.min(1.4, params.vocalVolume)), startAt);
    src.connect(vocalBus);
    vocalBus.connect(master);
    src.start(startAt + introSec);
  }

  let stopped = false;
  const timer = window.setInterval(() => {
    if (stopped) return;
    const elapsed = Math.max(0, ctx.currentTime - startAt);
    params.onProgress(Math.min(durationSec, elapsed), durationSec);
    if (elapsed >= durationSec) {
      cleanup();
      params.onEnded();
    }
  }, 100);

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    void ctx.close().catch(() => {});
  };

  return {
    durationSec,
    stop: cleanup,
    setBeatVolume: (v: number) => {
      if (!stopped) {
        beatBus.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.52, ctx.currentTime, 0.04);
      }
    },
    setVocalVolume: (v: number) => {
      if (!stopped && vocalBus) {
        vocalBus.gain.setTargetAtTime(Math.max(0, Math.min(1.4, v)), ctx.currentTime, 0.04);
      }
    },
  };
}
