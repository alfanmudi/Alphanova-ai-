import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AVATAR_PROFILES,
  type AvatarExpressionCommand,
  type AvatarGender,
  type AvatarViseme,
  type LipSyncFrame,
} from '../types/avatar';
import { SILENT_LIP_SYNC_FRAME } from '../utils/lipSync';

export type HumanAvatarMode = 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted';

interface HumanAvatarProps {
  gender: AvatarGender;
  mode?: HumanAvatarMode;
  /** Real-time audio lip-sync frame computed from Web Audio AnalyserNode */
  lipSync?: LipSyncFrame;
  /** Normalized microphone energy (0..1) while user is speaking */
  micLevel?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'stage' | 'fullscreen';
  /** Allow natural eye blinking (default true) */
  blinkEnabled?: boolean;
  /** Optional subtle smiling expression when idle/listening (default true) */
  expressive?: boolean;
  /** Show live status aura ring (listening/speaking/thinking) */
  showRing?: boolean;
  /** Triggered facial expression command (laugh, smile, blink, surprise) */
  expressionCommand?: AvatarExpressionCommand | null;
  /** Incremented each time a command is triggered so repeating commands still replay */
  expressionSeq?: number;
  /** Alt text label for screen readers */
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<HumanAvatarProps['size']>, string> = {
  xs: 'w-9 h-9 rounded-full',
  sm: 'w-12 h-12 rounded-xl',
  md: 'w-20 h-20 rounded-2xl',
  lg: 'w-32 h-32 rounded-2xl',
  stage: 'w-56 h-56 sm:w-64 sm:h-64 md:w-72 md:h-72 rounded-3xl',
  fullscreen:
    'w-[min(94vw,620px)] h-[min(74dvh,640px)] max-h-[82dvh] rounded-[2rem] shadow-2xl',
};

const ALL_VISEMES: AvatarViseme[] = [
  'rest',
  'blink',
  'smile',
  'laugh',
  'surprise',
  'mid',
  'open',
  'round',
];

/**
 * Photorealistic animated human avatar driven by:
 * - 8 pixel-aligned photorealistic portrait frames (rest, blink, smile, laugh, surprise, mid, open, round)
 * - Natural randomized eye blinking (with occasional natural double-blink)
 * - Command reactions (laugh, smile, blink, surprise)
 * - Gentle alive breathing & listening warmth
 * - TRUE voice-synchronized lip movement from Web Audio AnalyserNode (zero fake looping!)
 */
export function HumanAvatar({
  gender,
  mode = 'idle',
  lipSync = SILENT_LIP_SYNC_FRAME,
  micLevel = 0,
  size = 'md',
  blinkEnabled = true,
  expressive = true,
  showRing = true,
  expressionCommand = null,
  expressionSeq = 0,
  label,
  className = '',
}: HumanAvatarProps) {
  const profile = AVATAR_PROFILES[gender];
  const [isBlinking, setIsBlinking] = useState(false);
  const [isWarmSmiling, setIsWarmSmiling] = useState(false);
  const [activeCommandFrame, setActiveCommandFrame] = useState<AvatarViseme | null>(null);
  const [activeMotionClass, setActiveMotionClass] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);
  const blinkTimeoutRef = useRef<number | null>(null);
  const smileTimeoutRef = useRef<number | null>(null);
  const commandTimersRef = useRef<number[]>([]);

  // Detect prefers-reduced-motion cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Preload all 8 expression frames for the selected avatar so frame swaps are instant (0ms)
  useEffect(() => {
    ALL_VISEMES.forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = profile.frames[key];
    });
  }, [profile]);

  // Execute explicit expression commands (laugh, smile, blink, surprise)
  useEffect(() => {
    commandTimersRef.current.forEach((id) => window.clearTimeout(id));
    commandTimersRef.current = [];

    if (!expressionCommand || expressionSeq === 0) {
      setActiveCommandFrame(null);
      setActiveMotionClass('');
      return;
    }

    const pushTimer = (fn: () => void, ms: number) => {
      commandTimersRef.current.push(window.setTimeout(fn, ms));
    };

    if (expressionCommand === 'blink') {
      // Distinct, natural double-blink reaction
      setActiveMotionClass('');
      setActiveCommandFrame('blink');
      pushTimer(() => setActiveCommandFrame('rest'), 160);
      pushTimer(() => setActiveCommandFrame('blink'), 310);
      pushTimer(() => setActiveCommandFrame(null), 490);
    } else if (expressionCommand === 'laugh') {
      setActiveCommandFrame('laugh');
      setActiveMotionClass('avatar-laugh-bounce');
      pushTimer(() => {
        setActiveCommandFrame('smile');
        setActiveMotionClass('');
      }, 2100);
      pushTimer(() => setActiveCommandFrame(null), 2800);
    } else if (expressionCommand === 'surprise') {
      setActiveCommandFrame('surprise');
      setActiveMotionClass('avatar-surprise-pop');
      pushTimer(() => {
        setActiveCommandFrame(null);
        setActiveMotionClass('');
      }, 2100);
    } else if (expressionCommand === 'smile') {
      setActiveMotionClass('');
      setActiveCommandFrame('smile');
      pushTimer(() => setActiveCommandFrame(null), 3000);
    }

    return () => {
      commandTimersRef.current.forEach((id) => window.clearTimeout(id));
      commandTimersRef.current = [];
    };
  }, [expressionCommand, expressionSeq]);

  // Natural randomized eye blinking (with occasional authentic double-blink)
  useEffect(() => {
    if (!blinkEnabled) {
      setIsBlinking(false);
      return;
    }

    let cancelled = false;
    const clearTimer = () => {
      if (blinkTimeoutRef.current !== null) {
        window.clearTimeout(blinkTimeoutRef.current);
        blinkTimeoutRef.current = null;
      }
    };

    const scheduleBlink = (delayMs: number) => {
      clearTimer();
      blinkTimeoutRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);

        blinkTimeoutRef.current = window.setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);

          // ~16% chance of a natural quick double-blink
          if (Math.random() < 0.16) {
            blinkTimeoutRef.current = window.setTimeout(() => {
              if (cancelled) return;
              setIsBlinking(true);
              blinkTimeoutRef.current = window.setTimeout(() => {
                if (cancelled) return;
                setIsBlinking(false);
                scheduleBlink(2800 + Math.random() * 3400);
              }, 115);
            }, 130);
          } else {
            scheduleBlink(2800 + Math.random() * 3400);
          }
        }, 135);
      }, delayMs);
    };

    scheduleBlink(1600 + Math.random() * 2400);

    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [blinkEnabled, gender]);

  // Subtle natural smiling rhythm while idle or listening attentively
  useEffect(() => {
    if (!expressive || mode === 'speaking' || mode === 'muted') {
      setIsWarmSmiling(false);
      return;
    }

    if (mode === 'listening') {
      setIsWarmSmiling(true);
      return;
    }

    let cancelled = false;
    const cycleSmile = (show: boolean, ms: number) => {
      if (smileTimeoutRef.current !== null) {
        window.clearTimeout(smileTimeoutRef.current);
      }
      smileTimeoutRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setIsWarmSmiling(show);
        cycleSmile(!show, show ? 2600 + Math.random() * 2200 : 3800 + Math.random() * 3600);
      }, ms);
    };

    cycleSmile(true, 900 + Math.random() * 1400);

    return () => {
      cancelled = true;
      if (smileTimeoutRef.current !== null) {
        window.clearTimeout(smileTimeoutRef.current);
      }
    };
  }, [expressive, mode]);

  // Resolve the active photorealistic frame:
  // Explicit user expression command takes visible priority; otherwise speaking
  // strictly follows real-time Web Audio + word-viseme lip-sync output!
  const isContinuousSpeaking = mode === 'speaking' && !activeCommandFrame;
  const canBlinkWhileSpeaking = lipSync.jawOpen < 0.24 && lipSync.roundness < 0.24;

  const activeFrame: AvatarViseme = useMemo(() => {
    if (activeCommandFrame) {
      return activeCommandFrame;
    }
    if (mode === 'speaking') {
      if (isBlinking && canBlinkWhileSpeaking) {
        return 'blink';
      }
      return lipSync.viseme;
    }
    if (isBlinking) {
      return 'blink';
    }
    if (isWarmSmiling) {
      return 'smile';
    }
    return 'rest';
  }, [activeCommandFrame, canBlinkWhileSpeaking, isBlinking, isWarmSmiling, lipSync.viseme, mode]);

  // Natural shoulder-anchored speech head nod/pitch driven by real jaw/syllable cadence
  const motionStyle = useMemo(() => {
    if (reducedMotion || activeMotionClass) return undefined;
    if (mode === 'speaking' && (lipSync.level > 0.025 || lipSync.jawOpen > 0.025)) {
      const nodDown = Math.min(3.2, lipSync.jawOpen * 2.8 + lipSync.level * 1.1);
      const pitchDeg = Math.max(-1.6, Math.min(2.2, lipSync.headPitch || 0));
      const scale = 1.015 + Math.min(0.024, lipSync.jawOpen * 0.018 + lipSync.level * 0.014);
      return {
        transformOrigin: '50% 84%',
        transform: `perspective(680px) translate3d(0, ${nodDown.toFixed(2)}px, 0) rotateX(${pitchDeg.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
      };
    }
    if (mode === 'listening' && micLevel > 0.05) {
      const scale = 1.015 + Math.min(0.018, micLevel * 0.025);
      return {
        transformOrigin: '50% 84%',
        transform: `scale(${scale.toFixed(4)})`,
      };
    }
    return undefined;
  }, [activeMotionClass, lipSync.headPitch, lipSync.jawOpen, lipSync.level, micLevel, mode, reducedMotion]);

  const isFullscreen = size === 'fullscreen';
  const isCompact = size === 'xs' || size === 'sm';

  const ringClass = !showRing
    ? 'border-white/15'
    : mode === 'speaking'
    ? 'border-[#3978F6]/90 shadow-[0_0_48px_rgba(57,120,246,0.52)]'
    : mode === 'listening'
    ? 'border-[#19BFA5]/90 shadow-[0_0_42px_rgba(25,191,165,0.44)]'
    : mode === 'thinking'
    ? 'border-[#8B5CF6]/90 shadow-[0_0_42px_rgba(139,92,246,0.44)]'
    : isFullscreen
    ? 'border-white/25 shadow-[0_24px_80px_rgba(11,20,48,0.65)]'
    : 'border-white/20';

  const auraScale =
    mode === 'speaking'
      ? 1 + Math.min(0.15, lipSync.jawOpen * 0.14 + lipSync.level * 0.12)
      : mode === 'listening'
      ? 1 + Math.min(0.1, micLevel * 0.2)
      : 1;

  const speechWeights = lipSync.weights ?? { rest: 1, mid: 0, open: 0, round: 0 };

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      role="img"
      aria-label={label ?? profile.label.en}
      data-viseme={activeFrame}
      data-jaw={lipSync.jawOpen.toFixed(2)}
      data-mode={mode}
    >
      {/* Reactive speaking/listening aura */}
      {showRing && !isCompact && (mode === 'speaking' || mode === 'listening' || mode === 'thinking') && (
        <div
          aria-hidden="true"
          style={{
            transform: reducedMotion ? undefined : `scale(${auraScale.toFixed(3)})`,
          }}
          className={`absolute -inset-2.5 pointer-events-none transition-transform duration-75 ease-out ${
            mode === 'speaking'
              ? 'bg-[#3978F6]/22 ring-2 ring-[#3978F6]/50'
              : mode === 'listening'
              ? 'bg-[#19BFA5]/18 ring-2 ring-[#19BFA5]/45'
              : 'bg-[#8B5CF6]/18 ring-2 ring-[#8B5CF6]/45 animate-pulse'
          } ${isFullscreen ? 'rounded-[2.4rem]' : size === 'stage' ? 'rounded-[2rem]' : 'rounded-2xl'}`}
        />
      )}

      {/* Main Frame Container */}
      <div
        className={`relative overflow-hidden bg-[#101B3D] border-2 transition-colors duration-200 ${SIZE_CLASSES[size]} ${ringClass}`}
      >
        <div
          style={motionStyle}
          className={`relative w-full h-full will-change-transform ${
            activeMotionClass
              ? activeMotionClass
              : mode === 'speaking'
              ? ''
              : !reducedMotion && (mode === 'idle' || mode === 'listening')
              ? 'avatar-breathe'
              : ''
          }`}
        >
          {ALL_VISEMES.map((visemeKey) => {
            if (isContinuousSpeaking && !(isBlinking && canBlinkWhileSpeaking)) {
              // Continuous 60fps cross-blending across pixel-aligned photorealistic mouth frames:
              // base `rest` stays solid underneath so there is zero flash or dark seam, while
              // `mid`, `open`, and `round` smoothly rise and fall matching syllable articulation.
              let layerOpacity = 0;
              let zClass = 'z-[1]';
              if (visemeKey === 'rest') {
                layerOpacity = 1;
                zClass = 'z-[1]';
              } else if (visemeKey === 'mid') {
                layerOpacity = Math.min(1, speechWeights.mid * 1.15);
                zClass = 'z-[2]';
              } else if (visemeKey === 'round') {
                layerOpacity = Math.min(1, speechWeights.round * 1.2);
                zClass = 'z-[3]';
              } else if (visemeKey === 'open') {
                layerOpacity = Math.min(1, speechWeights.open * 1.22);
                zClass = 'z-[4]';
              }
              return (
                <img
                  key={visemeKey}
                  src={profile.frames[visemeKey]}
                  alt=""
                  draggable={false}
                  loading="eager"
                  decoding="async"
                  style={{ opacity: layerOpacity }}
                  className={`absolute inset-0 w-full h-full object-cover object-top pointer-events-none will-change-[opacity] ${zClass}`}
                />
              );
            }

            const isVisible = activeFrame === visemeKey;
            const transitionSpeed =
              visemeKey === 'blink' ? 'duration-[55ms]' : 'duration-150';
            return (
              <img
                key={visemeKey}
                src={profile.frames[visemeKey]}
                alt=""
                draggable={false}
                loading="eager"
                decoding="async"
                className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity ease-linear pointer-events-none ${transitionSpeed} ${
                  isVisible ? 'opacity-100 z-[2]' : 'opacity-0 z-[1]'
                }`}
              />
            );
          })}
        </div>

        {/* Subtle bottom studio vignette so avatar integrates cleanly with gradient backdrop */}
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t pointer-events-none z-[5] ${
            isFullscreen ? 'h-1/5 from-[#101B3D]/70 to-transparent' : 'h-1/4 from-[#101B3D]/55 to-transparent'
          }`}
        />
      </div>
    </div>
  );
}
