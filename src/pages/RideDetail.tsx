import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Car,
  Users,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import type { Ride, RideRequest } from '../types';
import { OfferMapPreview } from '../components/OfferMapPreview';
import { RequestCard } from '../components/RequestCard';
import { formatPrice } from '../config/app';
import { Button } from '../components/Button';
import clsx from 'clsx';

export const RideDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [ride, setRide] = useState<Ride | null>(null);
  const [requests, setRequests] = useState<RideRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const fetchRideData = useCallback(async () => {
    if (!id) return;
    try {
      const [r, reqs] = await Promise.all([
        api.getRideById(id),
        api.getRequestsForRide(id),
      ]);
      if (r) {
        setRide(r);
        setRequests(reqs);
      }
    } catch (e) {
      console.error('Failed to load ride detail', e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRideData();

    // Listen for requests changed event (e.g. simulated from dev tools or updated in localStorage)
    const handleRequestsChanged = () => {
      fetchRideData();
    };

    window.addEventListener('campus-rides-requests-changed', handleRequestsChanged);
    return () => {
      window.removeEventListener('campus-rides-requests-changed', handleRequestsChanged);
    };
  }, [fetchRideData]);

  const handleAcceptRequest = async (requestId: string) => {
    if (!ride) return;
    const targetReq = requests.find((r) => r.id === requestId);
    if (!targetReq) return;

    const seatsRequested = targetReq.seats || 1;
    if (ride.seatsAvailable < seatsRequested) {
      showToast('Not enough seats left on this ride', 'error');
      return;
    }

    setProcessingId(requestId);

    // Optimistic Update
    const prevRequests = [...requests];
    const prevRide = { ...ride };

    const updatedRequests = requests.map((req) =>
      req.id === requestId
        ? { ...req, status: 'accepted' as const, respondedAt: new Date().toISOString() }
        : req
    );
    const newBooked = (ride.seatsBooked ?? 0) + seatsRequested;
    const newAvailable = Math.max(0, (ride.seatsTotal ?? 3) - newBooked);

    setRequests(updatedRequests);
    setRide({
      ...ride,
      seatsBooked: newBooked,
      seatsAvailable: newAvailable,
    });
    showToast('Request accepted');

    try {
      await api.acceptRequest(requestId, user?.id);
      // Data re-synced via event
    } catch (err: any) {
      // Revert optimistic update
      setRequests(prevRequests);
      setRide(prevRide);
      showToast(err.message || 'Failed to accept request', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    setProcessingId(requestId);

    // Optimistic Update
    const prevRequests = [...requests];
    const updatedRequests = requests.map((req) =>
      req.id === requestId
        ? { ...req, status: 'rejected' as const, respondedAt: new Date().toISOString() }
        : req
    );
    setRequests(updatedRequests);
    showToast('Request rejected', 'success');

    try {
      await api.rejectRequest(requestId);
    } catch (err: any) {
      // Revert optimistic update
      setRequests(prevRequests);
      showToast(err.message || 'Failed to reject request', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
        <div className="w-10 h-10 border-3 border-primary-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-text-muted font-medium">Loading ride details...</p>
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center text-text-muted mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-text mb-1">Ride not found</h2>
        <p className="text-xs text-text-muted mb-5">This ride may have been removed or does not exist.</p>
        <Button
          variant="primary"
          onClick={() => navigate('/rides')}
        >
          Back to My Rides
        </Button>
      </div>
    );
  }

  const seatsTotal = ride.seatsTotal ?? ride.seats ?? (ride.vehicle?.type === 'bike' ? 1 : 3);
  const seatsBooked = ride.seatsBooked ?? Math.max(0, seatsTotal - (ride.seatsAvailable ?? seatsTotal));
  const seatsAvailable = Math.max(0, seatsTotal - seatsBooked);
  const isFull = seatsAvailable <= 0;

  const departureDate = new Date(ride.departureTime || ride.departAt || Date.now());
  const dateStr = departureDate.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = departureDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const pickupPoint = ride.from || {
    name: ride.origin,
    lat: 31.478,
    lng: 74.305,
  };
  const dropPoint = ride.to || {
    name: ride.destination,
    lat: 31.520,
    lng: 74.358,
  };

  const progressPercent = Math.min(100, Math.round((seatsBooked / Math.max(1, seatsTotal)) * 100));

  return (
    <div className="flex flex-col min-h-full px-4 pt-safe pb-24 bg-bg">
      {/* Top Header */}
      <div className="pt-2 pb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/rides')}
          className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text hover:text-primary-500 active:scale-95 transition-all cursor-pointer shadow-sm"
          aria-label="Back to rides"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400">
            Ride Management
          </span>
          <h1 className="text-base font-extrabold text-text truncate max-w-[220px]">
            {ride.origin} → {ride.destination}
          </h1>
        </div>
        <div className="w-10" />
      </div>

      {/* Map & Route Preview */}
      <div className="w-full h-52 rounded-2xl overflow-hidden border border-border mb-4 relative shadow-sm">
        <OfferMapPreview
          pickup={pickupPoint}
          destination={dropPoint}
          stops={ride.stops}
          routeCoordinates={ride.routePolyline}
          distanceKm={ride.distanceKm ?? ride.distance}
          durationMins={ride.durationMins ?? ride.duration}
        />
        <div className="absolute top-2.5 right-2.5 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-white border border-white/20 z-10 flex items-center gap-1.5 shadow-md">
          <Clock className="w-3 h-3 text-[#FF7A1A]" />
          <span>{dateStr} • {timeStr}</span>
        </div>
      </div>

      {/* Main Info Card: Price, Departure, Vehicle, Seats Progress */}
      <div className="bg-surface rounded-2xl p-4 border border-border shadow-sm mb-5 flex flex-col gap-4">
        {/* Price & Status Row */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-2xl font-black text-text">
              {formatPrice(ride.price)}
            </span>
            <span className="text-xs text-text-muted font-medium ml-1">/ passenger seat</span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={clsx(
                'px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide border',
                isFull
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
              )}
            >
              {isFull ? 'Ride Full' : `${seatsAvailable} seats open`}
            </span>
          </div>
        </div>

        {/* Departure & Vehicle Info */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-surface-2 p-2.5 rounded-xl border border-border/60 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary-500 shrink-0" />
            <div className="truncate">
              <p className="text-[10px] text-text-muted font-bold uppercase">Departure</p>
              <p className="font-semibold text-text truncate">{dateStr}, {timeStr}</p>
            </div>
          </div>

          <div className="bg-surface-2 p-2.5 rounded-xl border border-border/60 flex items-center gap-2">
            <Car className="w-4 h-4 text-primary-500 shrink-0" />
            <div className="truncate">
              <p className="text-[10px] text-text-muted font-bold uppercase">Vehicle</p>
              <p className="font-semibold text-text truncate capitalize">
                {ride.vehicle?.modelAndColor || ride.vehicle?.type || 'Standard Car'}
              </p>
            </div>
          </div>
        </div>

        {/* Seats Progress Bar ("1 of 3 booked") */}
        <div className="pt-2 border-t border-border/80 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-text flex items-center gap-1.5">
              <Users className="w-4 h-4 text-primary-500" />
              <span>{seatsBooked} of {seatsTotal} booked</span>
            </span>
            <span className="text-text-muted text-[11px] font-medium">
              {progressPercent}% capacity
            </span>
          </div>

          <div className="w-full h-3 bg-surface-2 rounded-full overflow-hidden p-0.5 border border-border/70">
            <div
              className={clsx(
                'h-full rounded-full transition-all duration-500 ease-out',
                progressPercent >= 100
                  ? 'bg-amber-500 shadow-sm shadow-amber-500/30'
                  : 'bg-gradient-to-r from-emerald-500 to-primary-500 shadow-sm'
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Requests Section */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-text">
              Passenger Requests
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-primary-500/15 text-primary-600 dark:text-primary-400 text-xs font-bold border border-primary-500/20">
              {requests.length}
            </span>
          </div>
          {isFull && (
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
              Ride full
            </span>
          )}
        </div>

        {requests.length > 0 ? (
          <div className="flex flex-col gap-3">
            {requests.map((req) => (
              <RequestCard
                key={req.id}
                request={req}
                onAccept={handleAcceptRequest}
                onReject={handleRejectRequest}
                isProcessing={processingId === req.id}
                isRideFull={isFull && req.status === 'pending'}
              />
            ))}
          </div>
        ) : (
          <div className="bg-surface rounded-2xl p-6 border border-border text-center flex flex-col items-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl bg-surface-2 flex items-center justify-center text-text-muted">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-text text-sm">
              No requests yet
            </h3>
            <p className="text-xs text-text-muted max-w-[260px] leading-relaxed">
              Students searching this route will see your ride.
            </p>
          </div>
        )}
      </div>

      {/* Floating Toast */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div
          style={{ zIndex: 'var(--z-toast)' }}
          className={clsx(
            'fixed bottom-6 left-1/2 -translate-x-1/2 z-toast',
            'px-4 py-2.5 rounded-xl text-xs font-bold shadow-2xl',
            'flex items-center gap-2 backdrop-blur-md animate-fade-in pointer-events-auto border',
            toastType === 'success'
              ? 'bg-neutral-900/90 text-white border-emerald-500/40'
              : 'bg-red-950/90 text-white border-red-500/50'
          )}
        >
          {toastType === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toastMessage}</span>
        </div>,
        document.body
      )}
    </div>
  );
};

export default RideDetail;
