import { Home, PlusCircle, Car, User, type LucideIcon } from 'lucide-react';

export interface TabConfig {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  path: string;
}

export interface TabThemeMeta {
  icon: LucideIcon;
  label: string;
  color: string;
}

export const NAV_THEME_CONFIG: Record<string, TabThemeMeta> = {
  home: {
    icon: Home,
    label: 'Home',
    color: '#FF7A1A', // Vivid orange
  },
  offer: {
    icon: PlusCircle,
    label: 'Offer',
    color: '#2F80ED', // Vivid blue
  },
  rides: {
    icon: Car,
    label: 'Rides',
    color: '#10B981', // Vivid emerald
  },
  profile: {
    icon: User,
    label: 'Profile',
    color: '#8B5CF6', // Vivid violet
  },
};

export const UNIFIED_TABS: TabConfig[] = [
  { id: 'home', ...NAV_THEME_CONFIG.home, path: '/' },
  { id: 'offer', ...NAV_THEME_CONFIG.offer, path: '/offer' },
  { id: 'rides', ...NAV_THEME_CONFIG.rides, path: '/rides' },
  { id: 'profile', ...NAV_THEME_CONFIG.profile, path: '/profile' },
];
