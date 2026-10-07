import React from 'react';
import clsx from 'clsx';
import { useRole } from '../context/RoleContext';

export const RoleToggle = () => {
  const { role, setRole } = useRole();

  return (
    <div className="flex justify-center w-full my-4 px-4">
      <div className="relative flex w-full max-w-sm bg-surface-2 p-1 rounded-full shadow-inner">
        {/* Sliding Indicator */}
        <div
          className={clsx(
            "absolute top-1 bottom-1 w-[calc(50%-4px)] bg-surface rounded-full shadow transition-transform duration-300 ease-out",
            role === 'passenger' ? 'translate-x-0' : 'translate-x-[calc(100%+4px)]'
          )}
        />
        
        {/* Buttons */}
        <button
          onClick={() => setRole('passenger')}
          className={clsx(
            "relative flex-1 py-2.5 text-sm font-semibold rounded-full transition-colors z-10",
            role === 'passenger' ? 'text-text' : 'text-text-muted'
          )}
        >
          Passenger
        </button>
        <button
          onClick={() => setRole('rider')}
          className={clsx(
            "relative flex-1 py-2.5 text-sm font-semibold rounded-full transition-colors z-10",
            role === 'rider' ? 'text-text' : 'text-text-muted'
          )}
        >
          Rider
        </button>
      </div>
    </div>
  );
};
