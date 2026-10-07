import React, { useState, useEffect } from 'react';
import { CHARACTER_IMAGE_PATH } from '../config/character';
import clsx from 'clsx';

export const WalkingCharacter = () => {
  const [phase, setPhase] = useState<'walk' | 'arrive' | 'idle'>('walk');

  useEffect(() => {
    // Phase 1: Walk in (0 -> 2200ms)
    const arriveTimer = setTimeout(() => {
      setPhase('arrive');
    }, 2200);

    // Phase 2: Arrive lean (2200ms -> 2800ms)
    const idleTimer = setTimeout(() => {
      setPhase('idle');
    }, 2800);

    return () => {
      clearTimeout(arriveTimer);
      clearTimeout(idleTimer);
    };
  }, []);

  return (
    <div className="relative flex flex-col items-center justify-end h-full">
      {/* 
        Nested divs to separate translation (X) from bobbing (Y/Rotate) 
        and state-based animations.
      */}
      <div
        className={clsx(
          "char-translate-wrap w-full flex justify-center",
          phase === 'walk' ? 'animate-[char-translate-mobile_2.2s_ease-out_forwards] lg:animate-[char-translate-desktop_2.2s_ease-out_forwards]' : ''
        )}
      >
        <div
          className={clsx(
            "char-bob-wrap relative z-10",
            phase === 'walk' ? 'animate-[char-bob_0.35s_linear_infinite]' : '',
            phase === 'arrive' ? 'animate-[char-arrive_0.6s_ease-out_forwards]' : '',
            phase === 'idle' ? 'animate-[char-idle_4s_ease-in-out_infinite]' : ''
          )}
        >
          <img
            src={CHARACTER_IMAGE_PATH}
            alt="Student walking"
            className="w-48 lg:w-72 object-contain drop-shadow-xl"
            style={{ maxHeight: '60vh' }}
          />
        </div>
      </div>
      
      {/* Ground Shadow */}
      <div 
        className={clsx(
          "shadow-pulse-wrap absolute bottom-0 w-32 lg:w-48 h-4 bg-black/20 rounded-[100%] blur-sm z-0",
          phase === 'walk' ? 'animate-[shadow-pulse_0.35s_linear_infinite]' : 'opacity-30 scale-100 transition-all duration-1000'
        )} 
        style={{ marginBottom: '-8px' }}
      />
    </div>
  );
};
