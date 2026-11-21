import type { Notification, NotificationType, Ride } from '../types';

export const NOTIFICATIONS_STORAGE_KEY = 'campus-rides-stored-notifications';

export function getStoredNotifications(): Notification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (raw) {
      const parsed: Notification[] = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredNotifications(notifs: Notification[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifs));
  } catch {}
}

export async function notify(
  userId: string,
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    rideId?: string;
    requestId?: string;
  }
): Promise<Notification> {
  const notifs = getStoredNotifications();
  const newNotif: Notification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    type: payload.type,
    title: payload.title,
    body: payload.body,
    rideId: payload.rideId,
    requestId: payload.requestId,
    createdAt: new Date().toISOString(),
    readAt: null,
  };

  const updated = [newNotif, ...notifs];
  saveStoredNotifications(updated);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('campus-rides-notifications-changed', {
        detail: newNotif,
      })
    );
  }

  return newNotif;
}

export async function getNotifications(userId: string): Promise<Notification[]> {
  const notifs = getStoredNotifications();
  return notifs
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function markRead(id: string): Promise<boolean> {
  const notifs = getStoredNotifications();
  const index = notifs.findIndex((n) => n.id === id);
  if (index === -1) return false;

  notifs[index] = {
    ...notifs[index],
    readAt: new Date().toISOString(),
  };

  saveStoredNotifications(notifs);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('campus-rides-notifications-changed', {
        detail: { id, read: true },
      })
    );
  }

  return true;
}

export async function markAllRead(userId: string): Promise<boolean> {
  const notifs = getStoredNotifications();
  let modified = false;
  const now = new Date().toISOString();

  const updated = notifs.map((n) => {
    if (n.userId === userId && !n.readAt) {
      modified = true;
      return { ...n, readAt: now };
    }
    return n;
  });

  if (modified) {
    saveStoredNotifications(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('campus-rides-notifications-changed', {
          detail: { allRead: true, userId },
        })
      );
    }
  }

  return true;
}

export async function unreadCount(userId: string): Promise<number> {
  const notifs = getStoredNotifications();
  return notifs.filter((n) => n.userId === userId && !n.readAt).length;
}

// Check 1-hour departure ride reminders
export async function checkRideReminders(userId: string, rides: Ride[]): Promise<void> {
  if (!rides || rides.length === 0) return;
  const now = Date.now();
  const oneHourMs = 3600 * 1000;
  const notifs = getStoredNotifications();

  for (const ride of rides) {
    const departure = new Date(ride.departureTime || ride.departAt || '').getTime();
    if (!departure || isNaN(departure)) continue;

    const diff = departure - now;
    // Within 1 hour before departure (0 to 60 minutes)
    if (diff > 0 && diff <= oneHourMs) {
      // Check if reminder already sent for this ride and user
      const alreadySent = notifs.some(
        (n) => n.userId === userId && n.rideId === ride.id && n.type === 'ride_reminder'
      );

      if (!alreadySent) {
        const dest = ride.destination || 'destination';
        const minsLeft = Math.round(diff / 60000);
        await notify(userId, {
          type: 'ride_reminder',
          title: 'Ride Reminder',
          body: `Your ride to ${dest} departs in ${minsLeft} minutes`,
          rideId: ride.id,
        });
      }
    }
  }
}
