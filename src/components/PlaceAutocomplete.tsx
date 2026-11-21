import { useState, useEffect, useRef, useId } from 'react';
import type React from 'react';
import { Search, X, MapPin, Loader2, WifiOff } from 'lucide-react';
import { api } from '../api';
import type { Place } from '../types';
import clsx from 'clsx';

export interface PlaceAutocompleteProps {
  id?: string;
  label?: string;
  placeholder?: string;
  value?: string;
  error?: string;
  icon?: React.ReactNode;
  rightAction?: React.ReactNode;
  disabled?: boolean;
  onSelectPlace: (place: Place) => void;
  onChangeText?: (text: string) => void;
  onClear?: () => void;
  className?: string;
}

export const PlaceAutocomplete: React.FC<PlaceAutocompleteProps> = ({
  id: propId,
  label,
  placeholder = 'Search place or address...',
  value = '',
  error,
  icon,
  rightAction,
  disabled = false,
  onSelectPlace,
  onChangeText,
  onClear,
  className,
}) => {
  const generatedId = useId();
  const inputId = propId || `place-autocomplete-${generatedId}`;
  const listboxId = `listbox-${inputId}`;

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' && !navigator.onLine);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync internal query with incoming value
  useEffect(() => {
    setQuery(value);
  }, [value]);

  // Debounced search (200ms) - Photon exclusively
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!isOpen) return;

    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const matches = await api.searchPlaces(trimmed);
        setSuggestions(matches);
        setActiveIndex(-1);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [query, isOpen]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (place: Place) => {
    setQuery(place.name);
    setIsOpen(false);
    onSelectPlace(place);
    onChangeText?.(place.name);
    api.saveRecentPlace(place);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuery('');
    setSuggestions([]);
    onChangeText?.('');
    onClear?.();
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        handleSelect(suggestions[activeIndex]);
      } else if (query.trim()) {
        const fallbackPlace: Place = {
          id: `custom-${Date.now()}`,
          name: query.trim(),
          area: 'Location',
          lat: 30.3753,
          lng: 69.3451,
        };
        handleSelect(fallbackPlace);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={clsx('relative w-full', className)}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-text-muted mb-1.5"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {/* Left Icon */}
        <div className="absolute left-3.5 flex items-center pointer-events-none text-text-muted">
          {icon || <Search className="w-4 h-4 text-text-muted/60" />}
        </div>

        {/* Input Field */}
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={listboxId}
          placeholder={placeholder}
          value={query}
          disabled={disabled}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            onChangeText?.(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={clsx(
            'w-full h-11 pl-10 pr-9 rounded-xl bg-surface-2 border text-text text-sm font-medium transition-all',
            'placeholder:text-text-muted/60 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500',
            error ? 'border-red-500 ring-1 ring-red-500' : 'border-border',
            disabled && 'opacity-60 cursor-not-allowed bg-surface/50'
          )}
        />

        {/* Right Icon / Clear / Spinner */}
        <div className="absolute right-2.5 flex items-center gap-1">
          {loading && (
            <Loader2 className="w-4 h-4 text-primary-500 animate-spin mr-1" />
          )}

          {query && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-full text-text-muted hover:text-text hover:bg-surface transition-colors cursor-pointer"
              title="Clear text"
              aria-label="Clear location"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {rightAction}
        </div>
      </div>

      {error && (
        <p className="mt-1 text-xs text-red-500 font-medium">{error}</p>
      )}

      {/* Dropdown Options */}
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          style={{ zIndex: 'var(--z-dock, 50)' }}
          className="absolute left-0 right-0 top-full mt-1.5 bg-surface border border-border rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto"
        >
          {isOffline ? (
            <div className="p-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-500" />
              <span>You are offline</span>
            </div>
          ) : loading ? (
            <div className="p-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <Loader2 className="w-3.5 h-3.5 text-primary-500 animate-spin" />
              Searching places...
            </div>
          ) : query.trim() ? (
            suggestions.length > 0 ? (
              <div className="py-1">
                {suggestions.map((place, idx) => (
                  <button
                    key={place.id}
                    id={`opt-${inputId}-${idx}`}
                    role="option"
                    aria-selected={activeIndex === idx}
                    type="button"
                    onClick={() => handleSelect(place)}
                    className={clsx(
                      'w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer',
                      activeIndex === idx
                        ? 'bg-primary-500/10 text-primary-600 dark:text-primary-400 font-medium'
                        : 'hover:bg-surface-2 text-text'
                    )}
                  >
                    <div className="w-7 h-7 rounded-lg bg-surface-2 text-primary-500 flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 truncate">
                      <div className="text-xs font-semibold text-text truncate">
                        {place.name}
                      </div>
                      {place.area && (
                        <div className="text-[10px] text-text-muted truncate">
                          {place.area}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-3 text-center">
                <p className="text-xs text-text-muted mb-2">No results found</p>
                <button
                  type="button"
                  onClick={() => {
                    const customPlace: Place = {
                      id: `custom-${Date.now()}`,
                      name: query.trim(),
                      area: 'Location',
                      lat: 30.3753,
                      lng: 69.3451,
                    };
                    handleSelect(customPlace);
                  }}
                  className="w-full py-1.5 px-3 rounded-lg bg-surface-2 text-primary-600 dark:text-primary-400 text-xs font-bold hover:bg-border transition-colors cursor-pointer"
                >
                  Use "{query}"
                </button>
              </div>
            )
          ) : (
            <div className="p-3 text-center text-xs text-text-muted">
              Type to search places with Photon
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PlaceAutocomplete;
