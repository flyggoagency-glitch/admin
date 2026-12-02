"use client";

import { useState, useEffect } from 'react';
import { Bell, BellOff, X } from 'lucide-react';

/**
 * Prompts logged-in users to enable browser notifications whenever
 * Notification.permission is 'default' or 'denied'.
 */
const BANNER_STORAGE_KEY = 'flyggo_notification_banner_dismissed';

export function NotificationPermissionBanner() {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('granted');
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return;
    }
    const alreadyHandled = localStorage.getItem(BANNER_STORAGE_KEY) === 'true';
    setDismissed(alreadyHandled);
    setPermission(Notification.permission);
  }, []);

  if (permission === 'granted' || permission === 'unsupported' || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    localStorage.setItem(BANNER_STORAGE_KEY, 'true');
    setDismissed(true);
  };

  const handleRequestPermission = async () => {
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      localStorage.setItem(BANNER_STORAGE_KEY, 'true');
      setDismissed(true);
      if (result === 'granted') {
        new Notification('Flyggo Portal Notifications Enabled', {
          body: 'You will now receive instant alerts for messages, follow-ups, and meetings.'
        });
      }
    } catch {
      // Ignore permission request errors
    }
  };

  return (
    <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 px-6 py-2.5 flex items-center justify-between gap-4 text-xs">
      <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
        {permission === 'denied' ? (
          <BellOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        ) : (
          <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        )}
        <span>
          {permission === 'denied'
            ? 'Browser notifications are blocked. Click the lock/settings icon in your browser address bar and set Notifications to "Allow".'
            : 'Enable browser notifications to receive instant alerts for team chats, follow-ups, and scheduled meetings.'}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {permission === 'default' && (
          <button
            type="button"
            onClick={handleRequestPermission}
            className="px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors cursor-pointer"
          >
            Enable Notifications
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="p-1 rounded-md text-amber-700 hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
          title="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
