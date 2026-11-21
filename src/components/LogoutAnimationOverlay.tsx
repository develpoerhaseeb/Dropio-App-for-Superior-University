import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface LogoutAnimationOverlayProps {
  onComplete: () => void;
}

export const LogoutAnimationOverlay: React.FC<LogoutAnimationOverlayProps> = ({ onComplete }) => {
  // Lock scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  // Timer to complete
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onComplete();
      return;
    }

    const timer = setTimeout(() => {
      onComplete();
    }, 3000);
    return () => clearTimeout(timer);
  }, [onComplete]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      style={{ zIndex: 'var(--z-modal)' }}
      className="fixed inset-0 z-modal bg-[#1e2235]/95 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300"
    >
      <div className="logout-overlay-wrapper relative w-64 h-80 md:w-80 md:h-96 flex flex-col items-center justify-center">
        
        <svg viewBox="0 0 100 120" className="w-full h-full max-h-[350px] overflow-visible" aria-hidden="true">
          {/* Bright doorway glow behind the door */}
          <rect x="40" y="20" width="30" height="80" fill="#ffffff" className="doorway-light" opacity="0" />
          
          {/* Speed Lines */}
          <g className="overlay-speed-lines" stroke="#5b5fe0" strokeWidth="2" strokeLinecap="round" opacity="0">
            <line x1="0" y1="55" x2="8" y2="55" />
            <line x1="2" y1="75" x2="10" y2="75" />
          </g>

          {/* Door Frame */}
          <path d="M40 20 H70 V100 H40" fill="none" stroke="#374151" strokeWidth="3" />
          
          {/* Stick Figure */}
          <g 
            className="overlay-figure" 
            fill="none" 
            stroke="#5b5fe0" 
            strokeWidth="3.5" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          >
            <circle cx="20" cy="40" r="5" />
            <path d="M20 45 V70" />
            <path d="M12 55 L20 45 L28 55" />
            <path d="M12 90 L20 70 L28 90" />
          </g>

          {/* Door Panel */}
          <g className="overlay-door" style={{ transformOrigin: '70px 60px' }}>
            <rect x="40" y="20" width="30" height="80" fill="#5b5fe0" />
            <circle cx="45" cy="60" r="2" fill="#ffffff" />
          </g>
        </svg>

        {/* Text fading in at the end */}
        <div className="absolute bottom-[-40px] md:bottom-[-60px] overlay-text-fade text-white text-xl md:text-2xl font-bold tracking-wide">
          See you soon!
        </div>
      </div>
    </div>,
    document.body
  );
};
