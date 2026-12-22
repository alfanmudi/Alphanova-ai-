import { Crown, Menu, User, X } from 'lucide-react';
import type { ActiveView, AuthUser, Language } from '../types/chat';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { NotificationsPanel } from './NotificationsPanel';

interface HeaderProps {
  activeView: ActiveView;
  language: Language;
  authUser: AuthUser | null;
  authToken?: string | null;
  isPremium?: boolean;
  menuOpen: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
  onToggleMenu: () => void;
}

export function Header({
  activeView,
  language,
  authUser,
  authToken = null,
  isPremium = false,
  menuOpen,
  onNavigate,
  onOpenAuth,
  onToggleMenu,
}: HeaderProps) {
  const t = TRANSLATIONS[language];
  const isSw = language === 'sw';

  return (
    <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-[#101B3D]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/12 px-2.5 sm:px-5 flex items-center justify-between gap-2 shrink-0 transition-colors">
      {/* Top Left: Hamburger Menu + Brand */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMenu}
          aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
          aria-expanded={menuOpen}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-900 dark:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 active:scale-[0.97] transition-all focus-visible:outline-2 focus-visible:outline-[#3978F6] shrink-0"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('chat')}
          className="flex items-center gap-2 min-w-0 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3978F6] rounded-lg"
          aria-current={activeView === 'chat' ? 'page' : undefined}
        >
          <BrandMark size="sm" />
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-[#101B3D] dark:text-white whitespace-nowrap">
            {t.brandName}
          </span>
        </button>
      </div>

      {/* Top Right: Notifications + Login + Install App (always visible on mobile & desktop) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {authUser && authToken && (
          <NotificationsPanel language={language} authToken={authToken} />
        )}
        <button
          type="button"
          onClick={onOpenAuth}
          aria-label={authUser ? t.nav.account : isSw ? 'Ingia' : 'Login'}
          title={
            authUser
              ? `${authUser.fullName}${isPremium ? ' (Premium)' : ''}`
              : isSw
              ? 'Ingia'
              : 'Login'
          }
          className="min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg alphanova-gradient hover:opacity-95 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all shadow-sm shadow-[#3978F6]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3978F6]"
        >
          {authUser && isPremium ? (
            <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          ) : (
            <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="max-w-[78px] sm:max-w-[110px] truncate">
            {authUser ? (isSw ? 'Akaunti' : 'Account') : isSw ? 'Ingia' : 'Login'}
          </span>
        </button>

        <PWAInstallButton language={language} variant="header" />
      </div>
    </header>
  );
}
