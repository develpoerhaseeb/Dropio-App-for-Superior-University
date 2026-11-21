import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Car,
  UserPlus,
  CheckCircle2,
  XCircle,
  UserMinus,
  AlertTriangle,
  Sparkles,
  Clock,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getNotifications,
  markRead,
  checkRideReminders,
} from '../services/notifications';
import { api } from '../api';
import type { Notification, NotificationType } from '../types';
import clsx from 'clsx';

function getToastVisuals(type: NotificationType) {
  switch (type) {
    case 'ride_posted':
      return {
        icon: Car,
        bg: 'bg-primary-500',
        text: 'text-white',
      };
    case 'request_received':
      return {
        icon: UserPlus,
        bg: 'bg-amber-500',
        text: 'text-white',
      };
    case 'request_accepted':
      return {
        icon: CheckCircle2,
        bg: 'bg-emerald-500',
        text: 'text-white',
      };
    case 'request_rejected':
      return {
        icon: XCircle,
        bg: 'bg-rose-500',
        text: 'text-white',
      };
    case 'request_cancelled':
      return {
        icon: UserMinus,
        bg: 'bg-neutral-600',
        text: 'text-white',
      };
    case 'ride_cancelled':
      return {
        icon: AlertTriangle,
        bg: 'bg-rose-600',
        text: 'text-white',
      };
    case 'ride_available':
      return {
        icon: Sparkles,
        bg: 'bg-blue-500',
        text: 'text-white',
      };
    case 'ride_reminder':
      return {
        icon: Clock,
        bg: 'bg-indigo-500',
        text: 'text-white',
      };
    default:
      return {
        icon: Bell,
        bg: 'bg-primary-500',
        text: 'text-white',
      };
  }
}

export const NotificationToastBanner: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeToast, setActiveToast] = useState<Notification | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const isInitializedRef = useRef<boolean>(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Guarded haptic vibration
  const triggerHaptic = useCallback(() => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(12);
      }
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((notif: Notification) => {
    setActiveToast(notif);
    triggerHaptic();

    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = setTimeout(() => {
      setActiveToast(null);
    }, 5000);
  }, [triggerHaptic]);

  const checkForNewNotifications = useCallback(async () => {
    if (!user?.id) return;

    try {
      // 1. Check departure reminders for active user's rides
      try {
        const [offered, requests] = await Promise.all([
          api.getMyOfferedRides(user.id),
          api.getMyRequests(user.id),
        ]);
        const joinedRides = requests
          .filter((r) => r.status === 'accepted' && r.ride)
          .map((r) => r.ride);
        await checkRideReminders(user.id, [...offered, ...joinedRides]);
      } catch {
        // reminders check non-fatal
      }

      // 2. Fetch current notifications for user
      const list = await getNotifications(user.id);

      if (!isInitializedRef.current) {
        // First load: seed seen IDs so we don't toast past history
        list.forEach((n) => seenNotifIdsRef.current.add(n.id));
        isInitializedRef.current = true;
        return;
      }

      // Find any new unread notification that we haven't seen yet
      const newlyArrived = list.filter(
        (n) => !seenNotifIdsRef.current.has(n.id) && !n.readAt
      );

      // Record them as seen
      list.forEach((n) => seenNotifIdsRef.current.add(n.id));

      if (newlyArrived.length > 0) {
        // Show the latest new notification
        showToast(newlyArrived[0]);
      }
    } catch {
      // ignore
    }
  }, [user?.id, showToast]);

  // Handle user switch: reset initialized ref & seen IDs
  useEffect(() => {
    isInitializedRef.current = false;
    seenNotifIdsRef.current = new Set();
    setActiveToast(null);
    if (user?.id) {
      checkForNewNotifications();
    }
  }, [user?.id, checkForNewNotifications]);

  // Setup listeners and polling
  useEffect(() => {
    if (!user?.id) return;

    // Listen to custom notification event
    const handleNotificationEvent = (e: Event) => {
      const customEvent = e as CustomEvent<Notification>;
      if (customEvent.detail && customEvent.detail.userId === user.id) {
        if (!seenNotifIdsRef.current.has(customEvent.detail.id)) {
          seenNotifIdsRef.current.add(customEvent.detail.id);
          showToast(customEvent.detail);
        }
      } else {
        checkForNewNotifications();
      }
    };

    // Listen to storage event (e.g. from another tab or window)
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'campus-rides-stored-notifications' || e.key === 'campus-rides-stored-requests') {
        checkForNewNotifications();
      }
    };

    // Listen to window focus
    const handleFocus = () => {
      checkForNewNotifications();
    };

    window.addEventListener('campus-rides-notifications-changed', handleNotificationEvent);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);

    // Polling every 3 seconds while tab is visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForNewNotifications();
      }
    }, 3000);

    return () => {
      window.removeEventListener('campus-rides-notifications-changed', handleNotificationEvent);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [user?.id, checkForNewNotifications, showToast]);

  if (!activeToast) return null;

  const visuals = getToastVisuals(activeToast.type);
  const Icon = visuals.icon;

  const handleToastClick = async () => {
    const notif = activeToast;
    setActiveToast(null);
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);

    if (!notif.readAt) {
      await markRead(notif.id);
    }

    if (notif.rideId) {
      navigate(`/rides/${notif.rideId}`);
    } else {
      navigate('/rides');
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveToast(null);
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
  };

  return (
    <div
      id="notification-toast-banner"
      role="alert"
      style={{ zIndex: 'var(--z-toast, 110)' }}
      className={clsx(
        'fixed top-3 left-4 right-4 max-w-md mx-auto z-toast pointer-events-auto',
        'animate-in fade-in slide-in-from-top duration-300'
      )}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={handleToastClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToastClick();
          }
        }}
        className={clsx(
          'w-full flex items-center gap-3 p-3.5 rounded-2xl cursor-pointer select-none',
          'bg-neutral-900/95 dark:bg-neutral-900/95 text-white',
          'border border-white/15 shadow-2xl backdrop-blur-md',
          'active:scale-[0.98] transition-all'
        )}
      >
        {/* Type Icon */}
        <div
          className={clsx(
            'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-md',
            visuals.bg,
            visuals.text
          )}
        >
          <Icon className="w-5 h-5" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[#FF7A1A] uppercase tracking-wider">
              {activeToast.title}
            </span>
          </div>
          <p className="text-xs text-white/90 font-medium truncate mt-0.5">
            {activeToast.body}
          </p>
        </div>

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={handleDismiss}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer shrink-0"
          aria-label="Dismiss notification banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
