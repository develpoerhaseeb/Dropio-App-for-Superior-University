import React from 'react';
import { useAuth } from '../context/AuthContext';
import { LogoutButton } from '../components/LogoutButton';
import { useTheme } from '../context/ThemeContext';
import { HamburgerButton } from '../context/SidebarContext';
import clsx from 'clsx';

const Profile = () => {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="p-4 h-full flex flex-col pt-safe">
      <div className="flex items-center gap-3 mb-4">
        <HamburgerButton />
        <h1 className="text-2xl font-bold text-text">Your Profile</h1>
      </div>
      
      <div className="p-6 bg-surface border border-border rounded-xl shadow-sm mb-6">
        {user && (
          <div className="mb-6 border-b border-border pb-6">
            <h2 className="font-semibold text-lg text-text">{user.name}</h2>
            <p className="text-text-muted text-sm">{user.email}</p>
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Verified Student
            </div>
          </div>
        )}
        
        <LogoutButton className="w-full" theme="light" />
      </div>

      <div className="p-6 bg-surface border border-border rounded-xl shadow-sm">
        <h2 className="font-bold text-text mb-4 text-sm uppercase tracking-wide">Appearance</h2>
        
        <div className="flex bg-surface-2 p-1 rounded-xl">
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={clsx(
                "flex-1 py-2 text-sm font-semibold rounded-lg capitalize transition-all",
                theme === t
                  ? "bg-surface text-text shadow-sm"
                  : "text-text-muted hover:text-text"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Profile;
