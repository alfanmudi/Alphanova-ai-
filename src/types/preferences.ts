import type { ChatMode, Language } from './chat';

export type ThemeMode = 'dark' | 'light' | 'system';

export type ColorTheme = 'alphanova' | 'ocean' | 'royal' | 'emerald';

export type FontScale = 'sm' | 'md' | 'lg';

export interface UserPreferences {
  themeMode: ThemeMode;
  colorTheme: ColorTheme;
  fontScale: FontScale;
  highContrast: boolean;
  reducedMotion: boolean;
  customAbout: string;
  customResponseStyle: string;
  memoryEnabled: boolean;
  defaultChatMode: ChatMode;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  themeMode: 'dark',
  colorTheme: 'alphanova',
  fontScale: 'md',
  highContrast: false,
  reducedMotion: false,
  customAbout: '',
  customResponseStyle: '',
  memoryEnabled: true,
  defaultChatMode: 'fast',
};

export const PREFERENCES_STORAGE_KEY = 'alphanova_ai_prefs_v1';

export interface ThemePresetMeta {
  id: ColorTheme;
  label: Record<Language, string>;
  description: Record<Language, string>;
  swatches: [string, string, string, string];
  gradient: string;
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'alphanova',
    label: {
      en: 'ALPHANOVA Nova',
      sw: 'ALPHANOVA Nova',
    },
    description: {
      en: 'Electric Blue, Purple, Cyan & Gold',
      sw: 'Bluu, Zambarau, Sayani na Dhahabu',
    },
    swatches: ['#3978F6', '#8B5CF6', '#22D3EE', '#FBBF24'],
    gradient: 'linear-gradient(135deg, #3978F6 0%, #8B5CF6 55%, #22D3EE 100%)',
  },
  {
    id: 'ocean',
    label: {
      en: 'Ocean Cyan',
      sw: 'Bahari Sayani',
    },
    description: {
      en: 'Cyan, Electric Blue & Emerald',
      sw: 'Sayani, Bluu na Zumaridi',
    },
    swatches: ['#06B6D4', '#2563EB', '#19BFA5', '#38BDF8'],
    gradient: 'linear-gradient(135deg, #2563EB 0%, #06B6D4 60%, #19BFA5 100%)',
  },
  {
    id: 'royal',
    label: {
      en: 'Royal Gold',
      sw: 'Zambarau Dhahabu',
    },
    description: {
      en: 'Purple, Indigo & Warm Gold',
      sw: 'Zambarau, Bluu Nzito na Dhahabu',
    },
    swatches: ['#8B5CF6', '#4F46E5', '#FBBF24', '#3978F6'],
    gradient: 'linear-gradient(135deg, #6D28D9 0%, #8B5CF6 58%, #FBBF24 100%)',
  },
  {
    id: 'emerald',
    label: {
      en: 'Emerald Aurora',
      sw: 'Zumaridi Aurora',
    },
    description: {
      en: 'Emerald Green, Cyan & Gold',
      sw: 'Kijani Zumaridi, Sayani na Dhahabu',
    },
    swatches: ['#19BFA5', '#22D3EE', '#3978F6', '#FBBF24'],
    gradient: 'linear-gradient(135deg, #10B981 0%, #19BFA5 52%, #22D3EE 100%)',
  },
];

export function loadStoredPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const themeMode: ThemeMode =
      parsed.themeMode === 'light' || parsed.themeMode === 'dark' || parsed.themeMode === 'system'
        ? parsed.themeMode
        : DEFAULT_USER_PREFERENCES.themeMode;
    const colorTheme: ColorTheme =
      parsed.colorTheme === 'alphanova' ||
      parsed.colorTheme === 'ocean' ||
      parsed.colorTheme === 'royal' ||
      parsed.colorTheme === 'emerald'
        ? parsed.colorTheme
        : DEFAULT_USER_PREFERENCES.colorTheme;
    const fontScale: FontScale =
      parsed.fontScale === 'sm' || parsed.fontScale === 'md' || parsed.fontScale === 'lg'
        ? parsed.fontScale
        : DEFAULT_USER_PREFERENCES.fontScale;
    const highContrast =
      typeof parsed.highContrast === 'boolean'
        ? parsed.highContrast
        : DEFAULT_USER_PREFERENCES.highContrast;
    const reducedMotion =
      typeof parsed.reducedMotion === 'boolean'
        ? parsed.reducedMotion
        : DEFAULT_USER_PREFERENCES.reducedMotion;
    const customAbout = typeof parsed.customAbout === 'string' ? parsed.customAbout.slice(0, 1200) : '';
    const customResponseStyle =
      typeof parsed.customResponseStyle === 'string' ? parsed.customResponseStyle.slice(0, 1200) : '';
    const memoryEnabled =
      typeof parsed.memoryEnabled === 'boolean' ? parsed.memoryEnabled : true;
    const validModes: ChatMode[] = ['fast', 'reasoning', 'search', 'research', 'canvas'];
    const defaultChatMode: ChatMode = validModes.includes(parsed.defaultChatMode as ChatMode)
      ? (parsed.defaultChatMode as ChatMode)
      : 'fast';
    return {
      themeMode,
      colorTheme,
      fontScale,
      highContrast,
      reducedMotion,
      customAbout,
      customResponseStyle,
      memoryEnabled,
      defaultChatMode,
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable
  }
}

export function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  }
  return mode;
}

export function applyPreferencesToDocument(prefs: UserPreferences): 'dark' | 'light' {
  const effective = resolveEffectiveTheme(prefs.themeMode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.toggle('dark', effective === 'dark');
    root.classList.toggle('light', effective === 'light');
    root.dataset.theme = prefs.colorTheme;
    root.dataset.fontScale = prefs.fontScale;
    root.classList.toggle('high-contrast', prefs.highContrast);
    root.classList.toggle('reduced-motion', prefs.reducedMotion);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', effective === 'dark' ? '#071024' : '#F3F5FA');
    }
  }
  return effective;
}
