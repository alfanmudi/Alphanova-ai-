import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CreditCard,
  Gift,
  LifeBuoy,
  Loader2,
  Megaphone,
  Shield,
  X,
} from 'lucide-react';
import type { Language, NotificationItem, NotificationType } from '../types/chat';

interface NotificationsPanelProps {
  language: Language;
  authToken: string | null;
}

function formatRelative(ts: number, isSw: boolean): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return isSw ? 'Sasa hivi' : 'Just now';
  if (diffMin < 60) return isSw ? `Dakika ${diffMin} zilizopita` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isSw ? `Saa ${diffHr} zilizopita` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return isSw ? `Siku ${diffDay} zilizopita` : `${diffDay}d ago`;
  try {
    return new Date(ts).toLocaleDateString(isSw ? 'sw-TZ' : 'en-GB', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function renderIcon(type: NotificationType) {
  switch (type) {
    case 'expiry':
      return <CalendarClock className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'payment':
      return <CreditCard className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'feature':
      return <Megaphone className="w-4 h-4 text-[#3978F6] shrink-0" aria-hidden="true" />;
    case 'referral':
      return <Gift className="w-4 h-4 text-[#8B5CF6] shrink-0" aria-hidden="true" />;
    case 'support':
      return <LifeBuoy className="w-4 h-4 text-[#19BFA5] shrink-0" aria-hidden="true" />;
    default:
      return <Shield className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />;
  }
}

export function NotificationsPanel({ language, authToken }: NotificationsPanelProps) {
  const isSw = language === 'sw';
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!authToken) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: NotificationItem[];
        unreadCount?: number;
      };
      setItems(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!authToken) return null;

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications();
    }
  };

  const handleMarkRead = async (item: NotificationItem) => {
    if (item.read || !authToken) return;
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await fetch(`/api/notifications/${encodeURIComponent(item.id)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    } catch {
      // Optimistic state kept; server refreshes on next open
    }
  };

  const handleMarkAllRead = async () => {
    if (!authToken || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch('/api/notifications/read-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, read: true })));
        setUnreadCount(0);
      }
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isSw ? 'Arifa' : 'Notifications'}
        aria-expanded={open}
        title={isSw ? 'Arifa' : 'Notifications'}
        className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/8 text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-[#3978F6]"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-400 text-[#071024] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isSw ? 'Orodha ya Arifa' : 'Notifications list'}
          className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-14 sm:top-12 sm:w-[360px] max-h-[75dvh] rounded-2xl bg-[#0B1730] border border-white/15 text-white shadow-2xl overflow-hidden flex flex-col z-50"
        >
          <div className="px-4 py-3 border-b border-white/12 bg-[#09142B] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
              <span className="font-display text-sm font-bold">
                {isSw ? 'Arifa' : 'Notifications'}
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-200 text-[10px] font-semibold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-sky-300 hover:bg-white/10 inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Soma zote' : 'Mark all read'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={isSw ? 'Funga' : 'Close'}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-white/10">
            {loading && items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-300 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isSw ? 'Inapakia arifa...' : 'Loading notifications...'}</span>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <Bell className="w-7 h-7 text-slate-500 mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-white">
                  {isSw ? 'Hakuna arifa mpya' : 'No notifications yet'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {isSw
                    ? 'Vikumbusho vya Premium, malipo, na vipengele vipya vitaonekana hapa.'
                    : 'Expiry reminders, payment updates, and new feature announcements appear here.'}
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleMarkRead(item)}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors hover:bg-white/6 ${
                    item.read ? 'opacity-75' : 'bg-[#102044]/70'
                  }`}
                >
                  <div className="mt-0.5">{renderIcon(item.type)}</div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-white leading-snug">
                        {item.title}
                      </p>
                      {!item.read && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-1"
                          aria-label={isSw ? 'Haijasomwa' : 'Unread'}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {item.body}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {formatRelative(item.createdAt, isSw)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
