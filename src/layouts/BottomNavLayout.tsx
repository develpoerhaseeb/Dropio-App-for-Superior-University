import React from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, Search, PlusCircle, Car, User } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import clsx from 'clsx';

const BottomNavLayout = () => {
  const location = useLocation();
  const { role } = useRole();

  const passengerTabs = [
    { icon: Home, label: 'Home', path: '/' },
    { icon: Search, label: 'Find', path: '/search' },
    { icon: Car, label: 'Rides', path: '/my-rides' },
    { icon: User, label: 'Profile', path: '/profile' }
  ];

  const riderTabs = [
    { icon: Home, label: 'Home', path: '/' },
    { icon: PlusCircle, label: 'Post', path: '/post' },
    { icon: Car, label: 'My Rides', path: '/my-rides' },
    { icon: User, label: 'Profile', path: '/profile' }
  ];

  const tabs = role === 'passenger' ? passengerTabs : riderTabs;

  return (
    <div className="flex flex-col h-screen bg-bg overflow-hidden">
      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>

      {/* Bottom Navigation */}
      <nav className="bg-surface border-t border-border px-6 py-3 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.03)] z-50">
        <div className="flex justify-between items-center max-w-md mx-auto">
          {tabs.map((tab) => {
            const isActive = location.pathname === tab.path;
            const Icon = tab.icon;
            
            return (
              <NavLink
                key={tab.path}
                to={tab.path}
                className="flex flex-col items-center gap-1 min-w-[64px]"
              >
                <div className={clsx(
                  "p-2 rounded-xl transition-all duration-300",
                  isActive 
                    ? "bg-primary-50 text-primary-600 scale-110" 
                    : "text-text-muted hover:bg-bg"
                )}>
                  <Icon className={clsx(
                    "w-5 h-5",
                    isActive ? "stroke-[2.5px]" : "stroke-2"
                  )} />
                </div>
                <span className={clsx(
                  "text-[10px] font-semibold transition-colors duration-300",
                  isActive ? "text-primary-600" : "text-text-muted"
                )}>
                  {tab.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default BottomNavLayout;
