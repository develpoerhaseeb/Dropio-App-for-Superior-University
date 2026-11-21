import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { api } from '../api';
import { unreadCount as getUnreadNotificationsCount } from '../services/notifications';
import clsx from 'clsx';

interface SidebarContextType {
  isOpen: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  unreadCount: number;
  hamburgerRef: React.RefObject<HTMLButtonElement | null>;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const SidebarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const location = useLocation();
  const { user } = useAuth();

  // Guarded haptic vibration
  const triggerHaptic = useCallback(() => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(8);
      }
    } catch {
      // Ignore unsupported platforms
    }
  }, []);

  // Fetch unread count for badge (from notifications of the current user)
  useEffect(() => {
    let mounted = true;
    const updateCount = async () => {
      if (user?.id) {
        try {
          const count = await getUnreadNotificationsCount(user.id);
          if (mounted) setUnreadCount(count);
        } catch {
          if (mounted) setUnreadCount(0);
        }
      } else {
        if (mounted) setUnreadCount(0);
      }
    };

    updateCount();
    window.addEventListener('campus-rides-notifications-changed', updateCount);
    window.addEventListener('campus-rides-requests-changed', updateCount);
    window.addEventListener('storage', updateCount);
    window.addEventListener('focus', updateCount);
    return () => {
      mounted = false;
      window.removeEventListener('campus-rides-notifications-changed', updateCount);
      window.removeEventListener('campus-rides-requests-changed', updateCount);
      window.removeEventListener('storage', updateCount);
      window.removeEventListener('focus', updateCount);
    };
  }, [user?.id, location.pathname]);

  // Auto-close on route change
  useEffect(() => {
    if (isOpen) {
      setIsOpen(false);
    }
  }, [location.pathname]);

  const openSidebar = useCallback(() => {
    setIsOpen(true);
    triggerHaptic();
  }, [triggerHaptic]);

  const closeSidebar = useCallback(() => {
    setIsOpen(false);
    triggerHaptic();
  }, [triggerHaptic]);

  const toggleSidebar = useCallback(() => {
    setIsOpen((prev) => !prev);
    triggerHaptic();
  }, [triggerHaptic]);

  return (
    <SidebarContext.Provider
      value={{
        isOpen,
        openSidebar,
        closeSidebar,
        toggleSidebar,
        unreadCount,
        hamburgerRef,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
};

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
};

interface HamburgerButtonProps {
  className?: string;
  disabled?: boolean;
  hidden?: boolean;
}

export const HamburgerButton: React.FC<HamburgerButtonProps> = ({ className, disabled, hidden }) => {
  const { isOpen, toggleSidebar, unreadCount, hamburgerRef } = useSidebar();

  const isDisabled = disabled || hidden;

  return (
    <button
      ref={hamburgerRef}
      type="button"
      onClick={isDisabled ? undefined : toggleSidebar}
      disabled={isDisabled}
      aria-hidden={hidden ? 'true' : undefined}
      tabIndex={isDisabled ? -1 : 0}
      aria-label="Open menu"
      aria-expanded={isOpen}
      aria-controls="sidebar-panel"
      className={clsx(
        'w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl relative',
        'bg-surface/85 dark:bg-surface-2/85 backdrop-blur-md',
        'border border-border shadow-sm',
        'text-text hover:text-primary-500',
        'flex items-center justify-center shrink-0 cursor-pointer',
        'active:scale-[0.94] transition-all duration-150 select-none',
        isDisabled && 'opacity-0 pointer-events-none cursor-default',
        className
      )}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {/* 3-line hamburger icon */}
      <div className="w-5 h-3.5 flex flex-col justify-between items-center pointer-events-none">
        <span className="w-5 h-[2px] bg-current rounded-full transition-transform" />
        <span className="w-5 h-[2px] bg-current rounded-full transition-opacity" />
        <span className="w-5 h-[2px] bg-current rounded-full transition-transform" />
      </div>

      {/* Small orange dot on top-right corner if pending requests/notifications */}
      {unreadCount > 0 && (
        <span
          className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#FF7A1A] ring-2 ring-surface shadow-sm animate-pulse"
          aria-hidden="true"
        />
      )}
    </button>
  );
};
