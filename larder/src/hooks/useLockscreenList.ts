import { useCallback, useEffect, useRef, useState } from 'react';
import { ShoppingListEntry } from '../types/recipe';
import { formatQuantity } from '../utils/ingredients';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

function formatNotificationContent(activeEntries: ShoppingListEntry[]): {
  title: string;
  body: string;
} {
  if (activeEntries.length === 0) {
    return {
      title: 'Larder — Shopping Complete',
      body: 'All items checked off. Tap to reset or add another recipe.',
    };
  }

  const lines = activeEntries.slice(0, 12).map((entry) => {
    const qty = [formatQuantity(entry.quantity), entry.unit].filter(Boolean).join(' ');
    return `• ${qty ? `${qty} ` : ''}${entry.name}`;
  });

  if (activeEntries.length > 12) {
    lines.push(`+ ${activeEntries.length - 12} more items`);
  }

  return {
    title: `Larder Shopping List · ${activeEntries.length} ${
      activeEntries.length === 1 ? 'item' : 'items'
    } left`,
    body: lines.join('\n'),
  };
}

export function useLockscreenList(activeEntries: ShoppingListEntry[]) {
  const [isPinned, setIsPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem('larder_lockscreen_pinned') === 'true';
    } catch {
      return false;
    }
  });
  const [pinError, setPinError] = useState('');
  const [keepAwake, setKeepAwake] = useState(false);

  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const notificationsSupported =
    typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

  const wakeLockSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in (navigator as unknown as Record<string, unknown>);

  const postOrUpdateNotification = useCallback(
    async (entries: ShoppingListEntry[]) => {
      if (!notificationsSupported) return false;
      if (Notification.permission !== 'granted') return false;

      const { title, body } = formatNotificationContent(entries);
      try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'larder-shopping-list',
          requireInteraction: true,
          silent: true,
          data: { url: '/?tab=list' },
        });
        return true;
      } catch {
        try {
          new Notification(title, {
            body,
            icon: '/pwa-192x192.png',
            tag: 'larder-shopping-list',
            requireInteraction: true,
            silent: true,
          });
          return true;
        } catch {
          return false;
        }
      }
    },
    [notificationsSupported]
  );

  const clearNotifications = useCallback(async () => {
    if (!notificationsSupported) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.getNotifications({ tag: 'larder-shopping-list' });
      for (const n of existing) {
        n.close();
      }
    } catch {
      // Ignore cleanup errors
    }
  }, [notificationsSupported]);

  useEffect(() => {
    try {
      localStorage.setItem('larder_lockscreen_pinned', isPinned ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [isPinned]);

  // Keep lock screen notification live-synced whenever active items change while pinned
  useEffect(() => {
    if (!isPinned) return;
    postOrUpdateNotification(activeEntries);
  }, [isPinned, activeEntries, postOrUpdateNotification]);

  const togglePinToLockscreen = async () => {
    setPinError('');

    if (isPinned) {
      setIsPinned(false);
      await clearNotifications();
      return;
    }

    if (!notificationsSupported) {
      setPinError(
        'Lock screen notifications require installing Larder to your Android home screen or opening in Chrome.'
      );
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPinError(
          'Notification permission is blocked. Allow notifications in Chrome site settings, or use Keep Screen Awake below while shopping.'
        );
        return;
      }

      const ok = await postOrUpdateNotification(activeEntries);
      if (!ok) {
        setPinError(
          'Notifications are restricted inside an embedded preview frame. Open Larder directly in Chrome or install the app to pin to your lock screen.'
        );
        return;
      }

      setIsPinned(true);
    } catch {
      setPinError(
        'Could not show a lock screen notification in this browser context. Try installing Larder on Android or use Keep Screen Awake.'
      );
    }
  };

  const acquireWakeLock = useCallback(async () => {
    if (!wakeLockSupported) return false;
    try {
      const nav = navigator as unknown as {
        wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
        }
      });
      return true;
    } catch {
      return false;
    }
  }, [wakeLockSupported]);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current && !wakeLockRef.current.released) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
    }
    wakeLockRef.current = null;
  }, []);

  useEffect(() => {
    if (!keepAwake) {
      releaseWakeLock();
      return;
    }

    acquireWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && keepAwake) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
    };
  }, [keepAwake, acquireWakeLock, releaseWakeLock]);

  const toggleKeepAwake = async () => {
    if (keepAwake) {
      setKeepAwake(false);
    } else {
      const ok = await acquireWakeLock();
      if (ok || wakeLockSupported) {
        setKeepAwake(true);
      }
    }
  };

  return {
    isPinned,
    pinError,
    keepAwake,
    wakeLockSupported,
    togglePinToLockscreen,
    toggleKeepAwake,
  };
}
