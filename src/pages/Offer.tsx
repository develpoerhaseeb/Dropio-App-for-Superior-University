import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  ArrowLeft,
  Navigation,
  MapPin,
  Plus,
  Trash2,
  Calendar,
  Clock,
  Car,
  Bike,
  ShieldCheck,
  AlertTriangle,
  Locate,
  CheckCircle2,
  Share2,
  Users,
  ChevronRight,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { getMultiStopRoute, reverseGeocode } from '../api/routing';
import { COST_PER_KM, formatPrice } from '../config/app';
import type { Place, Ride } from '../types';
import PlaceAutocomplete from '../components/PlaceAutocomplete';
import OfferMapPreview, { type RoutePoint } from '../components/OfferMapPreview';
import clsx from 'clsx';
import { Button } from '../components/Button';

// Storage key for draft
const DRAFT_STORAGE_KEY = 'campus_offer_draft';

// Haversine distance in meters
function getHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLam = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) * Math.sin(dLam / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Calculate next half hour string "HH:mm"
function getNextHalfHourString(): string {
  const now = new Date();
  const minutes = now.getMinutes();
  let targetHours = now.getHours();
  let targetMinutes = 30;

  if (minutes < 30) {
    targetMinutes = 30;
  } else {
    targetMinutes = 0;
    targetHours = (targetHours + 1) % 24;
  }

  return `${String(targetHours).padStart(2, '0')}:${String(targetMinutes).padStart(2, '0')}`;
}

// Format ISO departure string from date + time
function formatDepartureISO(
  whenType: 'today' | 'tomorrow' | 'custom',
  customDate: string,
  timeStr: string
): string {
  const date = new Date();
  if (whenType === 'tomorrow') {
    date.setDate(date.getDate() + 1);
  } else if (whenType === 'custom' && customDate) {
    const [y, m, d] = customDate.split('-').map(Number);
    date.setFullYear(y, m - 1, d);
  }

  const [hours, mins] = timeStr.split(':').map(Number);
  date.setHours(hours || 0, mins || 0, 0, 0);
  return date.toISOString();
}

// Days of week for custom repeat
const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Zod Schema
const offerFormSchema = z.object({
  fromName: z.string().min(1, 'Pickup location is required'),
  toName: z.string().min(1, 'Destination is required'),
  whenType: z.enum(['today', 'tomorrow', 'custom']),
  customDate: z.string().optional(),
  departureTime: z.string().min(1, 'Departure time is required'),
  repeat: z.enum(['once', 'mon-fri', 'custom']),
  customDays: z.array(z.string()).optional(),
  vehicleType: z.enum(['car', 'bike']),
  vehicleModel: z.string().optional(),
  seats: z.number().min(1, 'At least 1 seat is required').max(6, 'Maximum 6 seats allowed'),
  price: z.number().min(0, 'Price cannot be negative'),
  sameUniversityOnly: z.boolean(),
  notes: z.string().max(140, 'Notes cannot exceed 140 characters').optional(),
});

type OfferFormData = z.infer<typeof offerFormSchema>;

export const Offer: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const currentUserId = user?.id || 'usr1';

  // Points State
  const [pickupPoint, setPickupPoint] = useState<RoutePoint>({
    name: 'Current location',
    lat: 31.4815,
    lng: 74.303,
  });
  const [destinationPoint, setDestinationPoint] = useState<RoutePoint | null>(null);
  const [stops, setStops] = useState<RoutePoint[]>([]);

  // Route & Distance State
  const [routePolyline, setRoutePolyline] = useState<[number, number][]>([]);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [durationMins, setDurationMins] = useState<number>(0);
  const [isLoadingRoute, setIsLoadingRoute] = useState<boolean>(false);
  const [isFallbackRoute, setIsFallbackRoute] = useState<boolean>(false);

  // Geolocation UI state
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [showLocationDialog, setShowLocationDialog] = useState<boolean>(false);

  // Success State
  const [createdRide, setCreatedRide] = useState<Ride | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Read saved draft or fallback defaults
  const getInitialValues = (): OfferFormData => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          fromName: parsed.fromName || 'Current location',
          toName: parsed.toName || '',
          whenType: parsed.whenType || 'today',
          customDate: parsed.customDate || '',
          departureTime: parsed.departureTime || getNextHalfHourString(),
          repeat: parsed.repeat || 'once',
          customDays: parsed.customDays || ['Mon', 'Wed', 'Fri'],
          vehicleType: parsed.vehicleType || 'car',
          vehicleModel: parsed.vehicleModel || '',
          seats: parsed.seats || 3,
          price: parsed.price ?? 120,
          sameUniversityOnly: parsed.sameUniversityOnly ?? true,
          notes: parsed.notes || '',
        };
      }
    } catch {}

    return {
      fromName: 'Current location',
      toName: '',
      whenType: 'today',
      customDate: '',
      departureTime: getNextHalfHourString(),
      repeat: 'once',
      customDays: ['Mon', 'Wed', 'Fri'],
      vehicleType: 'car',
      vehicleModel: '',
      seats: 3,
      price: 120,
      sameUniversityOnly: true,
      notes: '',
    };
  };

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<OfferFormData>({
    resolver: zodResolver(offerFormSchema),
    defaultValues: getInitialValues(),
  });

  const formValues = watch();
  const watchedSeats = watch('seats');
  const watchedVehicle = watch('vehicleType');
  const watchedWhenType = watch('whenType');
  const watchedRepeat = watch('repeat');
  const watchedPrice = watch('price');
  const watchedToName = watch('toName');
  const watchedFromName = watch('fromName');
  const watchedNotes = watch('notes');

  // Load draft coordinates if present
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.pickupPoint) setPickupPoint(parsed.pickupPoint);
        if (parsed.destinationPoint) setDestinationPoint(parsed.destinationPoint);
        if (parsed.stops) setStops(parsed.stops);
      }
    } catch {}
  }, []);

  // Save form draft into sessionStorage
  useEffect(() => {
    try {
      const draftPayload = {
        ...formValues,
        pickupPoint,
        destinationPoint,
        stops,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftPayload));
    } catch {}
  }, [formValues, pickupPoint, destinationPoint, stops]);

  // Initial Location & Permission Check
  const requestCurrentLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setIsLocating(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const readableName = await reverseGeocode(lat, lng);
        const fullName =
          readableName && readableName !== 'Current location'
            ? `Current location (${readableName})`
            : 'Current location';

        setPickupPoint({
          name: fullName,
          lat,
          lng,
        });
        setValue('fromName', fullName, { shouldValidate: true });
        setShowLocationDialog(false);
      },
      () => {
        setIsLocating(false);
        setShowLocationDialog(true);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [setValue]);

  // Run location on first mount if pickup is still generic
  useEffect(() => {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((permission) => {
          if (permission.state === 'granted') {
            requestCurrentLocation();
          } else if (permission.state === 'prompt') {
            setShowLocationDialog(true);
          }
        })
        .catch(() => {});
    }
  }, [requestCurrentLocation]);

  // Force seats = 1 if bike
  useEffect(() => {
    if (watchedVehicle === 'bike' && watchedSeats !== 1) {
      setValue('seats', 1, { shouldValidate: true });
    }
  }, [watchedVehicle, watchedSeats, setValue]);

  // Recalculate route whenever pickup, destination or stops change
  useEffect(() => {
    if (!pickupPoint || !destinationPoint) {
      setRoutePolyline([]);
      setDistanceKm(0);
      setDurationMins(0);
      setIsLoadingRoute(false);
      return;
    }

    let isMounted = true;
    setIsLoadingRoute(true);

    const allWaypoints: { lat: number; lng: number }[] = [
      { lat: pickupPoint.lat, lng: pickupPoint.lng },
      ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      { lat: destinationPoint.lat, lng: destinationPoint.lng },
    ];

    getMultiStopRoute(allWaypoints)
      .then((res) => {
        if (!isMounted) return;
        setRoutePolyline(res.coordinates);
        setDistanceKm(res.distanceKm);
        setDurationMins(res.durationMins);
        setIsFallbackRoute(Boolean(res.isFallback));
        setIsLoadingRoute(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setIsLoadingRoute(false);
      });

    return () => {
      isMounted = false;
    };
  }, [pickupPoint, destinationPoint, stops]);

  // Suggested Price Calculation: round_to_10((distanceKm * COST_PER_KM) / (seats + 1))
  const suggestedPrice = useMemo(() => {
    const dist = distanceKm > 0 ? distanceKm : 5; // default 5km before destination selected
    const raw = (dist * COST_PER_KM) / (watchedSeats + 1);
    return Math.max(10, Math.round(raw / 10) * 10);
  }, [distanceKm, watchedSeats]);

  // Update default price when suggested price changes (if price was untouched or user wants)
  const prevSuggestedRef = useRef<number>(suggestedPrice);
  useEffect(() => {
    if (prevSuggestedRef.current !== suggestedPrice) {
      prevSuggestedRef.current = suggestedPrice;
      // Auto-update price to suggested if it was at previous suggested
      setValue('price', suggestedPrice, { shouldValidate: true });
    }
  }, [suggestedPrice, setValue]);

  // Handlers for stops (Max 3)
  const handleAddStop = () => {
    if (stops.length >= 3) return;
    const newStop: RoutePoint = {
      name: `Stop ${stops.length + 1}`,
      lat: pickupPoint.lat + 0.01 * (stops.length + 1),
      lng: pickupPoint.lng + 0.01 * (stops.length + 1),
    };
    setStops([...stops, newStop]);
  };

  const handleRemoveStop = (index: number) => {
    setStops(stops.filter((_, idx) => idx !== index));
  };

  const handleUpdateStopPlace = (index: number, place: Place) => {
    const updated = [...stops];
    updated[index] = {
      name: place.name,
      lat: place.lat,
      lng: place.lng,
    };
    setStops(updated);
  };

  // Form Submission
  const onSubmit = async (data: OfferFormData) => {
    setValidationError(null);

    // 1. Destination required
    if (!destinationPoint || !data.toName.trim()) {
      setValidationError('Destination is required. Please choose a place on the map.');
      return;
    }

    // 2. Must be at least 300m away from pickup
    const distMeters = getHaversineDistanceMeters(
      pickupPoint.lat,
      pickupPoint.lng,
      destinationPoint.lat,
      destinationPoint.lng
    );

    if (distMeters < 300) {
      setValidationError(
        'Destination must be at least 300 meters away from your pickup location.'
      );
      return;
    }

    // 3. Departure at least 5 minutes in the future
    if (data.whenType === 'today') {
      const [h, m] = data.departureTime.split(':').map(Number);
      const departureDate = new Date();
      departureDate.setHours(h, m, 0, 0);

      const minFutureTime = Date.now() + 5 * 60 * 1000;
      if (departureDate.getTime() < minFutureTime) {
        setValidationError(
          'Departure time must be at least 5 minutes in the future.'
        );
        return;
      }
    }

    // 4. Seats validation
    if (data.vehicleType === 'bike' && data.seats !== 1) {
      setValidationError('Bikes can only accommodate 1 passenger seat.');
      return;
    }

    // 5. Price validation
    if (data.price < 0) {
      setValidationError('Price cannot be negative.');
      return;
    }

    setIsSubmitting(true);
    try {
      const departureISO = formatDepartureISO(
        data.whenType,
        data.customDate || '',
        data.departureTime
      );

      const repeatValue =
        data.repeat === 'custom'
          ? (data.customDays && data.customDays.length > 0
              ? data.customDays.join(', ')
              : 'custom')
          : data.repeat;

      const ridePayload = {
        from: {
          name: pickupPoint.name,
          lat: pickupPoint.lat,
          lng: pickupPoint.lng,
        },
        to: {
          name: destinationPoint.name,
          lat: destinationPoint.lat,
          lng: destinationPoint.lng,
        },
        origin: pickupPoint.name,
        destination: destinationPoint.name,
        stops: [
          {
            placeId: 'origin',
            name: pickupPoint.name,
            area: 'Pickup',
            lat: pickupPoint.lat,
            lng: pickupPoint.lng,
          },
          ...stops.map((s, idx) => ({
            placeId: `stop-${idx}`,
            name: s.name,
            area: 'Waypoint',
            lat: s.lat,
            lng: s.lng,
          })),
          {
            placeId: 'destination',
            name: destinationPoint.name,
            area: 'Destination',
            lat: destinationPoint.lat,
            lng: destinationPoint.lng,
          },
        ],
        routePolyline,
        distance: distanceKm,
        duration: durationMins,
        distanceKm,
        durationMins,
        departAt: departureISO,
        departureTime: departureISO,
        repeat: repeatValue,
        vehicle: {
          type: data.vehicleType,
          modelAndColor: data.vehicleModel?.trim() || undefined,
        },
        seats: data.seats,
        seatsTotal: data.seats,
        seatsAvailable: data.seats,
        price: data.price,
        preferences: {
          sameUniversityOnly: data.sameUniversityOnly,
          notes: data.notes?.trim() || undefined,
        },
        ownerId: currentUserId,
        driverId: currentUserId,
        status: 'scheduled' as const,
      };

      const newRide = await api.createRide(ridePayload);

      // Clear draft on successful submission
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      setCreatedRide(newRide);
    } catch (err) {
      console.error('Failed to create ride', err);
      setValidationError('Failed to publish ride. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // SUCCESS SCREEN
  if (createdRide) {
    return (
      <div className="flex flex-col min-h-screen bg-bg text-text px-4 py-8">
        <div className="max-w-md mx-auto w-full flex-1 flex flex-col justify-center items-center text-center">
          {/* Animated Green Check */}
          <div className="relative mb-6">
            <div className="w-20 h-20 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center animate-ping absolute inset-0" />
            <div className="w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 relative">
              <CheckCircle2 className="w-10 h-10" />
            </div>
          </div>

          <h1 className="text-2xl font-extrabold text-text mb-1">
            Ride Offered Successfully!
          </h1>
          <p className="text-sm text-text-muted mb-6">
            Your ride is scheduled and ready for campus riders to join.
          </p>

          {/* Ride Summary Card */}
          <div className="w-full bg-surface border border-border rounded-2xl p-5 shadow-sm text-left mb-6 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <span className="text-xs font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400">
                {new Date(createdRide.departureTime).toLocaleDateString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                •{' '}
                {new Date(createdRide.departureTime).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                Scheduled
              </span>
            </div>

            {/* Route */}
            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-2.5">
                <div className="w-3.5 h-3.5 rounded-full border-2 border-primary-500 bg-white mt-1 shrink-0" />
                <div>
                  <p className="text-xs text-text-muted">From</p>
                  <p className="text-sm font-semibold text-text">{createdRide.origin}</p>
                </div>
              </div>

              {createdRide.stops && createdRide.stops.length > 0 && (
                <div className="ml-1.5 pl-4 border-l border-dashed border-border py-1 flex flex-col gap-1.5">
                  {createdRide.stops.map((stop, sIdx) => (
                    <div key={stop.placeId} className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full bg-purple-500/10 text-purple-600 text-[10px] font-bold flex items-center justify-center">
                        {sIdx + 1}
                      </span>
                      <p className="text-xs text-text truncate">{stop.name}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-start gap-2.5">
                <div className="w-3.5 h-3.5 rounded-full bg-red-500 mt-1 shrink-0" />
                <div>
                  <p className="text-xs text-text-muted">To</p>
                  <p className="text-sm font-semibold text-text">{createdRide.destination}</p>
                </div>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border text-center">
              <div className="bg-surface-2 p-2.5 rounded-xl">
                <p className="text-[10px] uppercase font-bold text-text-muted">Price</p>
                <p className="text-sm font-bold text-text">{formatPrice(createdRide.price)}</p>
                <p className="text-[9px] text-text-muted">per seat</p>
              </div>
              <div className="bg-surface-2 p-2.5 rounded-xl">
                <p className="text-[10px] uppercase font-bold text-text-muted">Seats</p>
                <p className="text-sm font-bold text-text">{createdRide.seatsTotal}</p>
                <p className="text-[9px] text-text-muted">available</p>
              </div>
              <div className="bg-surface-2 p-2.5 rounded-xl">
                <p className="text-[10px] uppercase font-bold text-text-muted">Vehicle</p>
                <p className="text-sm font-bold text-text capitalize">
                  {createdRide.vehicle?.type || 'Car'}
                </p>
                <p className="text-[9px] text-text-muted truncate">
                  {createdRide.vehicle?.modelAndColor || 'Standard'}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="w-full flex flex-col gap-3">
            <button
              type="button"
              onClick={() => navigate('/rides')}
              className="w-full h-12 rounded-xl bg-primary-500 text-white font-bold text-sm hover:bg-primary-600 active:scale-98 transition-all shadow-md shadow-primary-500/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>View in My rides</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCreatedRide(null);
                setDestinationPoint(null);
                setStops([]);
                setValue('toName', '');
              }}
              className="w-full h-12 rounded-xl bg-surface-2 hover:bg-border text-text font-bold text-sm active:scale-98 transition-all border border-border flex items-center justify-center cursor-pointer"
            >
              Offer another ride
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-bg text-text pb-28">
      {/* 1. Header with back arrow */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-10 h-10 rounded-xl bg-surface-2 hover:bg-border text-text flex items-center justify-center transition-colors border border-border cursor-pointer shrink-0"
          title="Go back"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-lg font-bold text-text">Offer a ride</h1>
          <p className="text-xs text-text-muted">Share your route & split fuel costs</p>
        </div>
      </header>

      {/* 1. Map preview (about 35% of the screen height) */}
      <div className="px-4 pt-3 pb-2">
        <OfferMapPreview
          pickup={pickupPoint}
          destination={destinationPoint}
          stops={stops}
          routeCoordinates={routePolyline}
          distanceKm={distanceKm}
          durationMins={durationMins}
          isLoadingRoute={isLoadingRoute}
          isFallbackRoute={isFallbackRoute}
        />
      </div>

      {/* Scrolling Form */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="px-4 py-2 flex flex-col gap-6 max-w-lg mx-auto w-full"
      >
        {validationError && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* 2. From Field */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Pickup Point
            </span>
            <button
              type="button"
              onClick={requestCurrentLocation}
              disabled={isLocating}
              className="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Locate className={clsx('w-3.5 h-3.5', isLocating && 'animate-spin')} />
              <span>{isLocating ? 'Locating...' : 'Use current location'}</span>
            </button>
          </div>

          <Controller
            name="fromName"
            control={control}
            render={({ field }) => (
              <PlaceAutocomplete
                id="offer-from-input"
                value={field.value}
                placeholder="Search pickup address or gate..."
                error={errors.fromName?.message}
                icon={<div className="w-3 h-3 rounded-full border-2 border-primary-500 bg-white" />}
                onChangeText={(text) => {
                  field.onChange(text);
                  setPickupPoint((prev) => ({ ...prev, name: text }));
                }}
                onSelectPlace={(place) => {
                  field.onChange(place.name);
                  setPickupPoint({
                    name: place.name,
                    lat: place.lat,
                    lng: place.lng,
                  });
                }}
              />
            )}
          />
        </div>

        {/* 3. To Field & 4. Stops */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Destination & Stops
          </span>

          {/* Stops List (Item 4: Max 3, each removable) */}
          {stops.map((stop, sIdx) => (
            <div key={`stop-row-${sIdx}`} className="flex items-center gap-2">
              <div className="flex-1">
                <PlaceAutocomplete
                  id={`stop-input-${sIdx}`}
                  value={stop.name}
                  placeholder={`Stop ${sIdx + 1} address...`}
                  icon={
                    <span className="w-4 h-4 rounded-full bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[10px] font-bold flex items-center justify-center">
                      {sIdx + 1}
                    </span>
                  }
                  onChangeText={(text) => {
                    const nextStops = [...stops];
                    nextStops[sIdx] = { ...nextStops[sIdx], name: text };
                    setStops(nextStops);
                  }}
                  onSelectPlace={(place) => handleUpdateStopPlace(sIdx, place)}
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemoveStop(sIdx)}
                className="w-10 h-10 rounded-xl bg-surface-2 hover:bg-red-500/10 text-text-muted hover:text-red-500 flex items-center justify-center border border-border transition-colors cursor-pointer shrink-0"
                title="Remove stop"
                aria-label={`Remove stop ${sIdx + 1}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}

          {/* Destination Field (Item 3: Required, > 300m) */}
          <Controller
            name="toName"
            control={control}
            render={({ field }) => (
              <PlaceAutocomplete
                id="offer-to-input"
                value={field.value}
                placeholder="Where are you heading? (e.g. Liberty Market)"
                error={errors.toName?.message}
                icon={<div className="w-3 h-3 rounded-full bg-red-500" />}
                onChangeText={(text) => {
                  field.onChange(text);
                  if (!text) setDestinationPoint(null);
                }}
                onSelectPlace={(place) => {
                  field.onChange(place.name);
                  setDestinationPoint({
                    name: place.name,
                    lat: place.lat,
                    lng: place.lng,
                  });
                }}
              />
            )}
          />

          {/* Add Stop Button (max 3) */}
          {stops.length < 3 && (
            <button
              type="button"
              onClick={handleAddStop}
              className="mt-1 py-2 px-3 rounded-xl border border-dashed border-border hover:border-primary-500 text-xs font-semibold text-text-muted hover:text-primary-500 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add a stop on the way ({stops.length}/3)</span>
            </button>
          )}
        </div>

        {/* 5. When: Date chips, time picker & repeat options */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-4">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-primary-500" />
            When are you leaving?
          </span>

          {/* Chips: Today / Tomorrow / Pick a date */}
          <div className="flex items-center gap-2">
            {(['today', 'tomorrow', 'custom'] as const).map((chip) => {
              const label =
                chip === 'today'
                  ? 'Today'
                  : chip === 'tomorrow'
                  ? 'Tomorrow'
                  : 'Pick a date';
              const isSelected = watchedWhenType === chip;

              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setValue('whenType', chip, { shouldValidate: true })}
                  className={clsx(
                    'flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all border cursor-pointer text-center',
                    isSelected
                      ? 'bg-primary-500 text-white border-primary-500 shadow-sm'
                      : 'bg-surface-2 text-text border-border hover:border-text-muted/40'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Custom Date Picker input if "Pick a date" is active */}
          {watchedWhenType === 'custom' && (
            <Controller
              name="customDate"
              control={control}
              render={({ field }) => (
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={field.value || ''}
                  onChange={field.onChange}
                  className="w-full h-11 px-3 rounded-xl bg-surface-2 border border-border text-text text-sm focus:outline-none focus:border-primary-500"
                />
              )}
            />
          )}

          {/* Time Picker (default: next half hour) */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-text-muted flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              Departure time
            </span>
            <Controller
              name="departureTime"
              control={control}
              render={({ field }) => (
                <input
                  type="time"
                  value={field.value}
                  onChange={field.onChange}
                  className="h-10 px-3 rounded-xl bg-surface-2 border border-border text-text text-sm font-semibold focus:outline-none focus:border-primary-500"
                />
              )}
            />
          </div>

          {/* Repeat options: Just once / Mon-Fri / Custom days */}
          <div className="pt-3 border-t border-border flex flex-col gap-2">
            <span className="text-xs font-semibold text-text-muted">Repeat schedule</span>
            <div className="flex items-center gap-2">
              {[
                { id: 'once', label: 'Just once' },
                { id: 'mon-fri', label: 'Mon-Fri' },
                { id: 'custom', label: 'Custom' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setValue('repeat', opt.id as any, { shouldValidate: true })}
                  className={clsx(
                    'flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer text-center',
                    watchedRepeat === opt.id
                      ? 'bg-primary-500/10 text-primary-600 dark:text-primary-400 border-primary-500 font-bold'
                      : 'bg-surface-2 text-text-muted border-border hover:text-text'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Custom Day Chips */}
            {watchedRepeat === 'custom' && (
              <div className="flex items-center justify-between gap-1 pt-1">
                {DAYS_OF_WEEK.map((day) => {
                  const currentDays = formValues.customDays || [];
                  const isDaySelected = currentDays.includes(day);

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        const nextDays = isDaySelected
                          ? currentDays.filter((d) => d !== day)
                          : [...currentDays, day];
                        setValue('customDays', nextDays);
                      }}
                      className={clsx(
                        'w-9 h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center',
                        isDaySelected
                          ? 'bg-primary-500 text-white'
                          : 'bg-surface-2 text-text-muted border border-border hover:text-text'
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 6. Vehicle: Car or Bike + 7. Seats available */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-4">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Vehicle & Capacity
          </span>

          {/* Vehicle selector: Car vs Bike */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setValue('vehicleType', 'car', { shouldValidate: true })}
              className={clsx(
                'p-3.5 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer',
                watchedVehicle === 'car'
                  ? 'bg-primary-500/10 border-primary-500 text-primary-600 dark:text-primary-400 shadow-xs'
                  : 'bg-surface-2 border-border text-text-muted hover:text-text'
              )}
            >
              <Car className="w-6 h-6" />
              <span className="text-xs font-bold">Car</span>
            </button>

            <button
              type="button"
              onClick={() => setValue('vehicleType', 'bike', { shouldValidate: true })}
              className={clsx(
                'p-3.5 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer',
                watchedVehicle === 'bike'
                  ? 'bg-primary-500/10 border-primary-500 text-primary-600 dark:text-primary-400 shadow-xs'
                  : 'bg-surface-2 border-border text-text-muted hover:text-text'
              )}
            >
              <Bike className="w-6 h-6" />
              <span className="text-xs font-bold">Bike</span>
            </button>
          </div>

          {/* Optional Vehicle Model & Color */}
          <Controller
            name="vehicleModel"
            control={control}
            render={({ field }) => (
              <input
                type="text"
                placeholder="Model and color (e.g. White Honda Civic, Black CD70)"
                value={field.value || ''}
                onChange={field.onChange}
                className="w-full h-11 px-3 rounded-xl bg-surface-2 border border-border text-text text-sm placeholder:text-text-muted/60 focus:outline-none focus:border-primary-500"
              />
            )}
          />

          {/* 7. Seats available: Stepper 1 to 6 */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div>
              <p className="text-xs font-bold text-text">Seats available</p>
              <p className="text-[11px] text-text-muted">
                {watchedVehicle === 'bike'
                  ? 'Bikes accommodate 1 passenger'
                  : 'Offer up to 6 seats'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={watchedVehicle === 'bike' || watchedSeats <= 1}
                onClick={() =>
                  setValue('seats', Math.max(1, watchedSeats - 1), {
                    shouldValidate: true,
                  })
                }
                className="w-9 h-9 rounded-xl bg-surface-2 hover:bg-border text-text font-bold text-base flex items-center justify-center border border-border disabled:opacity-40 transition-colors cursor-pointer"
              >
                -
              </button>
              <span className="text-base font-extrabold text-text w-5 text-center">
                {watchedSeats}
              </span>
              <button
                type="button"
                disabled={watchedVehicle === 'bike' || watchedSeats >= 6}
                onClick={() =>
                  setValue('seats', Math.min(6, watchedSeats + 1), {
                    shouldValidate: true,
                  })
                }
                className="w-9 h-9 rounded-xl bg-surface-2 hover:bg-border text-text font-bold text-base flex items-center justify-center border border-border disabled:opacity-40 transition-colors cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* 8. Price per seat */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Price per seat
              </span>
              <p className="text-[11px] text-text-muted">Fair fuel-share contribution</p>
            </div>

            {/* Chip: Use suggested: Rs. X */}
            <button
              type="button"
              onClick={() => setValue('price', suggestedPrice, { shouldValidate: true })}
              className="px-2.5 py-1 rounded-lg bg-primary-50 dark:bg-primary-950/50 border border-primary-200 dark:border-primary-800 text-[11px] font-bold text-primary-600 dark:text-primary-400 hover:bg-primary-100 transition-colors cursor-pointer"
            >
              Use suggested: {formatPrice(suggestedPrice)}
            </button>
          </div>

          {/* Stepper in steps of Rs. 10 */}
          <div className="flex items-center justify-between bg-surface-2 p-3 rounded-xl border border-border">
            <button
              type="button"
              disabled={watchedPrice <= 0}
              onClick={() =>
                setValue('price', Math.max(0, watchedPrice - 10), {
                  shouldValidate: true,
                })
              }
              className="w-10 h-10 rounded-xl bg-surface hover:bg-border text-text font-bold text-lg flex items-center justify-center border border-border disabled:opacity-40 transition-colors cursor-pointer"
            >
              -
            </button>

            <div className="text-center">
              <span className="text-xl font-black text-text">
                {formatPrice(watchedPrice)}
              </span>
              <span className="text-xs text-text-muted block">per passenger</span>
            </div>

            <button
              type="button"
              disabled={watchedPrice >= suggestedPrice * 2}
              onClick={() =>
                setValue('price', watchedPrice + 10, {
                  shouldValidate: true,
                })
              }
              className="w-10 h-10 rounded-xl bg-surface hover:bg-border text-text font-bold text-lg flex items-center justify-center border border-border disabled:opacity-40 transition-colors cursor-pointer"
            >
              +
            </button>
          </div>

          {/* Gentle warning if price > 1.5x suggested */}
          {watchedPrice > suggestedPrice * 1.5 && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Higher than a fair fuel share</span>
            </div>
          )}
        </div>

        {/* 9. Preferences: Same university toggle + Notes */}
        <div className="bg-surface border border-border rounded-2xl p-4 shadow-sm flex flex-col gap-4">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Preferences & Notes
          </span>

          {/* Toggle: Same university only (default on) */}
          <div className="flex items-center justify-between">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-primary-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-bold text-text">Same university only</p>
                <p className="text-[11px] text-text-muted">
                  Only verified students from your campus can view & request
                </p>
              </div>
            </div>

            <Controller
              name="sameUniversityOnly"
              control={control}
              render={({ field }) => (
                <button
                  type="button"
                  role="switch"
                  aria-checked={field.value}
                  onClick={() => field.onChange(!field.value)}
                  className={clsx(
                    'w-12 h-6 rounded-full transition-colors relative cursor-pointer',
                    field.value ? 'bg-primary-500' : 'bg-surface-2 border border-border'
                  )}
                >
                  <span
                    className={clsx(
                      'w-5 h-5 rounded-full bg-white shadow-xs absolute top-0.5 transition-transform',
                      field.value ? 'left-6.5' : 'left-0.5'
                    )}
                  />
                </button>
              )}
            />
          </div>

          {/* Optional note (max 140 chars) */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
            <div className="flex justify-between items-center text-xs text-text-muted">
              <label htmlFor="offer-notes-input" className="font-semibold">
                Note for riders (optional)
              </label>
              <span>{(watchedNotes || '').length}/140</span>
            </div>
            <Controller
              name="notes"
              control={control}
              render={({ field }) => (
                <textarea
                  id="offer-notes-input"
                  maxLength={140}
                  rows={2}
                  placeholder="e.g. Leaving on time. AC on, quiet music."
                  value={field.value || ''}
                  onChange={field.onChange}
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-border text-text text-xs focus:outline-none focus:border-primary-500 resize-none"
                />
              )}
            />
          </div>
        </div>

        {/* 11. Location Permission Modal/Dialog */}
        {showLocationDialog && (
          <div className="p-4 rounded-2xl bg-surface border border-border shadow-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Locate className="w-5 h-5 text-primary-500 shrink-0" />
              <div>
                <p className="text-xs font-bold text-text">Enable GPS Location</p>
                <p className="text-[11px] text-text-muted">
                  Auto-detect pickup or type address manually above.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={requestCurrentLocation}
              className="px-3 py-1.5 rounded-xl bg-primary-500 text-white font-bold text-xs hover:bg-primary-600 transition-colors shrink-0 cursor-pointer"
            >
              Allow GPS
            </button>
          </div>
        )}
      </form>

      {/* 1. Sticky Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border px-4 py-3 shadow-lg">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-text-muted font-medium">Estimated earning</p>
            <p className="text-base font-extrabold text-text">
              {formatPrice(watchedPrice)} x {watchedSeats} seat{watchedSeats === 1 ? '' : 's'}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={isSubmitting}
            isLoading={isSubmitting}
            onClick={handleSubmit(onSubmit)}
            icon={<ChevronRight className="w-4 h-4" />}
            iconPosition="right"
            className="flex-1 max-w-[200px]"
          >
            Offer ride
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Offer;
