import type { ActiveView, Language } from '../types/chat';

export type VoiceCommandMatch =
  | { type: 'navigate'; view: ActiveView; label: string }
  | { type: 'new-chat'; label: string }
  | { type: 'music'; label: string }
  | { type: 'voice'; label: string }
  | null;

export function matchVoiceCommand(transcript: string, language: Language): VoiceCommandMatch {
  const lower = transcript.trim().toLowerCase();
  if (!lower) return null;

  if (/(where am i|my location|niko wapi|eneo langu)/.test(lower)) {
    return {
      type: 'navigate',
      view: 'location',
      label: language === 'sw' ? 'Kufungua Utambuzi wa Eneo' : 'Opening Location Determination',
    };
  }

  if (
    /\b(open|go to|fungua|nenda)\b/.test(lower) ||
    /\b(anza chat|new chat|chat mpya)\b/.test(lower) ||
    /\b(imba muziki|open music|music studio)\b/.test(lower)
  ) {
    if (/(image|photo|studio|picha|hariri|tengeneza picha)/.test(lower)) {
      return {
        type: 'navigate',
        view: 'image-studio',
        label: language === 'sw' ? 'Kufungua Studio ya Picha' : 'Opening Image Studio',
      };
    }
    if (/(social|whatsapp|instagram|facebook|tiktok|youtube|mitandao|biashara)/.test(lower)) {
      return {
        type: 'navigate',
        view: 'social',
        label: language === 'sw' ? 'Kufungua Social Media Manager' : 'Opening Social Media Manager',
      };
    }
    if (/(agent|wakala|planner|mipango|kazi)/.test(lower)) {
      return {
        type: 'navigate',
        view: 'agent',
        label: language === 'sw' ? 'Kufungua AI Agent' : 'Opening AI Agent',
      };
    }
    if (/(location|gps|map|eneo|ramani|mahali)/.test(lower)) {
      return {
        type: 'navigate',
        view: 'location',
        label: language === 'sw' ? 'Kufungua Utambuzi wa Eneo' : 'Opening Location Determination',
      };
    }
    if (/(history|historia)/.test(lower)) {
      return {
        type: 'navigate',
        view: 'history',
        label: language === 'sw' ? 'Kufungua Historia' : 'Opening History',
      };
    }
    if (/(music|muziki|imba|song|wimbo)/.test(lower)) {
      return {
        type: 'music',
        label: language === 'sw' ? 'Kufungua Studio ya Muziki' : 'Opening Music Studio',
      };
    }
    if (/(new chat|chat mpya|anza chat)/.test(lower)) {
      return {
        type: 'new-chat',
        label: language === 'sw' ? 'Kuanzisha Chat Mpya' : 'Starting a New Chat',
      };
    }
  }

  return null;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoiceDictation(options: {
  language: Language;
  onResult: (text: string) => void;
  onError?: (msg: string) => void;
  onEnd?: () => void;
}): (() => void) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    options.onError?.(
      options.language === 'sw'
        ? 'Kivinjari hiki hakiungi mkono kuandika kwa sauti. Tumia Chrome au Edge.'
        : 'Speech-to-text is not supported in this browser. Try Chrome or Edge.'
    );
    return null;
  }

  try {
    const recognition = new Ctor();
    recognition.lang = options.language === 'sw' ? 'sw-TZ' : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (text) options.onResult(text);
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed') {
        options.onError?.(
          options.language === 'sw'
            ? 'Ruhusa ya kipaza sauti imekataliwa.'
            : 'Microphone permission was denied.'
        );
      }
    };
    recognition.onend = () => options.onEnd?.();
    recognition.start();
    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    };
  } catch {
    options.onEnd?.();
    return null;
  }
}
