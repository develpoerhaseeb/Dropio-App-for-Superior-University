import { useState } from 'react';
import type React from 'react';
import {
  Car,
  Bell,
  Clock,
  Users,
  Search,
  CheckCircle,
  Plus,
  Minus,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { HamburgerButton } from '../context/SidebarContext';
import { SearchCombobox } from '../components/SearchCombobox';
import { RideCard } from '../components/RideCard';
import { EmptyState } from '../components/EmptyState';
import { RideSkeleton } from '../components/Skeleton';
import type { Place, MatchedRide } from '../types';
import { Button } from '../components/Button';
import clsx from 'clsx';

type WhenOption = 'now' | 'today' | 'tomorrow';

export const Request: React.FC = () => {
  const { user } = useAuth();

  // Form State
  const [pickupPlace, setPickupPlace] = useState<Place | null>(() => ({
    id: 'current-location',
    name: 'Current location',
    area: 'Your GPS position',
    lat: 31.4815,
    lng: 74.303,
  }));
  const [dropoffPlace, setDropoffPlace] = useState<Place | null>(null);
  const [whenOption, setWhenOption] = useState<WhenOption>('now');
  const [selectedTime, setSelectedTime] = useState<string>('17:00');
  const [seatsNeeded, setSeatsNeeded] = useState<number>(1);

  // Search & Results State
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [matchingRides, setMatchingRides] = useState<MatchedRide[]>([]);
  const [requestedRideIds, setRequestedRideIds] = useState<string[]>([]);

  // Alerts State
  const [isCreatingAlert, setIsCreatingAlert] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Check Availability Handler
  const handleCheckAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dropoffPlace) {
      setToastMessage('Please select a destination first');
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);

    try {
      const rides = await api.checkAvailability({
        fromPlaceId: pickupPlace?.id,
        toPlaceId: dropoffPlace.id,
        when: whenOption,
        seats: seatsNeeded,
      });
      setMatchingRides(rides);
    } catch (err) {
      console.error('Failed to check availability:', err);
      setMatchingRides([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Request a Seat on a specific ride
  const handleRequestSeat = async (rideId: string) => {
    if (!user) return;
    try {
      await api.requestRide(rideId, user.id, pickupPlace?.id);
      setRequestedRideIds((prev) => [...prev, rideId]);
      setToastMessage('Seat request submitted! Driver will be notified.');
      setTimeout(() => setToastMessage(null), 3500);
    } catch {
      setToastMessage('Could not submit seat request. Try again.');
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  // Create Waiting Alert when no ride matches
  const handleCreateAlert = async () => {
    if (!user || !dropoffPlace) return;
    setIsCreatingAlert(true);

    const timeLabel =
      whenOption === 'now'
        ? 'Leaving now'
        : `${whenOption === 'today' ? 'Today' : 'Tomorrow'} at ${selectedTime}`;

    try {
      await api.createRideAlert({
        userId: user.id,
        origin: pickupPlace?.name || 'Current location',
        destination: dropoffPlace.name,
        when: timeLabel,
        seatsNeeded,
      });

      setToastMessage(
        "Alert created! You'll be notified as soon as a driver offers this route."
      );
      setTimeout(() => setToastMessage(null), 4000);
    } catch {
      setToastMessage('Failed to create ride alert.');
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setIsCreatingAlert(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full bg-bg pb-12 pt-safe select-none">
      {/* Top Header */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-border/60 bg-surface/80 backdrop-blur-md sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <HamburgerButton />
          <div>
            <h1 className="text-xl font-extrabold text-text tracking-tight">
              Request a Ride
            </h1>
            <p className="text-xs text-text-muted">
              Check driver availability or set an alert
            </p>
          </div>
        </div>
      </div>

      {/* Main Form Container */}
      <div className="max-w-lg mx-auto w-full px-4 pt-4 flex flex-col gap-4">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="p-3 bg-surface border border-primary-500/30 rounded-xl text-xs font-semibold text-text shadow-lg flex items-center gap-2 animate-form-enter">
            <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Request Form Card */}
        <form
          onSubmit={handleCheckAvailability}
          className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-4"
        >
          {/* Pickup Input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Pickup Location
            </label>
            <SearchCombobox
              value={pickupPlace}
              onChange={(_val, place) => setPickupPlace(place || null)}
              placeholder="Search pickup area or location..."
            />
          </div>

          {/* Drop-off Input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary-500" />
              Destination
            </label>
            <SearchCombobox
              value={dropoffPlace}
              onChange={(_val, place) => setDropoffPlace(place || null)}
              placeholder="Where are you going?"
            />
          </div>

          {/* When Chips */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary-500" />
              Departure Time
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'now', label: 'Now' },
                { id: 'today', label: 'Today' },
                { id: 'tomorrow', label: 'Tomorrow' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWhenOption(opt.id as WhenOption)}
                  className={clsx(
                    'py-2 px-3 rounded-xl text-xs font-bold transition-all text-center cursor-pointer',
                    whenOption === opt.id
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 shadow-xs'
                      : 'bg-surface-2 text-text-muted hover:text-text border border-border'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Time Picker if Today or Tomorrow */}
            {whenOption !== 'now' && (
              <div className="mt-2 flex items-center gap-2 p-2.5 rounded-xl bg-surface-2 border border-border">
                <Clock className="w-4 h-4 text-text-muted shrink-0" />
                <span className="text-xs font-semibold text-text">Time:</span>
                <input
                  type="time"
                  value={selectedTime}
                  onChange={(e) => setSelectedTime(e.target.value)}
                  className="bg-transparent text-xs font-bold text-text focus:outline-none flex-1"
                />
              </div>
            )}
          </div>

          {/* Seats Needed Stepper */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-surface-2 border border-border">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-primary-500" />
              <div>
                <span className="text-xs font-bold text-text block">
                  Seats needed
                </span>
                <span className="text-[10px] text-text-muted block">
                  Number of passengers
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSeatsNeeded((s) => Math.max(1, s - 1))}
                disabled={seatsNeeded <= 1}
                className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text disabled:opacity-40 transition-colors"
                aria-label="Decrease seats"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-sm font-extrabold text-text min-w-[16px] text-center">
                {seatsNeeded}
              </span>
              <button
                type="button"
                onClick={() => setSeatsNeeded((s) => Math.min(3, s + 1))}
                disabled={seatsNeeded >= 3}
                className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text disabled:opacity-40 transition-colors"
                aria-label="Increase seats"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            fullWidth
            size="lg"
            disabled={!dropoffPlace}
            isLoading={isLoading}
            icon={<Search className="w-4 h-4" />}
          >
            Check availability
          </Button>
        </form>

        {/* Results Section */}
        {hasSearched && (
          <div className="flex flex-col gap-3 mt-2">
            {isLoading ? (
              <div className="space-y-3">
                <RideSkeleton />
                <RideSkeleton />
              </div>
            ) : matchingRides.length > 0 ? (
              <>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-text-muted uppercase tracking-wider">
                    {matchingRides.length} ride
                    {matchingRides.length > 1 ? 's' : ''} available
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Seats matched
                  </span>
                </div>

                {matchingRides.map((ride) => (
                  <RideCard
                    key={ride.id}
                    ride={ride}
                    mode="passenger"
                    matchLabel={ride.matchLabel}
                    driverName={ride.driver?.name}
                    driverRating={ride.driver?.rating}
                    isRequested={requestedRideIds.includes(ride.id)}
                    onRequest={handleRequestSeat}
                  />
                ))}
              </>
            ) : (
              /* No Rides Matching -> Friendly Empty State with Alert Button */
              <EmptyState
                icon={<Car className="w-8 h-8" />}
                title="No rides yet"
                description="No rides yet. Rides appear here once someone offers one."
                action={
                  <Button
                    variant="primary"
                    onClick={handleCreateAlert}
                    isLoading={isCreatingAlert}
                    icon={<Bell className="w-4 h-4" />}
                    className="mt-3"
                  >
                    Notify me when a ride is available
                  </Button>
                }
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Request;
