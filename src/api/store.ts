import type { User } from '../types';

export const STORAGE_VERSION = 2;
const VERSION_KEY = 'campus-rides-storage-version';
const ACCOUNTS_KEY = 'campus-rides-stored-accounts';
const CURRENT_USER_KEY = 'campus_ride_user';

/**
 * Initializes store and wipes old keys if STORAGE_VERSION differs.
 */
export function initializeStore(): void {
  if (typeof window === 'undefined') return;

  try {
    const current = localStorage.getItem(VERSION_KEY);
    if (current !== String(STORAGE_VERSION)) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('campus-') || key.startsWith('campus_') || key.includes('user') || key.includes('ride') || key.includes('notif') || key.includes('alert') || key.includes('draft') || key.includes('recent'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      try {
        sessionStorage.clear();
      } catch {}
      localStorage.setItem(VERSION_KEY, String(STORAGE_VERSION));
    }
  } catch (err) {
    console.error('Failed to initialize store:', err);
  }
}

// Automatically execute on startup
initializeStore();

export function getStoredAccounts(): User[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveStoredAccounts(accounts: User[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save accounts:', err);
  }
}

export function createAccount(user: User): void {
  const accounts = getStoredAccounts();
  const existingIdx = accounts.findIndex((a) => a.email.toLowerCase() === user.email.toLowerCase());
  if (existingIdx >= 0) {
    accounts[existingIdx] = user;
  } else {
    accounts.push(user);
  }
  saveStoredAccounts(accounts);
}

export function findAccountByEmail(email: string): User | undefined {
  const accounts = getStoredAccounts();
  return accounts.find((a) => a.email.toLowerCase() === email.toLowerCase().trim());
}

export function getCurrentStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setCurrentStoredUser(user: User | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch (err) {
    console.error('Failed to set current user:', err);
  }
}

export function resetAllData(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('campus-') || key.startsWith('campus_') || key.includes('user') || key.includes('ride') || key.includes('notif') || key.includes('alert') || key.includes('draft') || key.includes('recent'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    try {
      sessionStorage.clear();
    } catch {}
    localStorage.setItem(VERSION_KEY, String(STORAGE_VERSION));
  } catch (err) {
    console.error('Failed to reset all data:', err);
  }
}
