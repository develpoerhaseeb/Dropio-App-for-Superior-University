import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import clsx from 'clsx';
import { LogoutAnimationOverlay } from './LogoutAnimationOverlay';

interface LogoutButtonProps {
  theme?: 'light' | 'dark';
  className?: string;
  onLogout?: () => void;
}

export const LogoutButton: React.FC<LogoutButtonProps> = ({ 
  theme = 'light', 
  className,
  onLogout
}) => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    if (isLoggingOut) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const executeLogout = () => {
      if (onLogout) {
        onLogout();
      } else {
        logout();
        navigate('/welcome');
      }
    };

    if (prefersReducedMotion) {
      executeLogout();
      return;
    }

    setIsLoggingOut(true);
  };

  return (
    <>
      <button
        onClick={handleLogout}
        disabled={isLoggingOut}
        aria-label="Log out"
        className={clsx(
          'logout-btn relative flex items-center justify-between px-5 py-3 rounded-xl font-semibold transition-all duration-300 outline-none focus:ring-2 focus:ring-offset-2',
          theme === 'light' 
            ? 'bg-[#1e2235] text-white hover:bg-[#2a2e45] focus:ring-[#1e2235]' 
            : 'bg-white text-gray-900 border border-gray-200 hover:bg-gray-50 focus:ring-gray-200',
          isLoggingOut && 'cursor-not-allowed opacity-90',
          !isLoggingOut && 'hover:scale-[1.02]',
          className
        )}
      >
      <span>Log Out</span>
      
      <div className="logout-btn-icon-wrapper ml-3 relative w-6 h-6 overflow-hidden flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6 overflow-visible" aria-hidden="true">
          
          {/* Speed Lines */}
          <g className="logout-speed-lines" stroke="#5b5fe0" strokeWidth="1.5" strokeLinecap="round" opacity="0">
            <line x1="0" y1="11" x2="4" y2="11" />
            <line x1="1" y1="15" x2="5" y2="15" />
          </g>

          {/* Stick Figure */}
          <g 
            className="logout-figure-static" 
            fill="none" 
            stroke="#5b5fe0" 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          >
            <circle cx="8" cy="7" r="2" />
            <path d="M8 9 V15" />
            <path d="M5 11 L8 9 L11 11" />
            <path d="M6 19 L8 15 L10 19" />
          </g>

          {/* Door Frame & Door */}
          <g className="logout-door-group">
            {/* Frame */}
            <path d="M14 2 H22 V22 H14" fill="none" stroke="currentColor" strokeWidth="2" className={theme === 'light' ? 'text-gray-600' : 'text-gray-300'} />
            
            {/* Door Panel */}
            <g className="logout-door" style={{ transformOrigin: '22px 12px' }}>
              <rect x="14" y="2" width="8" height="20" fill="#5b5fe0" />
              <circle cx="16" cy="12" r="1" fill="#ffffff" />
            </g>
          </g>
          
        </svg>
      </div>
    </button>
    
    {isLoggingOut && (
      <LogoutAnimationOverlay 
        onComplete={() => {
          if (onLogout) onLogout();
          else {
            logout();
            navigate('/welcome');
          }
        }} 
      />
    )}
    </>
  );
};
