import { useState, useEffect, useRef, useId } from 'react';
import type React from 'react';
import { Search, X, Clock, MapPin, Navigation, WifiOff } from 'lucide-react';
import { api } from '../api';
import type { Place } from '../types';
import clsx from 'clsx';

interface SearchComboboxProps {
  id?: string;
  placeholder?: string;
  value?: string | Place | null;
  selectedPlace?: Place | null;
  onChange?: (value: string, place?: Place | null) => void;
  onSelectPlace?: (place: Place) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  dropdownClassName?: string;
}

export const SearchCombobox: React.FC<SearchComboboxProps> = ({
  id: propId,
  placeholder = 'Search destination or area...',
  value,
  selectedPlace: _selectedPlace,
  onChange,
  onSelectPlace,
  onFocus,
  onBlur,
  autoFocus = false,
  className,
  inputClassName,
  dropdownClassName,
}) => {
  const generatedId = useId();
  const inputId = propId || `combobox-${generatedId}`;
  const listboxId = `listbox-${inputId}`;

  const initialQuery = typeof value === 'string' ? value : value?.name || '';
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<Place[]>([]);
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
    if (typeof value === 'string') {
      setQuery(value);
    } else if (value) {
      setQuery(value.name);
    } else {
      setQuery('');
    }
  }, [value]);

  // Load recent places
  useEffect(() => {
    api.getRecentPlaces().then(setRecentPlaces).catch(() => {});
  }, []);

  // Debounced search (200ms)
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!isOpen) return;

    if (!query.trim()) {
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
        const results = await api.searchPlaces(query);
        setSuggestions(results);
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
        onBlur?.();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onBlur]);

  const handleSelect = (place: Place) => {
    setQuery(place.name);
    setIsOpen(false);
    onBlur?.();
    if (onChange) onChange(place.name, place);
    if (onSelectPlace) onSelectPlace(place);
    api.saveRecentPlace(place);
  };

  const handleSelectCustom = () => {
    if (!query.trim()) return;
    const customPlace: Place = {
      id: `custom-${Date.now()}`,
      name: query.trim(),
      area: 'Selected destination',
      lat: 30.3753,
      lng: 69.3451,
    };
    handleSelect(customPlace);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuery('');
    setSuggestions([]);
    if (onChange) onChange('', null);
    inputRef.current?.focus();
  };

  const handleClearRecents = (e: React.MouseEvent) => {
    e.stopPropagation();
    api.clearRecentPlaces();
    setRecentPlaces([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const totalOptions = query.trim()
      ? suggestions.length
      : recentPlaces.length;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev < totalOptions - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : totalOptions - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && totalOptions > 0) {
        if (query.trim() && suggestions[activeIndex]) {
          handleSelect(suggestions[activeIndex]);
        } else if (!query.trim() && recentPlaces[activeIndex]) {
          handleSelect(recentPlaces[activeIndex]);
        }
      } else if (query.trim()) {
        handleSelectCustom();
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      onBlur?.();
    }
  };

  const highlightMatches = (text: string, q: string) => {
    if (!q.trim()) return text;
    const regex = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <span key={i} className="text-primary-600 dark:text-primary-400 font-extrabold underline">
          {part}
        </span>
      ) : (
        part
      )
    );
  };

  return (
    <div ref={containerRef} className={clsx('relative w-full', className)}>
      <div className="relative flex items-center">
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
          autoFocus={autoFocus}
          onFocus={() => {
            setIsOpen(true);
            onFocus?.();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (onChange) onChange(e.target.value, null);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={clsx(
            'w-full h-11 pl-3.5 pr-9 rounded-xl bg-surface text-text text-sm font-semibold placeholder:text-text-muted/70 placeholder:font-normal border border-border focus:border-primary-500 focus:outline-none transition-colors shadow-sm',
            inputClassName
          )}
        />

        {query ? (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 p-1 rounded-full text-text-muted hover:text-text hover:bg-surface-2 transition-colors cursor-pointer"
            title="Clear text"
            aria-label="Clear destination input"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <Search className="absolute right-3 w-4 h-4 text-text-muted/60 pointer-events-none" />
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className={clsx(
            'absolute left-0 right-0 top-full mt-1.5 bg-surface border border-border rounded-2xl shadow-xl z-50 overflow-hidden max-h-[320px] overflow-y-auto',
            dropdownClassName
          )}
        >
          {isOffline ? (
            <div className="p-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-500" />
              <span>You are offline</span>
            </div>
          ) : loading ? (
            <div className="p-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-primary-500 border-t-transparent animate-spin" />
              Searching places...
            </div>
          ) : query.trim() ? (
            suggestions.length > 0 ? (
              <div className="py-1">
                {suggestions.map((place, idx) => (
                  <button
                    key={place.id}
                    id={`option-${inputId}-${idx}`}
                    role="option"
                    aria-selected={activeIndex === idx}
                    type="button"
                    onClick={() => handleSelect(place)}
                    className={clsx(
                      'w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer',
                      activeIndex === idx
                        ? 'bg-primary-50/80 dark:bg-primary-950/40 text-text'
                        : 'hover:bg-surface-2 text-text'
                    )}
                  >
                    <div className="w-7 h-7 rounded-lg bg-surface-2 text-primary-500 flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 truncate">
                      <div className="text-xs font-bold text-text truncate">
                        {highlightMatches(place.name, query)}
                      </div>
                      <div className="text-[10px] text-text-muted truncate">
                        {place.area}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-3 text-center">
                <p className="text-xs text-text-muted mb-2">No matching place found</p>
                <button
                  type="button"
                  onClick={handleSelectCustom}
                  className="w-full py-2 px-3 rounded-xl bg-surface-2 text-primary-600 dark:text-primary-400 text-xs font-bold hover:bg-border transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Use "{query}" anyway
                </button>
              </div>
            )
          ) : recentPlaces.length > 0 ? (
            <div className="py-2 flex flex-col gap-1">
              <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-text-muted uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-primary-500" />
                  Recent Searches
                </span>
                <button
                  type="button"
                  onClick={handleClearRecents}
                  className="text-[10px] text-text-muted hover:text-red-500 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              </div>
              {recentPlaces.map((place, idx) => (
                <button
                  key={place.id}
                  id={`option-${inputId}-${idx}`}
                  role="option"
                  aria-selected={activeIndex === idx}
                  type="button"
                  onClick={() => handleSelect(place)}
                  className={clsx(
                    'w-full px-3.5 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer',
                    activeIndex === idx
                      ? 'bg-primary-50/80 dark:bg-primary-950/40 text-text'
                      : 'hover:bg-surface-2 text-text'
                  )}
                >
                  <Clock className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <div className="flex-1 truncate">
                    <span className="text-xs font-semibold text-text truncate">
                      {place.name}
                    </span>
                    <span className="text-[10px] text-text-muted ml-2">
                      {place.area}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-4 text-center text-xs text-text-muted">
              Type to search places with Photon
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchCombobox;
