import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { unreadCount as getUnreadNotificationsCount } from '../services/notifications';
import { HamburgerButton } from '../context/SidebarContext';
import { reverseGeocode, calculateDistance } from '../api/geocode';

interface HomeHeaderProps {
  currentCoords?: { lat: number; lng: number } | null;
  onRequestPermission?: () => void;
  isSearchOpen?: boolean;
}

export const HomeHeader = ({ currentCoords, onRequestPermission, isSearchOpen }: HomeHeaderProps = {}) => {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [placeName, setPlaceName] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLocationOff, setIsLocationOff] = useState<boolean>(false);

  const lastCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Notifications unread count
  useEffect(() => {
    let mounted = true;
    const updateCount = async () => {
      if (user?.id) {
        try {
          const count = await getUnreadNotificationsCount(user.id);
          if (mounted) setUnreadCount(count);
        } catch {
          if (mounted) setUnreadCount(0);
        }
      } else {
        if (mounted) setUnreadCount(0);
      }
    };

    updateCount();
    window.addEventListener('campus-rides-notifications-changed', updateCount);
    window.addEventListener('storage', updateCount);
    window.addEventListener('focus', updateCount);
    return () => {
      mounted = false;
      window.removeEventListener('campus-rides-notifications-changed', updateCount);
      window.removeEventListener('storage', updateCount);
      window.removeEventListener('focus', updateCount);
    };
  }, [user?.id]);

  // Handle new coordinates from watchPosition or prop
  const handleCoords = useCallback((lat: number, lng: number) => {
    setIsLocationOff(false);

    const prev = lastCoordsRef.current;
    if (!prev) {
      // First successful location fix: immediate geocode
      lastCoordsRef.current = { lat, lng };
      setIsLoading(true);
      reverseGeocode(lat, lng)
        .then((name) => {
          setPlaceName(name || 'Current location');
        })
        .catch(() => {
          setPlaceName('Current location');
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    // Check if user moved more than 500m
    const distanceMeters = calculateDistance(prev.lat, prev.lng, lat, lng);
    if (distanceMeters > 500) {
      lastCoordsRef.current = { lat, lng };
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setIsLoading(true);
      debounceTimerRef.current = setTimeout(() => {
        reverseGeocode(lat, lng)
          .then((name) => {
            setPlaceName(name || 'Current location');
          })
          .catch(() => {
            setPlaceName('Current location');
          })
          .finally(() => {
            setIsLoading(false);
          });
      }, 500);
    }
  }, []);

  // Sync if currentCoords prop updates from parent
  useEffect(() => {
    if (currentCoords?.lat != null && currentCoords?.lng != null) {
      handleCoords(currentCoords.lat, currentCoords.lng);
    }
  }, [currentCoords, handleCoords]);

  // Watch position and monitor permissions
  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setIsLoading(false);
      setIsLocationOff(true);
      return;
    }

    let isMounted = true;

    // Check Permissions API if supported
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then((status) => {
        if (!isMounted) return;
        if (status.state === 'denied') {
          setIsLocationOff(true);
          setIsLoading(false);
        }
        status.onchange = () => {
          if (!isMounted) return;
          if (status.state === 'denied') {
            setIsLocationOff(true);
            setIsLoading(false);
          } else if (status.state === 'granted') {
            setIsLocationOff(false);
          }
        };
      }).catch(() => {});
    }

    // Start watchPosition for real-time sensor updates
    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (!isMounted) return;
          handleCoords(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
          if (!isMounted) return;
          setIsLoading(false);
          if (err.code === err.PERMISSION_DENIED || err.code === err.POSITION_UNAVAILABLE) {
            setIsLocationOff(true);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 10000,
        }
      );
    } catch {
      setIsLoading(false);
      setIsLocationOff(true);
    }

    return () => {
      isMounted = false;
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [handleCoords]);

  // Re-open location permission flow when tapping "Location off"
  const handleLocationOffClick = () => {
    setIsLocationOff(false);
    setIsLoading(true);

    if (onRequestPermission) {
      onRequestPermission();
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handleCoords(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
          setIsLoading(false);
          if (err.code === err.PERMISSION_DENIED || err.code === err.POSITION_UNAVAILABLE) {
            setIsLocationOff(true);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    } else {
      setIsLoading(false);
      setIsLocationOff(true);
    }
  };

  if (!user) return null;

  return (
    <header className="flex items-center justify-between py-2 px-4 mb-1">
      <div className="flex items-center gap-3">
        <HamburgerButton disabled={isSearchOpen} />
        <div>
          <h2 className="text-xl font-bold text-text">
            Hello, {user.name.split(' ')[0]} 👋
          </h2>
          <div className="flex items-center text-sm font-medium text-text-muted mt-0.5 min-h-[20px]">
            <MapPin className="w-3.5 h-3.5 mr-1 text-primary-500 shrink-0" />
            {isLoading ? (
              <span
                data-testid="location-skeleton"
                className="inline-block w-28 h-3.5 bg-surface-2 dark:bg-border/60 rounded animate-pulse"
                aria-label="Loading location..."
              />
            ) : isLocationOff ? (
              <button
                type="button"
                id="header-location-off-btn"
                onClick={handleLocationOffClick}
                className="text-amber-600 dark:text-amber-400 font-semibold text-xs hover:underline cursor-pointer flex items-center gap-1 focus:outline-none"
                title="Location is off. Tap to re-enable location access"
              >
                Location off
              </button>
            ) : (
              <span className="truncate max-w-[190px]" title={placeName}>
                {placeName || 'Current location'}
              </span>
            )}
          </div>
        </div>
      </div>
      
      <div className="flex items-center gap-1.5">
        <Link 
          to="/notifications"
          id="home-header-bell-btn"
          className="relative p-2.5 bg-surface-2 rounded-full text-text hover:opacity-80 transition-opacity flex items-center justify-center cursor-pointer"
          title="Notifications"
          aria-label="View notifications"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span
              id="home-header-bell-badge"
              className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-[#FF7A1A] text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-surface shadow-sm animate-pulse"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>
      </div>
    </header>
  );
};
