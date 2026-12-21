const BROWSER_NOTIF_KEY = 'omsitrans-browser-notifications';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPreference(): boolean {
  try {
    return localStorage.getItem(BROWSER_NOTIF_KEY) === 'enabled';
  } catch {
    return false;
  }
}

export function setBrowserNotificationPreference(enabled: boolean): void {
  try {
    localStorage.setItem(BROWSER_NOTIF_KEY, enabled ? 'enabled' : 'disabled');
  } catch {
    // ignore storage errors
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    setBrowserNotificationPreference(result === 'granted');
    return result;
  } catch {
    return 'denied';
  }
}

export function showBrowserNotification(title: string, body: string, hashUrl?: string): void {
  if (!isBrowserNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;
  if (!getBrowserNotificationPreference()) return;

  try {
    const notif = new Notification(title, {
      body,
      icon: './icon.svg',
      badge: './icon.svg',
      data: { url: hashUrl || './' },
    });
    notif.onclick = () => {
      window.focus();
      if (hashUrl) window.location.hash = hashUrl;
      notif.close();
    };
  } catch {
    // Fallback via service worker if constructor is restricted on mobile
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: './icon.svg',
            data: { url: hashUrl || './' },
          })
        )
        .catch(() => {});
    }
  }
}
