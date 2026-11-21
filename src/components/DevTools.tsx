import React, { useState, useEffect } from 'react';
import { Terminal, Users, X, Sparkles, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getStoredAccounts, resetAllData } from '../api';
import type { User } from '../types';
import clsx from 'clsx';

export const DevTools: React.FC = () => {
  // Only active in DEV mode
  if (!import.meta.env.DEV) {
    return null;
  }

  const { user, login, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<User[]>([]);

  useEffect(() => {
    if (isOpen) {
      setAccounts(getStoredAccounts());
    }
  }, [isOpen]);

  const handleSwitchUser = (targetUser: User) => {
    login(targetUser);
    localStorage.setItem('campus_ride_user', JSON.stringify(targetUser));
    window.dispatchEvent(new CustomEvent('campus-rides-user-switched', { detail: targetUser }));
    window.dispatchEvent(new CustomEvent('campus-rides-requests-changed'));

    setFeedback(`Switched to ${targetUser.name}`);
    setTimeout(() => {
      setFeedback(null);
      window.location.reload();
    }, 400);
  };

  const handleResetAll = () => {
    if (window.confirm('Reset all data? This will clear all rides, requests, notifications, and accounts.')) {
      resetAllData();
      logout();
      window.location.href = '/login';
    }
  };

  return (
    <>
      {/* Floating Dev Button (Bottom-left) */}
      <button
        type="button"
        id="dev-tools-trigger-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        style={{ zIndex: 'var(--z-modal)' }}
        className={clsx(
          'fixed bottom-5 left-4 z-modal',
          'px-3 py-1.5 rounded-full font-mono text-[11px] font-bold tracking-wider',
          'bg-neutral-900/85 hover:bg-neutral-900 text-white/90 hover:text-white',
          'border border-white/20 shadow-xl backdrop-blur-md',
          'flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all select-none'
        )}
        aria-label="Toggle Dev Tools"
      >
        <Terminal className="w-3.5 h-3.5 text-amber-400" />
        <span>DEV</span>
      </button>

      {/* Dev Tools Drawer / Modal Panel */}
      {isOpen && (
        <div
          id="dev-tools-panel"
          style={{ zIndex: 'var(--z-modal)' }}
          className={clsx(
            'fixed bottom-16 left-4 z-modal',
            'w-[min(90vw,340px)] bg-neutral-950/95 text-white',
            'border border-neutral-800 rounded-2xl shadow-2xl backdrop-blur-xl',
            'p-4 flex flex-col gap-3.5 font-sans animate-fade-in'
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Terminal className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold font-mono tracking-wide text-neutral-200">
                Dev Tools
              </span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-bold">
                DEV ONLY
              </span>
            </div>
            <button
              type="button"
              id="dev-tools-close-btn"
              aria-label="Close DevTools"
              onClick={() => setIsOpen(false)}
              className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Feedback banner */}
          {feedback && (
            <div className="bg-amber-500/15 border border-amber-500/30 text-amber-300 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 animate-fade-in">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Section A: Switch User (Only created accounts) */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-neutral-400" />
              Switch User
            </span>
            <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1">
              {accounts.length === 0 ? (
                <div className="p-3 bg-neutral-900/40 border border-neutral-800/80 rounded-xl text-center text-xs text-neutral-400">
                  No accounts created yet. Sign up to add accounts.
                </div>
              ) : (
                accounts.map((u) => {
                  const isActive = user?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      id={`switch-user-${u.id}`}
                      onClick={() => handleSwitchUser(u)}
                      className={clsx(
                        'flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer',
                        isActive
                          ? 'bg-primary-500/20 border border-primary-500/40 text-white'
                          : 'bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800/80 text-neutral-300'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-neutral-800 text-neutral-200 font-bold text-xs flex items-center justify-center shrink-0">
                          {u.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate leading-tight">{u.name}</p>
                          <p className="text-[10px] text-neutral-400 truncate">{u.email}</p>
                        </div>
                      </div>
                      {isActive ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary-500/30 text-primary-300 font-bold shrink-0">
                          Active
                        </span>
                      ) : (
                        <span className="text-[10px] text-neutral-500 font-medium shrink-0">
                          Switch
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Section B: Reset All Data */}
          <div className="pt-2 border-t border-neutral-800">
            <button
              type="button"
              id="dev-tools-reset-all-btn"
              onClick={handleResetAll}
              className="w-full py-2.5 px-3 rounded-xl bg-red-950/40 hover:bg-red-900/60 border border-red-800/50 text-red-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-red-400" />
              <span>Reset all data</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default DevTools;
