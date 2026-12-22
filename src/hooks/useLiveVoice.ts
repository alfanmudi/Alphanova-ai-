import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../types/chat';
import type { LipSyncFrame } from '../types/avatar';
import { getStreamingWordHint, SILENT_LIP_SYNC_FRAME } from '../utils/lipSync';
import { resolveDefaultVoiceProfile, type VoiceProfileId } from '../utils/cesiCapabilities';
import {
  calculateRmsLevel,
  downsampleToPcm16Base64,
  PcmAudioPlayer,
} from '../utils/pcmAudio';

export type LiveVoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export type VoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export interface VoiceTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

function getMicErrorMessage(err: unknown, language: Language): string {
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return language === 'sw'
      ? 'Ruhusa ya maikrofoni imekataliwa. Tafadhali ruhusu maikrofoni kwenye mipangilio ya kivinjari chako.'
      : 'Microphone permission was denied. Please allow microphone access in your browser settings.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return language === 'sw'
      ? 'Hakuna maikrofoni iliyopatikana kwenye kifaa hiki.'
      : 'No microphone was detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return language === 'sw'
      ? 'Maikrofoni inatumika na programu nyingine. Tafadhali ifunge kisha jaribu tena.'
      : 'Your microphone is already in use by another app. Close it and try again.';
  }
  return language === 'sw'
    ? 'Imeshindwa kuanzisha maikrofoni. Hakikisha uko kwenye HTTPS na ujaribu tena.'
    : 'Could not access the microphone. Ensure you are on HTTPS and try again.';
}

function createEntryId(): string {
  return `vt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useLiveVoice(
  language: Language,
  conversationContext?: string,
  authToken?: string | null,
  defaultVoice: VoiceName = 'Kore'
) {
  const [status, setStatus] = useState<LiveVoiceStatus>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [voice, setVoiceState] = useState<VoiceName>(defaultVoice);
  const [voiceProfile, setVoiceProfileState] = useState<VoiceProfileId>(() =>
    resolveDefaultVoiceProfile(language)
  );
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [lipSyncFrame, setLipSyncFrame] = useState<LipSyncFrame>(SILENT_LIP_SYNC_FRAME);
  const [transcript, setTranscript] = useState<VoiceTranscriptEntry[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);

  const mutedRef = useRef(false);
  const statusRef = useRef<LiveVoiceStatus>('idle');
  const languageRef = useRef<Language>(language);
  const voiceRef = useRef<VoiceName>(defaultVoice);
  const voiceProfileRef = useRef<VoiceProfileId>(resolveDefaultVoiceProfile(language));
  const contextRef = useRef<string>(conversationContext ?? '');
  const authTokenRef = useRef<string | null>(authToken ?? null);
  const userDraftRef = useRef('');
  const assistantDraftRef = useRef('');
  const isAiSpeakingRef = useRef(false);
  const isCleaningUpRef = useRef(false);

  statusRef.current = status;
  languageRef.current = language;
  voiceRef.current = voice;
  voiceProfileRef.current = voiceProfile;
  contextRef.current = conversationContext ?? '';
  authTokenRef.current = authToken ?? null;

  const commitDrafts = useCallback((forceAssistant = false) => {
    const userText = userDraftRef.current.trim();
    const assistantText = assistantDraftRef.current.trim();

    if (userText) {
      setTranscript((prev) => [
        ...prev,
        { id: createEntryId(), role: 'user', text: userText, createdAt: Date.now() },
      ]);
      userDraftRef.current = '';
      setLiveUserDraft('');
    }
    if (assistantText && forceAssistant) {
      setTranscript((prev) => [
        ...prev,
        { id: createEntryId(), role: 'assistant', text: assistantText, createdAt: Date.now() },
      ]);
      assistantDraftRef.current = '';
      setLiveAssistantDraft('');
    }
  }, []);

  const teardown = useCallback(
    (nextStatus: LiveVoiceStatus = 'idle') => {
      if (isCleaningUpRef.current) return;
      isCleaningUpRef.current = true;

      commitDrafts(true);

      if (processorRef.current) {
        try {
          processorRef.current.onaudioprocess = null;
          processorRef.current.disconnect();
        } catch {
          // Ignore disconnect error
        }
        processorRef.current = null;
      }

      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // Ignore disconnect error
        }
        sourceNodeRef.current = null;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop error
          }
        }
        streamRef.current = null;
      }

      if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
        void inputCtxRef.current.close().catch(() => {});
      }
      inputCtxRef.current = null;

      if (playerRef.current) {
        void playerRef.current.close();
        playerRef.current = null;
      }

      if (wsRef.current) {
        const socket = wsRef.current;
        wsRef.current = null;
        try {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'close' }));
          }
          socket.close();
        } catch {
          // Ignore close error
        }
      }

      isAiSpeakingRef.current = false;
      setAudioLevel(0);
      setLipSyncFrame(SILENT_LIP_SYNC_FRAME);
      setStatus(nextStatus);
      isCleaningUpRef.current = false;
    },
    [commitDrafts]
  );

  const stop = useCallback(() => {
    setError(null);
    teardown('idle');
  }, [teardown]);

  const interrupt = useCallback(() => {
    playerRef.current?.stop();
    isAiSpeakingRef.current = false;
    if (statusRef.current === 'speaking') {
      setStatus('listening');
    }
    setAudioLevel(0);
    setLipSyncFrame(SILENT_LIP_SYNC_FRAME);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) {
        setAudioLevel(0);
      }
      return next;
    });
  }, []);

  const switchLanguage = useCallback((nextLang: Language) => {
    languageRef.current = nextLang;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'language', language: nextLang }));
    }
  }, []);

  const setVoice = useCallback((nextVoice: VoiceName) => {
    voiceRef.current = nextVoice;
    setVoiceState(nextVoice);
  }, []);

  const setVoiceProfile = useCallback((nextProfile: VoiceProfileId) => {
    voiceProfileRef.current = nextProfile;
    setVoiceProfileState(nextProfile);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'voiceProfile', profile: nextProfile }));
    }
  }, []);

  const start = useCallback(async (overrideVoice?: VoiceName) => {
    if (statusRef.current === 'connecting' || statusRef.current === 'listening' || statusRef.current === 'speaking') {
      return;
    }

    setError(null);
    setTranscript([]);
    userDraftRef.current = '';
    assistantDraftRef.current = '';
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    mutedRef.current = false;
    setIsMuted(false);
    setStatus('connecting');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(
        languageRef.current === 'sw'
          ? 'Kivinjari hiki hakiauni maikrofoni ya moja kwa moja.'
          : 'This browser does not support live microphone access.'
      );
      setStatus('error');
      return;
    }

    let mediaStream: MediaStream;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = mediaStream;
    } catch (err) {
      setError(getMicErrorMessage(err, languageRef.current));
      setStatus('error');
      return;
    }

    const player = new PcmAudioPlayer({
      onSpeakingChange: (speaking) => {
        isAiSpeakingRef.current = speaking;
        if (!speaking) {
          setLipSyncFrame(SILENT_LIP_SYNC_FRAME);
        }
        if (statusRef.current === 'listening' || statusRef.current === 'speaking') {
          setStatus(speaking ? 'speaking' : 'listening');
        }
      },
      onLevel: (level) => {
        if (isAiSpeakingRef.current) {
          setAudioLevel(level);
        }
      },
      onLipSync: (frame) => {
        if (isAiSpeakingRef.current) {
          setLipSyncFrame(frame);
        }
      },
      getWordHint: () => getStreamingWordHint(assistantDraftRef.current),
    });
    playerRef.current = player;

    try {
      await player.ensureContext();
    } catch {
      // Output context will resume on first audio chunk
    }

    const activeVoice = overrideVoice ?? voiceRef.current;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live-voice?language=${encodeURIComponent(
      languageRef.current
    )}&voice=${encodeURIComponent(activeVoice)}&voiceProfile=${encodeURIComponent(
      voiceProfileRef.current
    )}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    const startMicStreaming = async () => {
      if (!streamRef.current) return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx();
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }

      const source = inputCtx.createMediaStreamSource(streamRef.current);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      sourceNodeRef.current = source;
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        if (mutedRef.current) return;
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;

        const channelData = event.inputBuffer.getChannelData(0);
        const rms = calculateRmsLevel(channelData);
        if (!isAiSpeakingRef.current) {
          setAudioLevel(rms);
        }

        const pcmBase64 = downsampleToPcm16Base64(channelData, inputCtx.sampleRate);
        if (pcmBase64) {
          socket.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
        }
      };
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        };

        if (msg.type === 'ready') {
          if (authTokenRef.current) {
            ws.send(JSON.stringify({ type: 'auth', token: authTokenRef.current }));
          }
          if (contextRef.current.trim()) {
            ws.send(JSON.stringify({ type: 'context', text: contextRef.current.trim() }));
          }
          setStatus('listening');
          void startMicStreaming().catch((err) => {
            setError(getMicErrorMessage(err, languageRef.current));
            teardown('error');
          });
        } else if (msg.type === 'audio' && msg.data) {
          player.enqueueBase64(msg.data);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          userDraftRef.current += msg.text;
          setLiveUserDraft(userDraftRef.current);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          if (userDraftRef.current.trim()) {
            commitDrafts(false);
          }
          assistantDraftRef.current += msg.text;
          setLiveAssistantDraft(assistantDraftRef.current);
        } else if (msg.type === 'interrupted') {
          player.stop();
          commitDrafts(true);
          setStatus('listening');
        } else if (msg.type === 'turnComplete') {
          commitDrafts(true);
        } else if (msg.type === 'error') {
          setError(
            msg.message ||
              (languageRef.current === 'sw'
                ? 'Hitilafu ya sauti imetokea.'
                : 'A voice session error occurred.')
          );
          teardown('error');
        } else if (msg.type === 'closed') {
          if (statusRef.current !== 'error' && statusRef.current !== 'idle') {
            teardown('idle');
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      if (statusRef.current !== 'idle' && statusRef.current !== 'error') {
        setError(
          languageRef.current === 'sw'
            ? 'Muunganisho wa sauti umeshindikana. Tafadhali jaribu tena.'
            : 'Could not connect to the live voice server. Please try again.'
        );
        teardown('error');
      }
    };

    ws.onclose = () => {
      if (statusRef.current === 'connecting' || statusRef.current === 'listening' || statusRef.current === 'speaking') {
        teardown('idle');
      }
    };
  }, [commitDrafts, teardown]);

  useEffect(() => {
    return () => {
      teardown('idle');
    };
  }, [teardown]);

  return {
    status,
    isMuted,
    voice,
    voiceProfile,
    error,
    audioLevel,
    lipSyncFrame,
    transcript,
    liveUserDraft,
    liveAssistantDraft,
    start,
    stop,
    toggleMute,
    interrupt,
    switchLanguage,
    setVoice,
    setVoiceProfile,
  };
}
