import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import type { Language } from '../types/chat';
import type { VoiceName } from '../hooks/useLiveVoice';
import { resolveDefaultVoiceProfile, type VoiceProfileId } from '../utils/cesiCapabilities';
import { TRANSLATIONS } from '../i18n/translations';
import {
  analyzeAnalyserToLipSync,
  buildWordVisemeTimeline,
  computeLipSyncFromMetrics,
  createLipSyncSmootherState,
  sampleWordVisemeAt,
  SILENT_LIP_SYNC_FRAME,
  ttsLipSyncBus,
} from '../utils/lipSync';

interface VoiceListenButtonProps {
  text: string;
  language: Language;
  voice?: VoiceName;
  voiceProfile?: VoiceProfileId;
}

export function VoiceListenButton({
  text,
  language,
  voice = 'Kore',
  voiceProfile,
}: VoiceListenButtonProps) {
  const t = TRANSLATIONS[language].voice;
  const sourceId = useId();
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const cachedBytesRef = useRef<{ key: string; bytes: Uint8Array<ArrayBuffer>; mimeType: string } | null>(null);
  const isPlayingRef = useRef(false);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    isPlayingRef.current = false;
    stopRaf();

    if (bufferSourceRef.current) {
      try {
        bufferSourceRef.current.onended = null;
        bufferSourceRef.current.stop();
        bufferSourceRef.current.disconnect();
      } catch {
        // Already stopped
      }
      bufferSourceRef.current = null;
    }

    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.pause();
      fallbackAudioRef.current.currentTime = 0;
    }

    if (ttsLipSyncBus.getSnapshot().sourceId === sourceId) {
      ttsLipSyncBus.emit({
        speaking: false,
        frame: SILENT_LIP_SYNC_FRAME,
        sourceId: null,
      });
    }
    setState('idle');
  }, [sourceId, stopRaf]);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (analyserRef.current) {
        try {
          analyserRef.current.disconnect();
        } catch {
          // Ignore
        }
        analyserRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (fallbackAudioRef.current) {
        const src = fallbackAudioRef.current.src;
        fallbackAudioRef.current = null;
        if (src && src.startsWith('blob:')) {
          URL.revokeObjectURL(src);
        }
      }
    };
  }, [stopPlayback]);

  const playBytesWithLipSync = useCallback(
    async (bytes: Uint8Array<ArrayBuffer>, mimeType: string) => {
      stopPlayback();
      const visemeTimeline = buildWordVisemeTimeline(text);

      // Primary path: Web Audio AnalyserNode + word-viseme alignment for realistic jaw motion
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        // decodeAudioData detaches the buffer, so pass a fresh copy
        const copy = bytes.slice();
        const audioBuffer = await ctx.decodeAudioData(copy.buffer);

        if (!analyserRef.current || analyserRef.current.context !== ctx) {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          analyser.smoothingTimeConstant = 0.22;
          analyser.connect(ctx.destination);
          analyserRef.current = analyser;
        }

        const analyser = analyserRef.current;
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(analyser);
        bufferSourceRef.current = source;

        const smoother = createLipSyncSmootherState();
        const startedAtCtx = ctx.currentTime;
        const duration = Math.max(0.05, audioBuffer.duration);
        isPlayingRef.current = true;
        setState('playing');

        source.onended = () => {
          if (bufferSourceRef.current === source) {
            bufferSourceRef.current = null;
          }
          isPlayingRef.current = false;
          stopRaf();
          if (ttsLipSyncBus.getSnapshot().sourceId === sourceId) {
            ttsLipSyncBus.emit({
              speaking: false,
              frame: SILENT_LIP_SYNC_FRAME,
              sourceId: null,
            });
          }
          setState('idle');
        };

        const tick = (now: number) => {
          if (!isPlayingRef.current) {
            rafRef.current = null;
            return;
          }
          const progress = Math.min(1, Math.max(0, (ctx.currentTime - startedAtCtx) / duration));
          const wordHint = sampleWordVisemeAt(visemeTimeline, progress);
          const frame = analyzeAnalyserToLipSync(analyser, ctx.sampleRate, smoother, now, wordHint);
          ttsLipSyncBus.emit({ speaking: true, frame, sourceId });
          rafRef.current = window.requestAnimationFrame(tick);
        };

        source.start(0);
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      } catch {
        // Fallback to HTMLAudioElement if decodeAudioData fails on unusual codec
      }

      const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      if (!fallbackAudioRef.current) {
        fallbackAudioRef.current = new Audio();
      }
      const audio = fallbackAudioRef.current;
      if (audio.src && audio.src.startsWith('blob:')) {
        URL.revokeObjectURL(audio.src);
      }
      const fallbackSmoother = createLipSyncSmootherState();
      const runFallbackTick = (now: number) => {
        if (!isPlayingRef.current || audio.paused || audio.ended) {
          rafRef.current = null;
          return;
        }
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        if (dur > 0) {
          const progress = Math.min(1, Math.max(0, audio.currentTime / dur));
          const hint = sampleWordVisemeAt(visemeTimeline, progress);
          const synthLevel = hint && !hint.isClosure ? 0.16 + hint.openTarget * 0.12 : 0.04;
          const frame = computeLipSyncFromMetrics(
            {
              rawRms: synthLevel,
              rawLow: hint ? hint.roundTarget * 0.65 : 0.1,
              rawMid: hint ? hint.openTarget * 0.72 : 0.1,
              rawHigh: hint && hint.viseme === 'mid' ? 0.55 : 0.12,
              wordHint: hint,
            },
            fallbackSmoother,
            now
          );
          ttsLipSyncBus.emit({ speaking: true, frame, sourceId });
        }
        rafRef.current = window.requestAnimationFrame(runFallbackTick);
      };
      audio.onended = () => {
        isPlayingRef.current = false;
        stopRaf();
        if (ttsLipSyncBus.getSnapshot().sourceId === sourceId) {
          ttsLipSyncBus.emit({
            speaking: false,
            frame: SILENT_LIP_SYNC_FRAME,
            sourceId: null,
          });
        }
        setState('idle');
      };
      audio.onerror = () => {
        isPlayingRef.current = false;
        stopRaf();
        setState('error');
      };
      audio.src = url;
      isPlayingRef.current = true;
      setState('playing');
      try {
        await audio.play();
        rafRef.current = window.requestAnimationFrame(runFallbackTick);
      } catch {
        isPlayingRef.current = false;
        stopRaf();
        setState('error');
      }
    },
    [sourceId, stopPlayback, stopRaf, text]
  );

  const handleClick = async () => {
    if (state === 'playing') {
      stopPlayback();
      return;
    }
    if (state === 'loading') return;

    const effectiveProfile = voiceProfile ?? resolveDefaultVoiceProfile(language);
    const cacheKey = `${language}:${voice}:${effectiveProfile}:${text}`;
    if (cachedBytesRef.current && cachedBytesRef.current.key === cacheKey) {
      await playBytesWithLipSync(cachedBytesRef.current.bytes, cachedBytesRef.current.mimeType);
      return;
    }

    setState('loading');
    try {
      const response = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          voice,
          voiceProfile: effectiveProfile,
        }),
      });

      if (!response.ok) {
        throw new Error('TTS request failed');
      }

      const data = (await response.json()) as { audio?: string; mimeType?: string };
      if (!data.audio) {
        throw new Error('No audio returned');
      }

      const binary = atob(data.audio);
      const buffer = new ArrayBuffer(binary.length);
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const mimeType = data.mimeType || 'audio/wav';
      cachedBytesRef.current = { key: cacheKey, bytes, mimeType };

      await playBytesWithLipSync(bytes, mimeType);
    } catch {
      setState('error');
      window.setTimeout(() => setState('idle'), 2500);
    }
  };

  return (
    <button
      type="button"
      onClick={() => {
        void handleClick();
      }}
      aria-label={state === 'playing' ? t.stopAudio : t.listen}
      title={state === 'error' ? t.audioError : state === 'playing' ? t.stopAudio : t.listen}
      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
        state === 'playing'
          ? 'bg-[#3978F6]/20 text-white border border-[#3978F6]/50'
          : state === 'error'
          ? 'text-red-300 hover:bg-white/10'
          : 'text-slate-300 hover:text-white hover:bg-white/10'
      }`}
    >
      {state === 'loading' ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
      ) : state === 'playing' ? (
        <Square className="w-3 h-3 fill-current" aria-hidden="true" />
      ) : (
        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      <span>
        {state === 'loading'
          ? t.loadingAudio
          : state === 'playing'
          ? t.stopAudio
          : state === 'error'
          ? t.audioError
          : t.listen}
      </span>
    </button>
  );
}
