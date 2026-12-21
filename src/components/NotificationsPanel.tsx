import { Bell, BellOff, CheckCheck, CornerDownRight, MessageSquare, Star, Trash2, X } from 'lucide-react';
import { formatRelativeTime } from '../lib/validation';
import { NotificationRecord } from '../types';

interface NotificationsPanelProps {
  open: boolean;
  notifications: NotificationRecord[];
  browserNotifEnabled: boolean;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onClose: () => void;
  onToggleBrowserNotif: () => void;
  onOpenPhoto: (photoId: string, notification: NotificationRecord) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
}

export function NotificationsPanel({
  open,
  notifications,
  browserNotifEnabled,
  browserNotifPermission,
  onClose,
  onToggleBrowserNotif,
  onOpenPhoto,
  onMarkAllRead,
  onDelete,
}: NotificationsPanelProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end sm:items-start sm:pt-24 sm:pr-6">
      <div
        className="animate-fade-in fixed inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Powiadomienia"
        className="animate-slide-in-right relative z-10 flex h-full w-full max-w-sm flex-col bg-white dark:bg-[#13161C] sm:h-auto sm:max-h-[75vh] sm:rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Powiadomienia
            </h2>
            {unreadCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                {unreadCount} nowe
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Oznacz
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Zamknij powiadomienia"
              className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Browser Web Notifications toggle */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-[#0E1116] border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Powiadomienia systemowe
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {browserNotifPermission === 'unsupported'
                ? 'Przeglądarka nie obsługuje powiadomień.'
                : browserNotifPermission === 'denied'
                ? 'Zablokowane w ustawieniach przeglądarki.'
                : browserNotifEnabled
                ? 'Aktywne dla komentarzy, odpowiedzi i ocen.'
                : 'Włącz alerty w systemie i na telefonie.'}
            </p>
          </div>
          {browserNotifPermission !== 'unsupported' && browserNotifPermission !== 'denied' && (
            <button
              type="button"
              onClick={onToggleBrowserNotif}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                browserNotifEnabled
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {browserNotifEnabled ? (
                <>
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  Włączone
                </>
              ) : (
                <>
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Włącz
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {notifications.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Bell className="h-6 w-6 mx-auto text-slate-300 dark:text-slate-600" aria-hidden="true" />
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Brak powiadomień. Gdy ktoś oceni lub skomentuje Twój screen, zobaczysz to tutaj.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                  !item.read
                    ? 'bg-amber-50/60 dark:bg-amber-500/5'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-500">
                  {item.type === 'comment' ? (
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  ) : item.type === 'reply' ? (
                    <CornerDownRight className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Star className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPhoto(item.photoId, item)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.photoTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {formatRelativeTime(item.createdAt)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  aria-label="Usuń powiadomienie"
                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
