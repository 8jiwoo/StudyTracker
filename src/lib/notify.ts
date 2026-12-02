/**
 * System notification when permitted. Returns whether one was (probably) shown.
 * Goes through the service worker when there is one: Android only allows that path.
 */
export function notify(title: string, body: string): boolean {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const opts: NotificationOptions = { body, tag: title, icon: '/icon-192.png', badge: '/icon-192.png' };
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then((r) => r.showNotification(title, opts)).catch(() => {});
    return true;
  }
  try {
    new Notification(title, opts);
    return true;
  } catch {
    return false;
  }
}

export async function requestNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}
