import { Globe } from 'lucide-react';
import type { Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';

interface LanguageSelectorProps {
  language: Language;
  onChange: (lang: Language) => void;
  compact?: boolean;
}

export function LanguageSelector({ language, onChange, compact = false }: LanguageSelectorProps) {
  const t = TRANSLATIONS[language];

  return (
    <div
      role="group"
      aria-label={t.language.label}
      className={`inline-flex items-center rounded-lg bg-slate-200/80 dark:bg-[#0D1A36] border border-slate-300/70 dark:border-white/15 p-1 ${
        compact ? 'w-full sm:w-auto' : ''
      }`}
    >
      <span className="hidden sm:inline-flex items-center pl-2 pr-1.5 text-slate-500 dark:text-slate-400" aria-hidden="true">
        <Globe className="w-3.5 h-3.5" />
      </span>
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={language === 'en'}
        className={`flex-1 sm:flex-initial min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3978F6] ${
          language === 'en'
            ? 'bg-[#101B3D] text-white dark:bg-white dark:text-[#071024] shadow-sm'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
        }`}
      >
        {t.language.english}
      </button>
      <button
        type="button"
        onClick={() => onChange('sw')}
        aria-pressed={language === 'sw'}
        className={`flex-1 sm:flex-initial min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3978F6] ${
          language === 'sw'
            ? 'bg-[#101B3D] text-white dark:bg-white dark:text-[#071024] shadow-sm'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
        }`}
      >
        {t.language.swahili}
      </button>
    </div>
  );
}
