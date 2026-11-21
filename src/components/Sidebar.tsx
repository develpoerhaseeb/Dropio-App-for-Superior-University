import { useState, useEffect, useRef, useCallback } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  PlusCircle,
  Send,
  Car,
  Bell,
  User,
  X,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { ThemeToggleButton } from './ThemeToggleButton';
import { LogoutButton } from './LogoutButton';
import { api } from '../api';
import clsx from 'clsx';

interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  path: string;
  badge?: number;
}

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { isOpen, closeSidebar, unreadCount, hamburgerRef } = useSidebar();

  // Drag state (only swiping left to close when open)
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0); // 0 (fully open) to negative (dragging left)
  const [pressedItemId, setPressedItemId] = useState<string | null>(null);

  // Refs for accessibility focus trap and gestures
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    isDecided: boolean;
    isDrag: boolean;
    isVerticalScroll: boolean;
    hasCaptured: boolean;
  } | null>(null);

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

  // Check prefers-reduced-motion
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lock body scroll while open or dragging
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Accessibility: Focus Trap & Focus Management
  useEffect(() => {
    if (isOpen) {
      // Focus moves into the panel (close button) when opened
      const timer = setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 50);

      // Handle Tab key trapping and Escape key
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeSidebar();
          return;
        }

        if (e.key === 'Tab' && panelRef.current) {
          const focusableElements = panelRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusableElements.length === 0) return;

          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];

          if (e.shiftKey) {
            if (document.activeElement === firstElement) {
              e.preventDefault();
              lastElement.focus();
            }
          } else {
            if (document.activeElement === lastElement) {
              e.preventDefault();
              firstElement.focus();
            }
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      // Focus returns to the hamburger button on close
      if (hamburgerRef.current && document.contains(hamburgerRef.current)) {
        hamburgerRef.current.focus();
      }
      setDragOffset(0);
      setIsDragging(false);
    }
  }, [isOpen, closeSidebar, hamburgerRef]);

  // Navigation click handler (click/pointerup, not pointerdown)
  const handleNavigate = useCallback(
    (path: string) => {
      triggerHaptic();
      navigate(path);
      closeSidebar();
    },
    [navigate, closeSidebar, triggerHaptic]
  );

  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);

  useEffect(() => {
    let mounted = true;
    const updatePendingCount = async () => {
      if (user?.id) {
        try {
          const reqs = await api.getIncomingRequests(user.id);
          const count = reqs.filter(r => r.status === 'pending').length;
          if (mounted) setPendingRequestsCount(count);
        } catch {
          if (mounted) setPendingRequestsCount(0);
        }
      } else {
        if (mounted) setPendingRequestsCount(0);
      }
    };

    updatePendingCount();
    window.addEventListener('campus-rides-requests-changed', updatePendingCount);
    window.addEventListener('campus-rides-user-switched', updatePendingCount);
    window.addEventListener('storage', updatePendingCount);
    return () => {
      mounted = false;
      window.removeEventListener('campus-rides-requests-changed', updatePendingCount);
      window.removeEventListener('campus-rides-user-switched', updatePendingCount);
      window.removeEventListener('storage', updatePendingCount);
    };
  }, [user?.id]);

  // Nav Items: Home, Offer a Ride, Request a Ride, My Rides, Notifications
  const menuItems: SidebarNavItem[] = [
    { id: 'home', label: 'Home', icon: Home, path: '/' },
    { id: 'offer', label: 'Offer a Ride', icon: PlusCircle, path: '/offer' },
    { id: 'request', label: 'Request a Ride', icon: Send, path: '/request' },
    { id: 'rides', label: 'My Rides', icon: Car, path: '/rides', badge: pendingRequestsCount },
    { id: 'notifications', label: 'Notifications', icon: Bell, path: '/notifications', badge: unreadCount },
  ];

  const accountItems: SidebarNavItem[] = [
    { id: 'profile', label: 'Profile', icon: User, path: '/profile' },
  ];

  // -------------------------------------------------------------
  // Pointer Events: Swipe Left to Close on Panel
  // -------------------------------------------------------------
  const handlePanelPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      isDecided: false,
      isDrag: false,
      isVerticalScroll: false,
      hasCaptured: false,
    };
  };

  const handlePanelPointerMove = (e: React.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    const deltaX = e.clientX - gesture.startX;
    const deltaY = e.clientY - gesture.startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (!gesture.isDecided) {
      if (absY > 8 && absY >= absX) {
        // Vertical scrolling inside panel
        gesture.isVerticalScroll = true;
        gesture.isDecided = true;
        return;
      }

      if (absX > 8 && absX > absY) {
        // Only allow dragging left to close
        if (deltaX > 0) return;

        gesture.isDrag = true;
        gesture.isDecided = true;
        setIsDragging(true);

        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          gesture.hasCaptured = true;
        } catch {
          // ignore
        }
      }
    }

    if (gesture.isDrag) {
      // deltaX is negative when dragging left
      const nextOffset = Math.min(0, deltaX);
      setDragOffset(nextOffset);
    }
  };

  const handlePanelPointerUpOrCancel = (e: React.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    if (gesture.hasCaptured) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    if (gesture.isDrag) {
      const deltaX = e.clientX - gesture.startX;
      const elapsed = Math.max(1, Date.now() - gesture.startTime);
      const velocityX = deltaX / elapsed; // negative if swiping left
      const panelWidth = panelRef.current?.offsetWidth || 300;

      setIsDragging(false);

      // Close if dragged left past ~35% of panel width or fast flick (velocity < -0.5)
      if (deltaX < -panelWidth * 0.35 || velocityX < -0.5) {
        closeSidebar();
      } else {
        setDragOffset(0);
      }
    }

    gestureRef.current = null;
    setPressedItemId(null);
  };

  // Calculate backdrop opacity and panel translation
  const panelWidth = panelRef.current?.offsetWidth || 300;
  const progress = isOpen
    ? Math.max(0, Math.min(1, 1 + dragOffset / panelWidth))
    : 0;

  const panelTransform = isOpen
    ? isDragging
      ? `translateX(${dragOffset}px)`
      : 'translateX(0)'
    : 'translateX(-100%)';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* =========================================================================
          DIM BACKDROP (rgba(0,0,0,0.45), slight blur, fading in)
          ========================================================================= */}
      <div
        id="sidebar-backdrop"
        aria-hidden="true"
        onClick={closeSidebar}
        style={{
          opacity: progress,
          pointerEvents: isOpen ? 'auto' : 'none',
          transition: isDragging
            ? 'none'
            : 'opacity 300ms cubic-bezier(0.4, 0, 0.2, 1)',
          zIndex: 'var(--z-sidebar-backdrop)',
        }}
        className="fixed inset-0 z-sidebar-backdrop bg-black/45 backdrop-blur-[3px] select-none touch-none"
      />

      {/* =========================================================================
          SLIDE-OVER PANEL (width: min(80vw, 300px), GPU smooth transform)
          ========================================================================= */}
      <div
        ref={panelRef}
        id="sidebar-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation Menu"
        onPointerDown={handlePanelPointerDown}
        onPointerMove={handlePanelPointerMove}
        onPointerUp={handlePanelPointerUpOrCancel}
        onPointerCancel={handlePanelPointerUpOrCancel}
        className={clsx(
          'fixed top-0 bottom-0 left-0 z-sidebar',
          'w-[min(80vw,300px)]',
          'bg-[#141418] border-r border-[#26262b] shadow-2xl',
          'flex flex-col justify-between',
          'overscroll-contain touch-pan-y select-none'
        )}
        style={{
          transform: panelTransform,
          transition: isDragging
            ? 'none'
            : 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1)',
          WebkitTapHighlightColor: 'transparent',
          willChange: 'transform',
          zIndex: 'var(--z-sidebar)',
        }}
      >
        {/* Panel Header: Logo + "Campus Rides" + Close Button (48px target) */}
        <div className="p-4 border-b border-white/5 flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between">
            {/* App Branding */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF8A1F] to-[#FF6A00] flex items-center justify-center text-white shadow-md shadow-[#FF7A1A]/20">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5">
                  Campus Rides
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#FF7A1A]/20 text-[#FF7A1A] font-semibold border border-[#FF7A1A]/30">
                    PWA
                  </span>
                </span>
                <span className="text-[11px] text-text-muted truncate max-w-[130px]">
                  {user ? user.name : 'Student Rides'}
                </span>
              </div>
            </div>

            {/* Close Button (48px target) */}
            <button
              ref={closeBtnRef}
              id="sidebar-panel-close-btn"
              type="button"
              onClick={closeSidebar}
              className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center text-text-muted hover:text-white active:scale-95 transition-transform cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Navigation Area (Menu + Account sections) */}
        <div className="flex-1 overflow-y-auto overscroll-contain py-3 px-2 flex flex-col gap-4">
          {/* Section 1: Menu */}
          <div className="flex flex-col gap-1">
            <div className="px-3 py-1 text-[11px] font-bold tracking-wider text-text-muted/60 uppercase">
              Menu
            </div>
            {menuItems.map((item, index) => {
              const isCurrent = location.pathname === item.path;
              const isPressed = pressedItemId === item.id;
              const Icon = item.icon;
              const staggerDelay = prefersReducedMotion ? '0ms' : `${index * 25 + 50}ms`;

              return (
                <div
                  key={`menu-${item.id}`}
                  id={`panel-item-${item.id}`}
                  className={clsx(
                    'relative h-12 min-h-[48px] flex items-center px-3 rounded-xl cursor-pointer select-none transition-all duration-150',
                    'sidebar-item-touch',
                    isCurrent && 'sidebar-item-current',
                    isPressed && !isCurrent && 'sidebar-item-pressed',
                    isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2.5'
                  )}
                  style={{
                    transitionDelay: isOpen ? staggerDelay : '0ms',
                    transitionDuration: '250ms',
                  }}
                  onPointerDown={() => setPressedItemId(item.id)}
                  onPointerUp={() => setPressedItemId(null)}
                  onPointerCancel={() => setPressedItemId(null)}
                  onPointerLeave={() => setPressedItemId(null)}
                  onClick={() => handleNavigate(item.path)}
                  role="button"
                  tabIndex={0}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {/* Glowing Vertical Orange Bar on Left Edge */}
                  <div
                    className={clsx(
                      'sidebar-orange-bar',
                      isCurrent && 'scale-y-100 opacity-100',
                      isPressed && !isCurrent && 'scale-y-100 opacity-80',
                      !isCurrent && !isPressed && 'scale-y-0 opacity-0'
                    )}
                  />

                  {/* Ambient Glow */}
                  <div
                    className={clsx(
                      'sidebar-ambient-glow rounded-xl',
                      isCurrent && 'opacity-100',
                      isPressed && !isCurrent && 'opacity-50',
                      !isCurrent && !isPressed && 'opacity-0'
                    )}
                  />

                  {/* Icon */}
                  <div
                    className={clsx(
                      'w-7 flex items-center justify-center shrink-0 z-10 transition-transform duration-150',
                      isPressed && 'scale-[0.97]'
                    )}
                  >
                    <Icon
                      strokeWidth={isCurrent ? 2.5 : 2}
                      className={clsx(
                        'w-5 h-5 transition-colors duration-150',
                        isCurrent
                          ? 'text-[#FF7A1A]'
                          : isPressed
                          ? 'text-white'
                          : 'text-text-muted'
                      )}
                    />
                  </div>

                  {/* Label & Badge */}
                  <div className="flex-1 flex items-center justify-between ml-3 z-10">
                    <span
                      className={clsx(
                        'text-sm transition-colors duration-150',
                        isCurrent
                          ? 'text-white font-bold'
                          : isPressed
                          ? 'text-white font-medium'
                          : 'text-text-muted font-medium'
                      )}
                    >
                      {item.label}
                    </span>

                    {Boolean(item.badge && item.badge > 0) && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FF7A1A] text-white text-[10px] font-bold shadow-sm">
                        {item.badge}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Section 2: Account */}
          <div className="flex flex-col gap-1 pt-1">
            <div className="px-3 py-1 text-[11px] font-bold tracking-wider text-text-muted/60 uppercase">
              Account
            </div>
            {accountItems.map((item, index) => {
              const isCurrent = location.pathname === item.path;
              const isPressed = pressedItemId === item.id;
              const Icon = item.icon;
              const staggerDelay = prefersReducedMotion
                ? '0ms'
                : `${(menuItems.length + index) * 25 + 50}ms`;

              return (
                <div
                  key={`account-${item.id}`}
                  id={`panel-item-${item.id}`}
                  className={clsx(
                    'relative h-12 min-h-[48px] flex items-center px-3 rounded-xl cursor-pointer select-none transition-all duration-150',
                    'sidebar-item-touch',
                    isCurrent && 'sidebar-item-current',
                    isPressed && !isCurrent && 'sidebar-item-pressed',
                    isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2.5'
                  )}
                  style={{
                    transitionDelay: isOpen ? staggerDelay : '0ms',
                    transitionDuration: '250ms',
                  }}
                  onPointerDown={() => setPressedItemId(item.id)}
                  onPointerUp={() => setPressedItemId(null)}
                  onPointerCancel={() => setPressedItemId(null)}
                  onPointerLeave={() => setPressedItemId(null)}
                  onClick={() => handleNavigate(item.path)}
                  role="button"
                  tabIndex={0}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  <div
                    className={clsx(
                      'sidebar-orange-bar',
                      isCurrent && 'scale-y-100 opacity-100',
                      isPressed && !isCurrent && 'scale-y-100 opacity-80',
                      !isCurrent && !isPressed && 'scale-y-0 opacity-0'
                    )}
                  />

                  <div
                    className={clsx(
                      'sidebar-ambient-glow rounded-xl',
                      isCurrent && 'opacity-100',
                      isPressed && !isCurrent && 'opacity-50',
                      !isCurrent && !isPressed && 'opacity-0'
                    )}
                  />

                  <div
                    className={clsx(
                      'w-7 flex items-center justify-center shrink-0 z-10 transition-transform duration-150',
                      isPressed && 'scale-[0.97]'
                    )}
                  >
                    <Icon
                      strokeWidth={isCurrent ? 2.5 : 2}
                      className={clsx(
                        'w-5 h-5 transition-colors duration-150',
                        isCurrent
                          ? 'text-[#FF7A1A]'
                          : isPressed
                          ? 'text-white'
                          : 'text-text-muted'
                      )}
                    />
                  </div>

                  <div className="flex-1 flex items-center justify-between ml-3 z-10">
                    <span
                      className={clsx(
                        'text-sm transition-colors duration-150',
                        isCurrent
                          ? 'text-white font-bold'
                          : isPressed
                          ? 'text-white font-medium'
                          : 'text-text-muted font-medium'
                      )}
                    >
                      {item.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer: User Card + Theme Toggle + Logout */}
        <div className="p-3 border-t border-white/5 flex flex-col gap-2.5 shrink-0 bg-white/[0.02]">
          {/* User Card */}
          <div
            onClick={() => handleNavigate('/profile')}
            className="flex items-center justify-between p-2 rounded-xl bg-white/5 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#FF7A1A]/20 text-[#FF7A1A] font-bold text-xs flex items-center justify-center shrink-0">
                {user ? user.name.charAt(0) : 'U'}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-white truncate">
                  {user ? user.name : 'Student'}
                </span>
                <span className="text-[10px] text-text-muted truncate">
                  {user?.email || ''}
                </span>
              </div>
            </div>

            <ThemeToggleButton />
          </div>

          {/* Animated Logout Button */}
          <LogoutButton
            className="w-full text-xs py-2.5"
            theme="dark"
            onLogout={() => {
              closeSidebar();
              navigate('/welcome');
            }}
          />
        </div>
      </div>
    </>,
    document.body
  );
};

export default Sidebar;
