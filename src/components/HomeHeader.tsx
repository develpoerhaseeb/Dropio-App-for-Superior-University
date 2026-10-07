import React, { useEffect, useState } from 'react';
import { Bell, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { ThemeToggleButton } from './ThemeToggleButton';

export const HomeHeader = () => {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Quick mock fetch for unread notifications/requests
    if (user) {
      api.getPendingRequests(user.id).then(reqs => setUnreadCount(reqs.length));
    }
  }, [user]);

  if (!user) return null;

  return (
    <div className="flex items-center justify-between py-2 px-4 mb-2">
      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Hello, {user.name.split(' ')[0]} 👋
        </h2>
        <div className="flex items-center text-sm font-medium text-gray-500 mt-0.5">
          <MapPin className="w-3.5 h-3.5 mr-1 text-primary-500" />
          UCLA Campus
        </div>
      </div>
      
      <div className="flex items-center gap-1">
        <ThemeToggleButton />
        <button className="relative p-2.5 bg-surface-2 rounded-full text-text hover:opacity-80 transition-opacity">
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-red-500 border-2 border-surface rounded-full"></span>
          )}
        </button>
      </div>
    </div>
  );
};
