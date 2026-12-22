import { WifiOff } from 'lucide-react';
import type { Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  language: Language;
}

export function OfflineIndicator({ language }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  const t = TRANSLATIONS[language].pwa;

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-950/95 border-b border-amber-400/30 text-amber-100 px-4 py-2 flex items-center justify-center gap-2 text-xs sm:text-sm shrink-0"
    >
      <WifiOff className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
      <p className="leading-snug">
        <span className="font-semibold text-white">{t.offlineTitle}.</span>{' '}
        <span className="text-amber-100/90">{t.offlineBody}</span>
      </p>
    </div>
  );
}
