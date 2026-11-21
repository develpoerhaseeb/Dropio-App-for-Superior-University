import React from 'react';
import { Outlet } from 'react-router-dom';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

const AuthLayout = () => {
  return (
    <div className="min-h-screen bg-auth-gradient flex items-center justify-center p-5 relative overflow-hidden">
      {/* Theme toggle at top-right corner */}
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggleButton className="bg-white/20 hover:bg-white/30 text-white dark:text-white backdrop-blur-sm shadow-sm" />
      </div>

      {/* Centered card container (max-width 420px, vertically and horizontally centered) */}
      <main className="w-full max-w-[420px] flex items-center justify-center z-10">
        <Outlet />
      </main>
    </div>
  );
};

export default AuthLayout;
