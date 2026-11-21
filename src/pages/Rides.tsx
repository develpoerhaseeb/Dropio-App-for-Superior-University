import { useEffect, useState } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  Clock,
  Users,
  PlusCircle,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Bell,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import type { Ride, RideRequest, User, RideAlert } from '../types';
import { RequestCard } from '../components/RequestCard';
import { EmptyState } from '../components/EmptyState';
import { RideSkeleton } from '../components/Skeleton';
import { formatPrice } from '../config/app';
import { HamburgerButton } from '../context/SidebarContext';
import { Button } from '../components/Button';
import clsx from 'clsx';

type Segment = 'offering' | 'joined' | 'waiting';

export const Rides: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeSegment, setActiveSegment] = useState<Segment>('offering');

  // Offering data
  const [offeredRides, setOfferedRides] = useState<Ride[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<
    (RideRequest & { passenger: User; ride: Ride })[]
  >([]);

  // Joined data
  const [myRequests, setMyRequests] = useState<
    (RideRequest & { ride: Ride; driver: User })[]
  >([]);

  // Waiting alerts data
  const [alerts, setAlerts] = useState<RideAlert[]>([]);

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Fetch rides data
  useEffect(() => {
    let mounted = true;
    if (!user) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const [offered, incoming, requests, userAlerts] = await Promise.all([
          api.getMyOfferedRides(user.id),
          api.getIncomingRequests(user.id),
          api.getMyRequests(user.id),
          api.getMyAlerts(user.id),
        ]);

        if (mounted) {
          setOfferedRides(offered);
          setIncomingRequests(incoming);
          setMyRequests(requests);
          setAlerts(userAlerts);
        }
      } catch (err) {
        console.error('Failed to fetch rides data', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchData();

    const handleRequestsChanged = () => {
      fetchData();
    };

    window.addEventListener('campus-rides-requests-changed', handleRequestsChanged);
    window.addEventListener('campus-rides-user-switched', handleRequestsChanged);

    return () => {
      mounted = false;
      window.removeEventListener('campus-rides-requests-changed', handleRequestsChanged);
      window.removeEventListener('campus-rides-user-switched', handleRequestsChanged);
    };
  }, [user]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [rideToCancel, setRideToCancel] = useState<Ride | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCancelRequest = async (requestId: string) => {
    try {
      await api.cancelRequest(requestId);
      setMyRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'cancelled' as const } : r))
      );
      showToast('Request cancelled', 'success');
    } catch {
      showToast('Failed to cancel request', 'error');
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    const targetReq = incomingRequests.find((r) => r.id === requestId);
    if (!targetReq) return;

    const ride = offeredRides.find((r) => r.id === targetReq.rideId);
    if (!ride) return;

    const seatsRequested = targetReq.seats || 1;
    const currentTotal = ride.seatsTotal ?? ride.seats ?? (ride.vehicle?.type === 'bike' ? 1 : 3);
    const currentBooked = ride.seatsBooked ?? Math.max(0, currentTotal - (ride.seatsAvailable ?? currentTotal));
    const currentAvailable = Math.max(0, currentTotal - currentBooked);

    if (currentAvailable < seatsRequested) {
      showToast('Ride full — cannot accept more passengers', 'error');
      return;
    }

    setProcessingId(requestId);

    // Optimistic Update
    const prevRequests = [...incomingRequests];
    const prevOffered = [...offeredRides];

    const updatedRequests = incomingRequests.map((req) =>
      req.id === requestId
        ? { ...req, status: 'accepted' as const, respondedAt: new Date().toISOString() }
        : req
    );
    const updatedOffered = offeredRides.map((r) => {
      if (r.id === ride.id) {
        const newBooked = currentBooked + seatsRequested;
        const newAvailable = Math.max(0, currentTotal - newBooked);
        return {
          ...r,
          seatsBooked: newBooked,
          seatsAvailable: newAvailable,
        };
      }
      return r;
    });

    setIncomingRequests(updatedRequests);
    setOfferedRides(updatedOffered);
    showToast('Request accepted', 'success');

    try {
      await api.acceptRequest(requestId, user?.id);
    } catch (err: any) {
      setIncomingRequests(prevRequests);
      setOfferedRides(prevOffered);
      showToast(err.message || 'Failed to accept request', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    setProcessingId(requestId);

    // Optimistic Update
    const prevRequests = [...incomingRequests];
    const updatedRequests = incomingRequests.map((req) =>
      req.id === requestId
        ? { ...req, status: 'rejected' as const, respondedAt: new Date().toISOString() }
        : req
    );

    setIncomingRequests(updatedRequests);
    showToast('Request declined', 'success');

    try {
      await api.rejectRequest(requestId);
    } catch (err: any) {
      setIncomingRequests(prevRequests);
      showToast(err.message || 'Failed to decline request', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmCancelRide = async () => {
    if (!rideToCancel) return;
    setIsCancelling(true);
    try {
      await api.cancelRide(rideToCancel.id);
      setOfferedRides((prev) =>
        prev.map((r) =>
          r.id === rideToCancel.id ? { ...r, status: 'cancelled' as const } : r
        )
      );
      setToastMessage('Ride cancelled successfully');
      setTimeout(() => setToastMessage(null), 3000);
    } catch {
      alert('Could not cancel ride. Please try again.');
    } finally {
      setIsCancelling(false);
      setRideToCancel(null);
    }
  };

  const handleCancelAlert = async (alertId: string) => {
    try {
      await api.cancelAlert(alertId);
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch {
      alert('Failed to cancel alert');
    }
  };

  return (
    <div className="flex flex-col min-h-full px-4 pt-safe pb-8 bg-bg">
      {/* Page Header */}
      <div className="pt-2 pb-4 flex items-center gap-3">
        <HamburgerButton />
        <div>
          <h1 className="text-2xl font-bold text-text mb-0.5">Your Rides</h1>
          <p className="text-xs text-text-muted">
            Manage rides you are offering, joined seats, and waiting alerts
          </p>
        </div>
      </div>

      {/* Segmented Control (Offering vs Joined vs Waiting) */}
      <div className="flex bg-surface-2 p-1.5 rounded-2xl mb-6 border border-border">
        <button
          type="button"
          onClick={() => setActiveSegment('offering')}
          className={clsx(
            'flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all',
            activeSegment === 'offering'
              ? 'bg-surface text-text shadow-sm'
              : 'text-text-muted hover:text-text'
          )}
        >
          <span>Offering</span>
          {offeredRides.length > 0 && (
            <span
              className={clsx(
                'text-xs px-2 py-0.5 rounded-full font-semibold',
                activeSegment === 'offering'
                  ? 'bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-400'
                  : 'bg-surface text-text-muted'
              )}
            >
              {offeredRides.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSegment('joined')}
          className={clsx(
            'flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all',
            activeSegment === 'joined'
              ? 'bg-surface text-text shadow-sm'
              : 'text-text-muted hover:text-text'
          )}
        >
          <span>Joined</span>
          {myRequests.length > 0 && (
            <span
              className={clsx(
                'text-xs px-2 py-0.5 rounded-full font-semibold',
                activeSegment === 'joined'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-surface text-text-muted'
              )}
            >
              {myRequests.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSegment('waiting')}
          className={clsx(
            'flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all',
            activeSegment === 'waiting'
              ? 'bg-surface text-text shadow-sm'
              : 'text-text-muted hover:text-text'
          )}
        >
          <span>Waiting</span>
          {alerts.length > 0 && (
            <span
              className={clsx(
                'text-xs px-2 py-0.5 rounded-full font-semibold',
                activeSegment === 'waiting'
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                  : 'bg-surface text-text-muted'
              )}
            >
              {alerts.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: OFFERING SEGMENT */}
      {activeSegment === 'offering' && (
        <div className="flex flex-col gap-6">
          {loading ? (
            <>
              <RideSkeleton />
              <RideSkeleton />
            </>
          ) : offeredRides.length > 0 ? (
            offeredRides.map((ride) => {
              const requestsForThisRide = incomingRequests.filter(
                (r) => r.rideId === ride.id
              );
              const pendingRequests = requestsForThisRide.filter(
                (r) => r.status === 'pending'
              );
              const pendingCount = pendingRequests.length;
              const seatsTotal = ride.seatsTotal ?? ride.seats ?? (ride.vehicle?.type === 'bike' ? 1 : 3);
              const seatsBooked = ride.seatsBooked ?? Math.max(0, seatsTotal - (ride.seatsAvailable ?? seatsTotal));
              const seatsAvailable = Math.max(0, seatsTotal - seatsBooked);
              const isFull = seatsAvailable <= 0;

              const timeStr = new Date(ride.departureTime).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const dateStr = new Date(ride.departureTime).toLocaleDateString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              });

              return (
                <div
                  key={ride.id}
                  id={`offered-ride-${ride.id}`}
                  onClick={() => navigate(`/rides/${ride.id}`)}
                  className="bg-surface rounded-2xl p-4 border border-border shadow-sm flex flex-col gap-4 cursor-pointer hover:border-primary-500/40 hover:shadow-md transition-all active:scale-[0.99] select-none"
                >
                  {/* Ride Summary */}
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400">
                          {dateStr} • {timeStr}
                        </span>
                        {/* Orange badge for pending requests count */}
                        {pendingCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF7A1A] text-white text-[11px] font-extrabold shadow-sm flex items-center gap-1 animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            {pendingCount} {pendingCount === 1 ? 'request pending' : 'requests pending'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-text mt-0.5">
                        {ride.origin} → {ride.destination}
                      </h3>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-extrabold text-text">
                        {formatPrice(ride.price)}
                      </span>
                      <p className="text-[10px] text-text-muted">per seat</p>
                    </div>
                  </div>

                  {/* Badges & Actions */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2.5 text-xs text-text-muted flex-wrap">
                      <div className="flex items-center gap-1.5 bg-surface-2 px-2.5 py-1 rounded-lg">
                        <Users className="w-3.5 h-3.5 text-primary-500" />
                        <span className="font-semibold text-text">
                          {seatsBooked} of {seatsTotal} booked
                        </span>
                        <span className="text-[11px] text-text-muted">
                          ({seatsAvailable} free)
                        </span>
                      </div>
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-md font-semibold text-[11px] uppercase tracking-wide border',
                          ride.status === 'active' &&
                            'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
                          ride.status === 'scheduled' &&
                            'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400 border-sky-200 dark:border-sky-800',
                          ride.status === 'cancelled' &&
                            'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 border-red-200 dark:border-red-800',
                          ride.status === 'completed' &&
                            'bg-surface-2 text-text-muted border-border'
                        )}
                      >
                        {ride.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 ml-auto" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => navigate(`/rides/${ride.id}`)}
                        className="px-3 py-1 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 border border-primary-500/20 text-xs font-bold hover:bg-primary-500/20 transition-all cursor-pointer"
                      >
                        Manage &amp; Details →
                      </button>

                      {ride.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRideToCancel(ride);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                          title="Cancel this ride"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Requests Section - ALWAYS rendered */}
                  <div
                    className="pt-3 border-t border-border flex flex-col gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-text">
                          Requests ({requestsForThisRide.length})
                        </h4>
                        {pendingCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF7A1A] text-white text-[10px] font-extrabold shadow-sm animate-pulse">
                            {pendingCount} pending
                          </span>
                        )}
                      </div>
                      {isFull && (
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          Ride full
                        </span>
                      )}
                    </div>

                    {requestsForThisRide.length > 0 ? (
                      <div className="flex flex-col gap-2.5">
                        {requestsForThisRide.map((req) => (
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
                      <div className="bg-surface-2/60 rounded-xl p-3.5 text-center border border-dashed border-border/70">
                        <p className="text-xs text-text-muted font-medium">
                          No requests yet. Students searching this route will see your ride.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <EmptyState
              icon={<Car className="w-8 h-8" />}
              title="No rides offered yet"
              description="Have empty seats on your commute? Offer a ride to help campus peers split gas!"
              action={
                <Button
                  variant="primary"
                  onClick={() => navigate('/offer')}
                  icon={<PlusCircle className="w-4 h-4" />}
                  className="mt-2"
                >
                  Offer a Ride
                </Button>
              }
            />
          )}
        </div>
      )}

      {/* Tab 2: JOINED SEGMENT */}
      {activeSegment === 'joined' && (
        <div className="flex flex-col gap-4">
          {loading ? (
            <>
              <RideSkeleton />
              <RideSkeleton />
            </>
          ) : myRequests.length > 0 ? (
            myRequests.map((req) => {
              const ride = req.ride;
              const timeStr = new Date(ride.departureTime).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const dateStr = new Date(ride.departureTime).toLocaleDateString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              });

              return (
                <div
                  key={req.id}
                  id={`joined-req-${req.id}`}
                  className="bg-surface rounded-2xl p-4 border border-border shadow-sm flex flex-col gap-3"
                >
                  {/* Status Indicator Bar */}
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5 text-xs text-text-muted">
                      <Clock className="w-3.5 h-3.5 text-primary-500" />
                      <span>{dateStr} at {timeStr}</span>
                    </div>

                    <span
                      className={clsx(
                        'px-2.5 py-1 rounded-full text-xs font-bold capitalize flex items-center gap-1',
                        req.status === 'accepted' &&
                          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
                        req.status === 'pending' &&
                          'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
                        req.status === 'rejected' &&
                          'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400',
                        req.status === 'cancelled' &&
                          'bg-surface-2 text-text-muted'
                      )}
                    >
                      {req.status === 'accepted' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {req.status === 'pending' && <AlertCircle className="w-3.5 h-3.5" />}
                      {req.status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                      {req.status === 'accepted' ? 'Accepted' : req.status}
                    </span>
                  </div>

                  {/* Route & Driver */}
                  <div>
                    <h3 className="text-base font-bold text-text">
                      {ride.origin} → {ride.destination}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Driver: <span className="font-semibold text-text">{req.driver.name}</span> {req.driver.rating != null ? `(★ ${req.driver.rating.toFixed(1)})` : '(New)'}
                    </p>
                  </div>

                  {/* Price & Cancel Action */}
                  <div className="pt-2 border-t border-border flex justify-between items-center text-xs">
                    <div>
                      <span className="text-text-muted">Fare: </span>
                      <span className="text-sm font-extrabold text-text">
                        {formatPrice(ride.price)}
                      </span>
                    </div>

                    {req.status !== 'cancelled' && req.status !== 'rejected' && (
                      <button
                        type="button"
                        id={`cancel-req-btn-${req.id}`}
                        onClick={() => handleCancelRequest(req.id)}
                        className="px-2.5 py-1 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                        title="Cancel this request"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancel request</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <EmptyState
              icon={<Search className="w-8 h-8" />}
              title="No joined rides yet"
              description="You have not requested any seats yet. Search rides heading your way!"
              action={
                <Button
                  variant="primary"
                  onClick={() => navigate('/search')}
                  icon={<Search className="w-4 h-4" />}
                  className="mt-2"
                >
                  Find a Ride
                </Button>
              }
            />
          )}
        </div>
      )}

      {/* Tab 3: WAITING ALERTS SEGMENT */}
      {activeSegment === 'waiting' && (
        <div className="flex flex-col gap-4">
          {alerts.length > 0 ? (
            alerts.map((alt) => (
              <div
                key={alt.id}
                className="bg-surface rounded-2xl p-4 border border-border shadow-sm flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    Waiting for driver
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCancelAlert(alt.id)}
                    className="p-1 rounded-md text-text-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    title="Cancel Alert"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-text">
                    {alt.origin} → {alt.destination}
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-text-muted mt-1.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary-500" />
                      {alt.when}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-primary-500" />
                      {alt.seatsNeeded} seat{alt.seatsNeeded > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <EmptyState
              icon={<Bell className="w-8 h-8" />}
              title="No waiting alerts"
              description="When no rides match your route, you can set an alert to be notified when a driver posts."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/request')}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 text-white font-bold text-sm shadow-md shadow-primary-500/20 hover:opacity-95 flex items-center gap-2 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  Request a Ride
                </button>
              }
            />
          )}
        </div>
      )}

      {/* Confirmation Dialog: Cancel Ride */}
      {rideToCancel && typeof document !== 'undefined' && createPortal(
        <div
          style={{ zIndex: 'var(--z-modal)' }}
          className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in pointer-events-auto"
        >
          <div className="w-full max-w-sm bg-surface border border-border rounded-2xl p-5 shadow-2xl flex flex-col gap-4 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text">Cancel Ride?</h3>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Are you sure you want to cancel your ride from{' '}
                <strong className="text-text">{rideToCancel.origin}</strong> to{' '}
                <strong className="text-text">{rideToCancel.destination}</strong>?
                This cannot be undone and it will be removed from search results.
              </p>
            </div>
            <div className="flex gap-2.5 mt-1">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setRideToCancel(null)}
                className="flex-1 py-2.5 rounded-xl bg-surface-2 text-text text-xs font-semibold hover:bg-border transition-colors cursor-pointer"
              >
                Keep ride
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancelRide}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 shadow-md shadow-red-600/20 transition-all active:scale-95 cursor-pointer"
              >
                {isCancelling ? 'Cancelling...' : 'Yes, cancel ride'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast Notification */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div
          style={{ zIndex: 'var(--z-toast)' }}
          className={clsx(
            'fixed bottom-20 left-1/2 -translate-x-1/2 z-toast px-4 py-2.5 rounded-xl text-xs font-bold shadow-xl flex items-center gap-2 animate-fade-in backdrop-blur-md border pointer-events-auto',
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

export default Rides;

