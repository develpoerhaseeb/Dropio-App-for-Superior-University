import React from 'react';
import { Outlet } from 'react-router-dom';
import { WalkingCharacter } from '../components/WalkingCharacter';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

const AuthLayout = () => {
  return (
    <div className="min-h-screen bg-auth-gradient flex flex-col relative overflow-hidden">
      {/* Title */}
      <header className="w-full pt-8 pb-4 flex justify-between items-center px-6 z-20">
        <div className="w-10"></div> {/* spacer for centering */}
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-gray-900 drop-shadow-sm text-center">
          Campus Rides
        </h1>
        <ThemeToggleButton className="bg-white/20 hover:bg-white/30 text-gray-900 dark:text-gray-900 backdrop-blur-sm" />
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col lg:flex-row items-center justify-center lg:items-end w-full max-w-6xl mx-auto px-4 lg:px-8 pb-12">
        
        {/* Character Section */}
        <div className="w-full lg:w-1/2 flex justify-center lg:justify-end h-64 lg:h-[600px] mb-8 lg:mb-0 lg:pr-12 relative z-10 pointer-events-none">
          <WalkingCharacter />
        </div>

        {/* Form Section */}
        <div className="w-full lg:w-1/2 flex justify-center lg:justify-start z-20">
          <div className="w-full max-w-md animate-form-enter">
            <Outlet />
          </div>
        </div>

      </main>
    </div>
  );
};

export default AuthLayout;
