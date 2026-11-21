import { useEffect, useState, useCallback } from 'react';
import type React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpDown,
  PlusCircle,
  Car,
  ChevronDown,
  Check,
  RotateCcw,
} from 'lucide-react';
import { RideCard } from '../components/RideCard';
import { RideSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { SearchCombobox } from '../components/SearchCombobox';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Button } from '../components/Button';
import type { Place, MatchedRide } from '../types';
import { HamburgerButton } from '../context/SidebarContext';
import clsx from 'clsx';

type TimeFilter = 'all' | 'today' | 'tomorrow' | 'soon';
type SortOption = 'best' | 'earliest' | 'cheapest';

export const Search: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  // URL Query Parameters
  const fromParam = searchParams.get('from') || '';
  const toParam = searchParams.get('to') || '';
  const whenParam = (searchParams.get('when') as TimeFilter) || 'all';
  const sortParam = (searchParams.get('sort') as SortOption) || 'best';

  // Places state
  const [pickupPlace, setPickupPlace] = useState<Place | null>(null);
  const [dropoffPlace, setDropoffPlace] = useState<Place | null>(null);
  const [isSwapRotated, setIsSwapRotated] = useState(false);

  // Filters & sorting
  const [timeFilter, setTimeFilter] = useState<TimeFilter>(whenParam);
  const [sortOption, setSortOption] = useState<SortOption>(sortParam);

  // Results & UI state
  const [rides, setRides] = useState<MatchedRide[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestedRideIds, setRequestedRideIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Resolve initial places from URL query params
  useEffect(() => {
    let mounted = true;

    const resolvePlaces = async () => {
      let resolvedFrom: Place | null = null;
      let resolvedTo: Place | null = null;

      if (fromParam) {
        resolvedFrom = (await api.getPlaceById(fromParam)) || null;
        if (!resolvedFrom && searchParams.get('fromLat') && searchParams.get('fromLng')) {
          resolvedFrom = {
            id: fromParam,
            name: searchParams.get('fromName') || 'Pickup Point',
            area: '',
            lat: parseFloat(searchParams.get('fromLat')!),
            lng: parseFloat(searchParams.get('fromLng')!),
          };
        }
      }
      if (toParam) {
        resolvedTo = (await api.getPlaceById(toParam)) || null;
        if (!resolvedTo && searchParams.get('toLat') && searchParams.get('toLng')) {
          resolvedTo = {
            id: toParam,
            name: searchParams.get('toName') || 'Destination',
            area: '',
            lat: parseFloat(searchParams.get('toLat')!),
            lng: parseFloat(searchParams.get('toLng')!),
          };
        }
        // If not found by ID, search by text name
        if (!resolvedTo) {
          const searchRes = await api.searchPlaces(toParam);
          if (searchRes.length > 0) resolvedTo = searchRes[0];
        }
      }

      if (mounted) {
        if (resolvedFrom) setPickupPlace(resolvedFrom);
        if (resolvedTo) setDropoffPlace(resolvedTo);
      }
    };

    resolvePlaces();
    return () => {
      mounted = false;
    };
  }, [fromParam, toParam, user, searchParams]);

  // Synchronize state changes to URL query parameters
  const updateUrlParams = useCallback(
    (from?: Place | null, to?: Place | null, when?: TimeFilter, sort?: SortOption) => {
      const nextParams = new URLSearchParams();
      const currentFrom = from !== undefined ? from : pickupPlace;
      const currentTo = to !== undefined ? to : dropoffPlace;
      const currentWhen = when !== undefined ? when : timeFilter;
      const currentSort = sort !== undefined ? sort : sortOption;

      if (currentFrom) {
        nextParams.set('from', currentFrom.id);
        if (currentFrom.lat != null) nextParams.set('fromLat', String(currentFrom.lat));
        if (currentFrom.lng != null) nextParams.set('fromLng', String(currentFrom.lng));
        if (currentFrom.name) nextParams.set('fromName', currentFrom.name);
      }
      if (currentTo) {
        nextParams.set('to', currentTo.id);
        if (currentTo.lat != null) nextParams.set('toLat', String(currentTo.lat));
        if (currentTo.lng != null) nextParams.set('toLng', String(currentTo.lng));
        if (currentTo.name) nextParams.set('toName', currentTo.name);
      }
      if (currentWhen && currentWhen !== 'all') nextParams.set('when', currentWhen);
      if (currentSort && currentSort !== 'best') nextParams.set('sort', currentSort);

      setSearchParams(nextParams, { replace: true });
    },
    [pickupPlace, dropoffPlace, timeFilter, sortOption, setSearchParams]
  );

  // Search rides API call
  useEffect(() => {
    let mounted = true;

    const fetchSearchResults = async () => {
      setLoading(true);
      try {
        const results = await api.searchRides({
          fromId: pickupPlace?.id,
          toId: dropoffPlace?.id,
          fromPlace: pickupPlace || undefined,
          toPlace: dropoffPlace || undefined,
          when: timeFilter,
          sort: sortOption,
          currentUserId: user?.id,
          currentUserUniversityDomain: user?.universityDomain,
        });

        if (mounted) {
          setRides(results);
        }
      } catch (err) {
        console.error('Failed to search rides', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchSearchResults();
    return () => {
      mounted = false;
    };
  }, [pickupPlace, dropoffPlace, timeFilter, sortOption]);

  // Handle location swap
  const handleSwapLocations = () => {
    setIsSwapRotated((prev) => !prev);
    const nextPickup = dropoffPlace;
    const nextDropoff = pickupPlace;
    setPickupPlace(nextPickup);
    setDropoffPlace(nextDropoff);
    updateUrlParams(nextPickup, nextDropoff);
  };

  // Handle requesting a seat
  const handleRequestRide = async (rideId: string) => {
    if (!user) return;
    try {
      await api.requestRide(rideId, user.id, pickupPlace?.id);
      setRequestedRideIds((prev) => [...prev, rideId]);
      setToastMessage('Seat requested successfully! Driver has been notified.');
      setTimeout(() => setToastMessage(null), 3500);
    } catch {
      alert('Could not submit request. Please try again.');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-bg pb-24">
      {/* Sticky Header with Routing Controls */}
      <div className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-border shadow-sm pt-safe">
        <div className="px-4 py-3 flex items-center gap-3">
          <HamburgerButton />
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-12 h-12 rounded-2xl bg-surface-2 hover:bg-border text-text transition-colors flex items-center justify-center shrink-0 border border-border"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-text truncate">Find a Ride</h1>
            <p className="text-[11px] text-text-muted">
              {rides.length} ride{rides.length === 1 ? '' : 's'} available
            </p>
          </div>
        </div>

        {/* Search & Location Bar */}
        <div className="px-4 pb-3 flex flex-col gap-2.5">
          <div className="relative flex flex-col gap-2">
            {/* Pickup Field */}
            {/* Pickup Combobox */}
            <div>
              <SearchCombobox
                id="search-pickup"
                value={pickupPlace}
                onChange={(_val, place) => {
                  setPickupPlace(place || null);
                  if (place) api.saveRecentPlace(place);
                  updateUrlParams(place || null, undefined);
                }}
                placeholder="Pickup (e.g. Current location)"
              />
            </div>

            {/* Drop-off Combobox */}
            <div>
              <SearchCombobox
                id="search-dropoff"
                value={dropoffPlace}
                onChange={(_val, place) => {
                  setDropoffPlace(place || null);
                  if (place) api.saveRecentPlace(place);
                  updateUrlParams(undefined, place || null);
                }}
                placeholder="Where to?"
              />
            </div>

            {/* Swap Button */}
            <button
              type="button"
              onClick={handleSwapLocations}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-surface border border-border shadow-md flex items-center justify-center text-text hover:text-primary-600 active:scale-90 transition-all"
              title="Swap pickup and drop-off"
              aria-label="Swap pickup and drop-off"
            >
              <ArrowUpDown
                className={clsx(
                  'w-3.5 h-3.5 transition-transform duration-300',
                  isSwapRotated ? 'rotate-180' : 'rotate-0'
                )}
              />
            </button>
          </div>

          {/* Time Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
            {[
              { id: 'all', label: 'All Times' },
              { id: 'today', label: 'Today' },
              { id: 'tomorrow', label: 'Tomorrow' },
              { id: 'soon', label: 'Leaving soon (<6h)' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  const nextWhen = chip.id as TimeFilter;
                  setTimeFilter(nextWhen);
                  updateUrlParams(undefined, undefined, nextWhen);
                }}
                className={clsx(
                  'px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all',
                  timeFilter === chip.id
                    ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 shadow-sm'
                    : 'bg-surface-2 text-text-muted hover:text-text border border-border'
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Sort Segmented Control */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
              Sort by
            </span>
            <div className="flex bg-surface-2 p-1 rounded-xl border border-border">
              {[
                { id: 'best', label: 'Best match' },
                { id: 'earliest', label: 'Earliest' },
                { id: 'cheapest', label: 'Cheapest' },
              ].map((sort) => (
                <button
                  key={sort.id}
                  type="button"
                  onClick={() => {
                    const nextSort = sort.id as SortOption;
                    setSortOption(nextSort);
                    updateUrlParams(undefined, undefined, undefined, nextSort);
                  }}
                  className={clsx(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all',
                    sortOption === sort.id
                      ? 'bg-surface text-text shadow-sm'
                      : 'text-text-muted hover:text-text'
                  )}
                >
                  {sort.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="px-4 pt-4 flex flex-col gap-4">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center gap-2 animate-form-enter shadow-sm">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Results List */}
        {loading ? (
          <div className="flex flex-col gap-3.5">
            <RideSkeleton />
            <RideSkeleton />
            <RideSkeleton />
          </div>
        ) : rides.length > 0 ? (
          <div className="flex flex-col gap-3.5">
            {rides.map((ride) => (
              <RideCard
                key={ride.id}
                ride={ride}
                mode="passenger"
                driverName={ride.driver?.name || 'Campus Driver'}
                driverRating={ride.driver?.rating || 5.0}
                matchLabel={ride.matchLabel}
                isRequested={requestedRideIds.includes(ride.id)}
                onRequest={handleRequestRide}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Car className="w-8 h-8" />}
            title="No rides yet"
            description="No rides yet. Rides appear here once someone offers one."
            action={
              <div className="flex flex-col sm:flex-row items-center gap-2.5 mt-3">
                <Button
                  variant="primary"
                  onClick={() => navigate('/offer')}
                  icon={<PlusCircle className="w-4 h-4" />}
                >
                  Offer a ride
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTimeFilter('all');
                    updateUrlParams(undefined, undefined, 'all');
                  }}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Show all times
                </Button>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
};

export default Search;

