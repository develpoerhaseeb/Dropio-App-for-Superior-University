import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Car,
  UserPlus,
  CheckCircle2,
  XCircle,
  UserMinus,
  AlertTriangle,
  Sparkles,
  Clock,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getNotifications,
  markRead,
  markAllRead,
  unreadCount,
} from '../services/notifications';
import type { Notification, NotificationType } from '../types';
import { HamburgerButton } from '../context/SidebarContext';
import clsx from 'clsx';

// Format relative time helper
function formatRelativeTime(dateString: string): string {
  try {
    const timestamp = new Date(dateString).getTime();
    if (isNaN(timestamp)) return '';
    const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);

    if (diffSeconds < 60) return 'Just now';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return new Date(dateString).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

// Icon configuration for each notification type
function getNotificationVisuals(type: NotificationType) {
  switch (type) {
    case 'ride_posted':
      return {
        icon: Car,
        bg: 'bg-primary-50 dark:bg-primary-950/50',
        text: 'text-primary-600 dark:text-primary-400',
        border: 'border-primary-200 dark:border-primary-800/40',
      };
    case 'request_received':
      return {
        icon: UserPlus,
        bg: 'bg-amber-50 dark:bg-amber-950/50',
        text: 'text-amber-600 dark:text-amber-400',
        border: 'border-amber-200 dark:border-amber-800/40',
      };
    case 'request_accepted':
      return {
        icon: CheckCircle2,
        bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        text: 'text-emerald-600 dark:text-emerald-400',
        border: 'border-emerald-200 dark:border-emerald-800/40',
      };
    case 'request_rejected':
      return {
        icon: XCircle,
        bg: 'bg-rose-50 dark:bg-rose-950/50',
        text: 'text-rose-600 dark:text-rose-400',
        border: 'border-rose-200 dark:border-rose-800/40',
      };
    case 'request_cancelled':
      return {
        icon: UserMinus,
        bg: 'bg-neutral-100 dark:bg-neutral-800/60',
        text: 'text-neutral-600 dark:text-neutral-300',
        border: 'border-neutral-200 dark:border-neutral-700',
      };
    case 'ride_cancelled':
      return {
        icon: AlertTriangle,
        bg: 'bg-rose-50 dark:bg-rose-950/50',
        text: 'text-rose-600 dark:text-rose-400',
        border: 'border-rose-200 dark:border-rose-800/40',
      };
    case 'ride_available':
      return {
        icon: Sparkles,
        bg: 'bg-blue-50 dark:bg-blue-950/50',
        text: 'text-blue-600 dark:text-blue-400',
        border: 'border-blue-200 dark:border-blue-800/40',
      };
    case 'ride_reminder':
      return {
        icon: Clock,
        bg: 'bg-indigo-50 dark:bg-indigo-950/50',
        text: 'text-indigo-600 dark:text-indigo-400',
        border: 'border-indigo-200 dark:border-indigo-800/40',
      };
    default:
      return {
        icon: Bell,
        bg: 'bg-surface-2',
        text: 'text-text-muted',
        border: 'border-border',
      };
  }
}

export const Notifications: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      setUnreadTotal(0);
      setLoading(false);
      return;
    }
    try {
      const [list, count] = await Promise.all([
        getNotifications(user.id),
        unreadCount(user.id),
      ]);
      setNotifications(list);
      setUnreadTotal(count);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadData();

    const handleUpdate = () => {
      loadData();
    };

    window.addEventListener('campus-rides-notifications-changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('campus-rides-notifications-changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadData]);

  // Group notifications into Today and Earlier
  const { todayList, earlierList } = useMemo(() => {
    const today: Notification[] = [];
    const earlier: Notification[] = [];
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayMs = startOfToday.getTime();

    notifications.forEach((item) => {
      const itemTime = new Date(item.createdAt).getTime();
      if (itemTime >= startOfTodayMs) {
        today.push(item);
      } else {
        earlier.push(item);
      }
    });

    return { todayList: today, earlierList: earlier };
  }, [notifications]);

  const handleNotificationClick = async (notif: Notification) => {
    if (!notif.readAt) {
      await markRead(notif.id);
      loadData();
    }

    if (notif.rideId) {
      navigate(`/rides/${notif.rideId}`);
    } else {
      navigate('/rides');
    }
  };

  const handleMarkAllRead = async () => {
    if (!user?.id) return;
    await markAllRead(user.id);
    loadData();
  };

  return (
    <div className="flex flex-col min-h-full px-4 pt-safe pb-8 bg-bg">
      {/* Header */}
      <div className="pt-2 pb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HamburgerButton />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-text">Notifications</h1>
              {unreadTotal > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-primary-500 text-white text-xs font-bold shadow-sm">
                  {unreadTotal} new
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Updates for your rides, passenger requests, and seat alerts
            </p>
          </div>
        </div>

        {unreadTotal > 0 && (
          <button
            type="button"
            id="mark-all-read-btn"
            onClick={handleMarkAllRead}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 hover:bg-primary-100 dark:hover:bg-primary-900/60 transition-colors cursor-pointer active:scale-95 shrink-0"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="flex flex-col gap-3 mt-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 rounded-2xl bg-surface border border-border animate-pulse flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-surface-2 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-surface-2 rounded w-1/3" />
                <div className="h-3 bg-surface-2 rounded w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center">
          <div className="w-16 h-16 rounded-3xl bg-surface-2 border border-border flex items-center justify-center text-text-muted mb-4 shadow-inner">
            <BellOff className="w-8 h-8 opacity-60" />
          </div>
          <h2 className="text-lg font-bold text-text mb-1">No notifications yet</h2>
          <p className="text-sm text-text-muted max-w-xs leading-relaxed">
            You'll be alerted when rides, requests, or seat updates happen.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 mt-2">
          {/* Today Group */}
          {todayList.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-text-muted uppercase tracking-wider">
                  Today
                </span>
                <span className="text-[11px] text-text-muted">
                  {todayList.length} {todayList.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {todayList.map((notif) => (
                  <NotificationRow
                    key={notif.id}
                    notification={notif}
                    onClick={() => handleNotificationClick(notif)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Earlier Group */}
          {earlierList.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-text-muted uppercase tracking-wider">
                  Earlier
                </span>
                <span className="text-[11px] text-text-muted">
                  {earlierList.length} {earlierList.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {earlierList.map((notif) => (
                  <NotificationRow
                    key={notif.id}
                    notification={notif}
                    onClick={() => handleNotificationClick(notif)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Row item component
const NotificationRow: React.FC<{
  notification: Notification;
  onClick: () => void;
}> = ({ notification, onClick }) => {
  const isUnread = !notification.readAt;
  const visuals = getNotificationVisuals(notification.type);
  const Icon = visuals.icon;
  const timeStr = formatRelativeTime(notification.createdAt);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className={clsx(
        'relative flex items-start gap-3.5 p-3.5 rounded-2xl transition-all cursor-pointer select-none',
        'active:scale-[0.99] border text-left',
        isUnread
          ? 'bg-primary-500/[0.06] dark:bg-primary-500/[0.12] border-primary-500/25 shadow-sm'
          : 'bg-surface hover:bg-surface-2 border-border/70 hover:border-border'
      )}
    >
      {/* Type Icon */}
      <div
        className={clsx(
          'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border mt-0.5',
          visuals.bg,
          visuals.text,
          visuals.border
        )}
      >
        <Icon className="w-5 h-5" />
      </div>

      {/* Text Info */}
      <div className="flex-1 min-w-0 pr-4">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <h3
            className={clsx(
              'text-sm truncate',
              isUnread ? 'font-bold text-text' : 'font-semibold text-text/90'
            )}
          >
            {notification.title}
          </h3>
          <span className="text-[11px] text-text-muted shrink-0 font-medium">
            {timeStr}
          </span>
        </div>
        <p className="text-xs text-text-muted leading-relaxed line-clamp-2">
          {notification.body}
        </p>
      </div>

      {/* Unread Orange Dot */}
      {isUnread && (
        <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#FF7A1A] ring-4 ring-orange-500/15 animate-pulse"
            title="Unread"
          />
        </div>
      )}
    </div>
  );
};

export default Notifications;
