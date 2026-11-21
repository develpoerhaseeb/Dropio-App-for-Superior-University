import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../types';

interface AuthContextType {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const syncUser = () => {
      const storedUser = localStorage.getItem('campus_ride_user');
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (e) {
          console.error('Failed to parse stored user', e);
        }
      } else {
        setUser(null);
      }
      setIsLoading(false);
    };

    syncUser();
    window.addEventListener('campus-rides-user-switched', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('campus-rides-user-switched', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  const login = (newUser: User) => {
    setUser(newUser);
    localStorage.setItem('campus_ride_user', JSON.stringify(newUser));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('campus_ride_user');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
