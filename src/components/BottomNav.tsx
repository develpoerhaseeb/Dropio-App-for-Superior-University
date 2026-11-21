import { useState, useEffect } from 'react';
import type React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UNIFIED_TABS } from '../config/navTheme';
import { api } from '../api';
import clsx from 'clsx';

export const BottomNav: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  const [focusedTabId, setFocusedTabId] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    let mounted = true;
    const updatePending = () => {
      if (user?.id) {
        api.getIncomingRequests(user.id).then((reqs) => {
          if (mounted) {
            setPendingCount(reqs.filter((r) => r.status === 'pending').length);
          }
        }).catch(() => { });
      } else {
        if (mounted) setPendingCount(0);
      }
    };

    updatePending();
    window.addEventListener('campus-rides-requests-changed', updatePending);
    window.addEventListener('campus-rides-user-switched', updatePending);
    window.addEventListener('storage', updatePending);
    return () => {
      mounted = false;
      window.removeEventListener('campus-rides-requests-changed', updatePending);
      window.removeEventListener('campus-rides-user-switched', updatePending);
      window.removeEventListener('storage', updatePending);
    };
  }, [user?.id, location.pathname]);

  const tabs = UNIFIED_TABS;
  const activeTab = tabs.find((t) => location.pathname === t.path);
  const activeTabId = activeTab?.id ?? null;
  const interactiveTabId = hoveredTabId || focusedTabId;

  return (
    <div className="bottom-nav-container">
      <nav
        aria-label="Main"
        className="bottom-nav-bar"
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') {
            setHoveredTabId(null);
          }
        }}
      >
        {tabs.map((tab) => {
          const isCurrentRoute = tab.id === activeTabId;
          const isTargetOfInteraction = tab.id === interactiveTabId;

          // Full pop-up: hovered/focused tab, or active tab when nothing else is interacted with
          const isPopped = isTargetOfInteraction || (isCurrentRoute && !interactiveTabId);

          // Toned down: active tab while the user hovers or focuses ANOTHER tab
          const isTonedDown = isCurrentRoute && Boolean(interactiveTabId) && !isTargetOfInteraction;

          const isRidesTab = tab.id === 'rides';
          const Icon = tab.icon;

          return (
            <NavLink
              key={tab.id}
              to={tab.path}
              className={clsx('bottom-nav-item', isCurrentRoute && 'active')}
              aria-current={isCurrentRoute ? 'page' : undefined}
              style={{ '--tab-color': tab.color } as React.CSSProperties}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') {
                  setHoveredTabId(tab.id);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  setHoveredTabId((prev) => (prev === tab.id ? null : prev));
                }
              }}
              onFocus={() => setFocusedTabId(tab.id)}
              onBlur={() => setFocusedTabId((prev) => (prev === tab.id ? null : prev))}
            >
              <div
                className={clsx(
                  'bottom-nav-tile',
                  isPopped && 'is-popped',
                  isTonedDown && 'is-toned-down'
                )}
              >
                {/* Pending requests badge for Rides tab */}
                {isRidesTab && pendingCount > 0 && (
                  <span
                    className={clsx(
                      "absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full",
                      "bg-red-500 text-white text-[10px] font-bold flex items-center justify-center leading-none",
                      "shadow-md border-2 border-surface z-30 transition-transform duration-200",
                      isPopped ? "scale-110" : "scale-100"
                    )}
                    title={`${pendingCount} pending requests`}
                  >
                    {pendingCount}
                  </span>
                )}

                <Icon
                  strokeWidth={isPopped ? 2.75 : isTonedDown ? 2.3 : 2}
                  className="bottom-nav-icon"
                />
                <span
                  className="bottom-nav-label"
                  aria-hidden={!isPopped && !isTonedDown}
                >
                  {tab.label}
                </span>
              </div>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};

export default BottomNav;
