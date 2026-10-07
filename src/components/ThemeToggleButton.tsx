import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import clsx from 'clsx';

export const ThemeToggleButton = ({ className }: { className?: string }) => {
  const { theme, setTheme, isDark } = useTheme();

  const toggle = () => {
    // If currently dark, switch to light. If light, switch to dark. 
    // Ignore 'system' when manually toggling for simplicity, or toggle between light/dark explicitly
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <button
      onClick={toggle}
      className={clsx(
        "relative p-2 rounded-full overflow-hidden transition-colors hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300",
        className
      )}
      aria-label="Toggle theme"
    >
      <div className={clsx(
        "transition-transform duration-500 ease-in-out",
        isDark ? "rotate-90 scale-0" : "rotate-0 scale-100"
      )}>
        <Sun className="w-5 h-5 absolute top-2 left-2" />
      </div>
      
      <div className={clsx(
        "transition-transform duration-500 ease-in-out",
        isDark ? "rotate-0 scale-100" : "-rotate-90 scale-0"
      )}>
        <Moon className="w-5 h-5" />
      </div>
    </button>
  );
};
