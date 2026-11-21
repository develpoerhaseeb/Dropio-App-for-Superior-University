import { matchRide, haversineDistanceKm, getRideRoutePoints } from '../services/matching';
import { samplePolyline } from '../services/route';
import { MATCH_RADIUS_KM } from '../config/app';
import { notify } from '../services/notifications';
import { getStoredAccounts } from './store';
import type { ApiClient } from './client';
import type {
  User,
  Place,
  Ride,
  MatchedRide,
  RideRequest,
  Review,
  RideAlert,
  RideStatus,
  SearchRidesParams,
  CheckAvailabilityParams,
  RequestRideOptions,
  JoinedRide,
  IncomingRequest,
  MyRequest,
} from './types';

// Simulate realistic network delay
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const RIDES_STORAGE_KEY = 'campus-rides-stored-rides';
const REQUESTS_STORAGE_KEY = 'campus-rides-stored-requests';
const ALERTS_STORAGE_KEY = 'campus-rides-stored-alerts';
const RECENT_PLACES_KEY = 'campus-rides-recent-places';

export function getStoredAlerts(): RideAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    if (raw) {
      const parsed: RideAlert[] = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredAlerts(alertsList: RideAlert[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alertsList));
  } catch {}
}

export function getStoredRides(): Ride[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RIDES_STORAGE_KEY);
    if (raw) {
      const parsed: Ride[] = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredRides(ridesList: Ride[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RIDES_STORAGE_KEY, JSON.stringify(ridesList));
  } catch {}
}

export function getStoredRequests(): RideRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(REQUESTS_STORAGE_KEY);
    if (raw) {
      const parsed: RideRequest[] = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredRequests(reqsList: RideRequest[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(reqsList));
    window.dispatchEvent(new CustomEvent('campus-rides-requests-changed'));
  } catch {}
}

export function attachSeatsToRide(ride: Ride, allRequests: RideRequest[]): Ride {
  const total = ride.seatsTotal ?? ride.seats ?? (ride.vehicle?.type === 'bike' ? 1 : 3);
  const acceptedForRide = allRequests.filter(
    (req) => req.rideId === ride.id && req.status === 'accepted'
  );
  const booked = acceptedForRide.reduce((sum, req) => sum + (req.seats || 1), 0);
  const available = Math.max(0, total - booked);
  return {
    ...ride,
    seatsTotal: total,
    seats: total,
    seatsBooked: booked,
    seatsAvailable: available,
  };
}

export function getCurrentAuthUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('campus_ride_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) return parsed;
    }
  } catch {}
  return null;
}

export function getAllRidesWithSeats(): Ride[] {
  const ridesList = getStoredRides();
  const reqs = getStoredRequests();
  return ridesList.map((r) => attachSeatsToRide(r, reqs));
}

export function getRecentPlaces(): Place[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_PLACES_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveRecentPlace(place: Place): void {
  if (typeof window === 'undefined') return;
  try {
    const recents = getRecentPlaces();
    const filtered = recents.filter((p) => p.id !== place.id && p.name !== place.name);
    const updated = [place, ...filtered].slice(0, 5);
    localStorage.setItem(RECENT_PLACES_KEY, JSON.stringify(updated));
  } catch {}
}

export const mockApi: ApiClient = {
  // Users (Real auth backed by localStorage)
  getCurrentUser: async (): Promise<User | null> => {
    await delay(50);
    return getCurrentAuthUser();
  },

  getUserById: async (id: string): Promise<User | undefined> => {
    await delay(50);
    const accounts = getStoredAccounts();
    return accounts.find((u) => u.id === id);
  },

  // Places & Autocomplete (Photon exclusively)
  searchPlaces: async (query: string): Promise<Place[]> => {
    const q = query.trim();
    if (!q) return [];
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return [];
    }

    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      if (!data.features || !Array.isArray(data.features)) return [];
      return data.features.map((f: any, idx: number) => {
        const props = f.properties || {};
        const coords = f.geometry?.coordinates || [0, 0];
        const name = props.name || props.street || q;
        const area = [props.city || props.town || props.district, props.country]
          .filter(Boolean)
          .join(', ');
        return {
          id: `photon-${props.osm_id || idx}-${Date.now()}`,
          name,
          area: area || '',
          lat: coords[1],
          lng: coords[0],
        };
      });
    } catch {
      return [];
    }
  },

  getPlaceById: async (id: string): Promise<Place | undefined> => {
    await delay(50);
    const recents = getRecentPlaces();
    return recents.find((p) => p.id === id);
  },

  getRecentPlaces: async (): Promise<Place[]> => {
    await delay(50);
    return getRecentPlaces();
  },

  saveRecentPlace: async (place: Place): Promise<void> => {
    saveRecentPlace(place);
  },

  clearRecentPlaces: async (): Promise<void> => {
    try {
      localStorage.removeItem(RECENT_PLACES_KEY);
    } catch {}
  },

  // Rides
  getRides: async (): Promise<Ride[]> => {
    await delay(150);
    return getAllRidesWithSeats().filter(
      (r) => r.status === 'active' || r.status === 'scheduled'
    );
  },

  getAvailableRides: async (): Promise<Ride[]> => {
    await delay(150);
    return getAllRidesWithSeats().filter(
      (r) => (r.status === 'active' || r.status === 'scheduled') && r.seatsAvailable > 0
    );
  },

  searchRides: async (params: SearchRidesParams): Promise<MatchedRide[]> => {
    await delay(200);

    let currentUserId = params.currentUserId;
    let currentUniDomain = params.currentUserUniversityDomain;
    if (typeof window !== 'undefined' && (!currentUserId || !currentUniDomain)) {
      try {
        const raw = localStorage.getItem('campus_ride_user');
        if (raw) {
          const u = JSON.parse(raw);
          if (!currentUserId) currentUserId = u.id;
          if (!currentUniDomain) currentUniDomain = u.universityDomain;
        }
      } catch {}
    }

    const accounts = getStoredAccounts();

    // Active & scheduled rides, excluding cancelled and full rides, and never user's own rides
    const active = getAllRidesWithSeats().filter((r) => {
      if (r.status === 'cancelled' || r.status === 'completed') return false;
      if (r.seatsAvailable <= 0) return false;
      if (currentUserId && (r.driverId === currentUserId || r.ownerId === currentUserId)) {
        return false;
      }
      // Respect "Same university only"
      if (r.preferences?.sameUniversityOnly) {
        const driver = accounts.find((u) => u.id === r.driverId || u.id === r.ownerId);
        const driverDomain = driver?.universityDomain;
        if (currentUniDomain && driverDomain && driverDomain !== currentUniDomain) {
          return false;
        }
      }
      return true;
    });

    const fromPlace = params.fromPlace;
    const toPlace = params.toPlace;

    let matchedList: MatchedRide[] = [];

    if (fromPlace && toPlace) {
      for (const ride of active) {
        const result = matchRide(ride, fromPlace, toPlace);
        if (result.matched) {
          const driver = accounts.find((u) => u.id === ride.driverId);
          matchedList.push({
            ...ride,
            driver,
            matchLabel: result.label,
            pickupDistanceKm: result.pickupDistanceKm,
            dropDistanceKm: result.dropDistanceKm,
          });
        }
      }
    } else if (toPlace) {
      for (const ride of active) {
        const points = getRideRoutePoints(ride);
        let hasNearDrop = false;
        for (const pt of points) {
          const d = haversineDistanceKm(toPlace.lat, toPlace.lng, pt.lat, pt.lng);
          if (d <= MATCH_RADIUS_KM) {
            hasNearDrop = true;
            break;
          }
        }
        if (hasNearDrop || ride.destination.toLowerCase().includes(toPlace.name.toLowerCase())) {
          const driver = accounts.find((u) => u.id === ride.driverId);
          matchedList.push({
            ...ride,
            driver,
            matchLabel: 'Drops near destination',
          });
        }
      }
    } else if (params.query) {
      const q = params.query.toLowerCase();
      matchedList = active
        .filter(
          (r) =>
            r.destination.toLowerCase().includes(q) || r.origin.toLowerCase().includes(q)
        )
        .map((r) => ({ ...r, driver: accounts.find((u) => u.id === r.driverId) }));
    } else {
      matchedList = active.map((r) => ({
        ...r,
        driver: accounts.find((u) => u.id === r.driverId),
      }));
    }

    // Filter by when (time)
    if (params.when && params.when !== 'all') {
      const now = new Date();
      matchedList = matchedList.filter((r) => {
        const rideDate = new Date(r.departureTime);
        if (params.when === 'today') {
          return rideDate.toDateString() === now.toDateString();
        }
        if (params.when === 'tomorrow') {
          const tom = new Date(now);
          tom.setDate(tom.getDate() + 1);
          return rideDate.toDateString() === tom.toDateString();
        }
        if (params.when === 'soon') {
          const diffHours = (rideDate.getTime() - now.getTime()) / (1000 * 60 * 60);
          return diffHours >= 0 && diffHours <= 6;
        }
        return true;
      });
    }

    // Sort control
    const sort = params.sort || 'best';
    if (sort === 'cheapest') {
      matchedList.sort((a, b) => a.price - b.price);
    } else if (sort === 'earliest') {
      matchedList.sort(
        (a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
      );
    } else if (sort === 'closest' && fromPlace) {
      matchedList.sort((a, b) => (a.pickupDistanceKm || 0) - (b.pickupDistanceKm || 0));
    }

    return matchedList;
  },

  getMyOfferedRides: async (userId: string): Promise<Ride[]> => {
    await delay(150);
    return getAllRidesWithSeats().filter(
      (r) => r.driverId === userId || r.ownerId === userId
    );
  },

  getMyJoinedRides: async (userId: string): Promise<JoinedRide[]> => {
    await delay(150);
    const ridesWithSeats = getAllRidesWithSeats();
    const allReqs = getStoredRequests();
    const userReqs = allReqs.filter(
      (r) => r.passengerId === userId && r.status !== 'cancelled'
    );
    const accounts = getStoredAccounts();

    return userReqs.map((req) => {
      const ride: Ride = ridesWithSeats.find((r) => r.id === req.rideId) || {
        id: req.rideId,
        origin: req.pickup?.name || 'Pickup',
        destination: 'Destination',
        departureTime: req.createdAt,
        departAt: req.createdAt,
        createdAt: req.createdAt,
        price: 0,
        driverId: 'driver',
        ownerId: 'driver',
        seatsTotal: 1,
        seatsAvailable: 0,
        status: 'scheduled' as RideStatus,
      };
      const driver = accounts.find((u) => u.id === ride.driverId || u.id === ride.ownerId);
      return {
        ...ride,
        requestStatus: req.status,
        driverName: driver?.name || 'Campus Driver',
        requestId: req.id,
        seatsRequested: req.seats,
      };
    });
  },

  getRideById: async (id: string): Promise<Ride | undefined> => {
    await delay(100);
    const ridesWithSeats = getAllRidesWithSeats();
    return ridesWithSeats.find((r) => r.id === id);
  },

  getRequestsForRide: async (rideId: string): Promise<RideRequest[]> => {
    await delay(100);
    const all = getStoredRequests();
    return all.filter((r) => r.rideId === rideId);
  },

  createRide: async (rideData: Partial<Ride>): Promise<Ride> => {
    await delay(250);
    const currentUser = getCurrentAuthUser();
    const ownerId = rideData.driverId || rideData.ownerId || currentUser?.id || 'owner';

    const originName = rideData.origin || rideData.from?.name || 'Origin';
    const destName = rideData.destination || rideData.to?.name || 'Destination';

    const samplePoints =
      rideData.routePolyline && rideData.routePolyline.length > 0
        ? samplePolyline(rideData.routePolyline, 100)
        : undefined;

    const newRide: Ride = {
      id: `ride-${Date.now()}`,
      driverId: ownerId,
      ownerId,
      origin: originName,
      destination: destName,
      departureTime: rideData.departureTime || rideData.departAt || new Date().toISOString(),
      departAt: rideData.departureTime || rideData.departAt || new Date().toISOString(),
      seatsTotal:
        rideData.seatsTotal ?? rideData.seats ?? (rideData.vehicle?.type === 'bike' ? 1 : 3),
      seatsAvailable:
        rideData.seatsTotal ?? rideData.seats ?? (rideData.vehicle?.type === 'bike' ? 1 : 3),
      seats:
        rideData.seatsTotal ?? rideData.seats ?? (rideData.vehicle?.type === 'bike' ? 1 : 3),
      seatsBooked: 0,
      price: rideData.price || 0,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
      from: rideData.from,
      to: rideData.to,
      routePolyline: rideData.routePolyline,
      samplePoints,
      distance: rideData.distance,
      duration: rideData.duration,
      distanceKm: rideData.distanceKm ?? rideData.distance,
      durationMins: rideData.durationMins ?? rideData.duration,
      repeat: rideData.repeat || 'once',
      vehicle: rideData.vehicle || { type: 'car' },
      preferences: rideData.preferences || { sameUniversityOnly: true },
    };

    const stored = getStoredRides();
    saveStoredRides([newRide, ...stored.filter((r) => r.id !== newRide.id)]);

    // Notify owner
    notify(ownerId, {
      type: 'ride_posted',
      title: 'Ride posted',
      body: `Your ride to ${destName} is live`,
      rideId: newRide.id,
    }).catch(() => {});

    // Check saved alerts
    try {
      const allAlerts = getStoredAlerts();
      let alertsChanged = false;
      for (const alert of allAlerts) {
        if (alert.status !== 'active') continue;
        if (alert.userId === ownerId) continue;

        const aDest = alert.destination.trim().toLowerCase();
        const rDest = destName.trim().toLowerCase();
        let isMatch = false;

        if (alert.from && alert.to) {
          const originPl: Place = {
            id: 'alt-orig',
            name: alert.origin,
            area: '',
            lat: alert.from.lat,
            lng: alert.from.lng,
          };
          const destPl: Place = {
            id: 'alt-dest',
            name: alert.destination,
            area: '',
            lat: alert.to.lat,
            lng: alert.to.lng,
          };
          const m = matchRide(newRide, originPl, destPl);
          if (m.matched) isMatch = true;
        }

        if (!isMatch && aDest && (rDest.includes(aDest) || aDest.includes(rDest))) {
          isMatch = true;
        }

        if (isMatch) {
          alert.status = 'fulfilled';
          alertsChanged = true;
          notify(alert.userId, {
            type: 'ride_available',
            title: 'Ride available',
            body: `A ride to ${destName} is now available`,
            rideId: newRide.id,
          }).catch(() => {});
        }
      }
      if (alertsChanged) {
        saveStoredAlerts(allAlerts);
      }
    } catch (e) {
      console.warn('Alert matching failed', e);
    }

    return attachSeatsToRide(newRide, getStoredRequests());
  },

  cancelRide: async (rideId: string): Promise<boolean> => {
    await delay(150);
    const stored = getStoredRides();
    const ride = stored.find((r) => r.id === rideId);
    if (!ride) return false;
    ride.status = 'cancelled';
    saveStoredRides(stored);

    // Notify passengers
    try {
      const allReqs = getStoredRequests();
      const affected = allReqs.filter(
        (r) => r.rideId === rideId && (r.status === 'pending' || r.status === 'accepted')
      );
      for (const req of affected) {
        notify(req.passengerId, {
          type: 'ride_cancelled',
          title: 'Ride cancelled',
          body: `The ride to ${ride.destination} was cancelled by the driver`,
          rideId: ride.id,
        }).catch(() => {});
      }
    } catch {}

    return true;
  },

  getIncomingRequests: async (driverId: string): Promise<IncomingRequest[]> => {
    await delay(150);
    const ridesWithSeats = getAllRidesWithSeats();
    const driverRides = ridesWithSeats.filter(
      (r) => r.driverId === driverId || r.ownerId === driverId
    );
    const driverRideIds = new Set(driverRides.map((r) => r.id));
    const allReqs = getStoredRequests();
    const incoming = allReqs
      .filter((r) => driverRideIds.has(r.rideId))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    const accounts = getStoredAccounts();

    const results: IncomingRequest[] = [];
    for (const req of incoming) {
      const ride = ridesWithSeats.find((r) => r.id === req.rideId);
      if (!ride) continue;
      const passenger = accounts.find((u) => u.id === req.passengerId) || {
        id: req.passengerId,
        name: req.passengerName || 'Student',
        email: '',
        universityDomain: '',
        createdAt: new Date().toISOString(),
        rating: null,
      };
      results.push({ ...req, passenger, ride });
    }
    return results;
  },

  getMyRequests: async (passengerId: string): Promise<MyRequest[]> => {
    await delay(150);
    const ridesWithSeats = getAllRidesWithSeats();
    const allReqs = getStoredRequests();
    const myReqs = allReqs.filter((r) => r.passengerId === passengerId);
    const accounts = getStoredAccounts();

    return myReqs.map((req) => {
      const ride = ridesWithSeats.find((r) => r.id === req.rideId)!;
      const driver = accounts.find((u) => u.id === ride?.driverId || u.id === ride?.ownerId) || {
        id: ride?.driverId ?? 'driver',
        name: 'Campus Driver',
        email: '',
        universityDomain: '',
        createdAt: new Date().toISOString(),
        rating: null,
      };
      return { ...req, ride, driver };
    });
  },

  requestRide: async (
    rideId: string,
    optionsOrPassengerId: RequestRideOptions | string,
    pickupPlaceId?: string
  ): Promise<RideRequest> => {
    await delay(200);
    const ridesWithSeats = getAllRidesWithSeats();
    const ride = ridesWithSeats.find((r) => r.id === rideId);
    if (!ride) throw new Error('Ride not found');

    let passengerId: string;
    let seats = 1;
    let pickup: { name: string; lat: number; lng: number } = {
      name: ride.origin || 'Pickup Location',
      lat: ride.from?.lat || 30.3753,
      lng: ride.from?.lng || 69.3451,
    };

    if (typeof optionsOrPassengerId === 'string') {
      passengerId = optionsOrPassengerId;
    } else {
      passengerId = optionsOrPassengerId.passengerId || '';
      if (!passengerId) {
        const u = getCurrentAuthUser();
        passengerId = u?.id || '';
      }
      if (optionsOrPassengerId.seats) {
        seats = Number(optionsOrPassengerId.seats);
      }
      if (optionsOrPassengerId.pickup) {
        if (typeof optionsOrPassengerId.pickup === 'string') {
          pickup = {
            name: optionsOrPassengerId.pickup,
            lat: ride.from?.lat || 30.3753,
            lng: ride.from?.lng || 69.3451,
          };
        } else {
          pickup = {
            name: optionsOrPassengerId.pickup.name,
            lat: optionsOrPassengerId.pickup.lat ?? ride.from?.lat ?? 30.3753,
            lng: optionsOrPassengerId.pickup.lng ?? ride.from?.lng ?? 69.3451,
          };
        }
      }
    }

    if (!passengerId) {
      throw new Error('You must be logged in to request a seat.');
    }

    if (ride.driverId === passengerId || ride.ownerId === passengerId) {
      throw new Error('You cannot request a seat on your own ride.');
    }

    const allReqs = getStoredRequests();
    const activeExisting = allReqs.find(
      (r) =>
        r.rideId === rideId &&
        r.passengerId === passengerId &&
        (r.status === 'pending' || r.status === 'accepted')
    );
    if (activeExisting) {
      throw new Error('You have already requested this ride.');
    }

    if (seats > ride.seatsAvailable) {
      throw new Error(`Not enough seats available (${ride.seatsAvailable} left).`);
    }

    const accounts = getStoredAccounts();
    const passengerUser = accounts.find((u) => u.id === passengerId) || getCurrentAuthUser();

    const newReq: RideRequest = {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rideId,
      passengerId,
      passengerName: passengerUser?.name || 'Student',
      pickup,
      pickupPlaceId,
      seats,
      status: 'pending',
      createdAt: new Date().toISOString(),
      requestedAt: new Date().toISOString(),
    };

    allReqs.push(newReq);
    saveStoredRequests(allReqs);

    const ownerId = ride.driverId || ride.ownerId || ride.driver?.id;
    if (ownerId) {
      notify(ownerId, {
        type: 'request_received',
        title: 'New ride request',
        body: `${newReq.passengerName} wants ${seats} seat${
          seats > 1 ? 's' : ''
        } on your ride to ${ride.destination}`,
        rideId: ride.id,
        requestId: newReq.id,
      }).catch(() => {});
    }

    return newReq;
  },

  acceptRequest: async (requestId: string, currentUserId?: string): Promise<RideRequest> => {
    await delay(150);
    const allReqs = getStoredRequests();
    const reqIndex = allReqs.findIndex((r) => r.id === requestId);
    if (reqIndex === -1) throw new Error('Request not found');
    const req = allReqs[reqIndex];

    const ridesWithSeats = getAllRidesWithSeats();
    const ride = ridesWithSeats.find((r) => r.id === req.rideId);
    if (!ride) throw new Error('Ride not found');

    const authUser = currentUserId || getCurrentAuthUser()?.id;
    if (authUser && ride.driverId !== authUser && ride.ownerId !== authUser) {
      throw new Error('Only the ride owner can accept requests.');
    }

    const seatsRequested = req.seats || 1;
    if (ride.seatsAvailable < seatsRequested) {
      throw new Error('Not enough seats left on this ride.');
    }

    req.status = 'accepted';
    req.respondedAt = new Date().toISOString();
    allReqs[reqIndex] = req;
    saveStoredRequests(allReqs);

    const accounts = getStoredAccounts();
    const ownerUser =
      accounts.find((u) => u.id === ride.driverId || u.id === ride.ownerId) ||
      getCurrentAuthUser();
    const ownerName = ownerUser?.name || 'Ride owner';
    notify(req.passengerId, {
      type: 'request_accepted',
      title: 'Request accepted',
      body: `${ownerName} accepted your request to ${ride.destination}`,
      rideId: ride.id,
      requestId: req.id,
    }).catch(() => {});

    return req;
  },

  rejectRequest: async (requestId: string): Promise<RideRequest> => {
    await delay(150);
    const allReqs = getStoredRequests();
    const req = allReqs.find((r) => r.id === requestId);
    if (!req) throw new Error('Request not found');
    req.status = 'rejected';
    req.respondedAt = new Date().toISOString();
    saveStoredRequests(allReqs);

    const ridesWithSeats = getAllRidesWithSeats();
    const ride = ridesWithSeats.find((r) => r.id === req.rideId);
    const accounts = getStoredAccounts();
    const ownerUser =
      accounts.find((u) => u.id === ride?.driverId || u.id === ride?.ownerId) ||
      getCurrentAuthUser();
    const ownerName = ownerUser?.name || 'Ride owner';
    notify(req.passengerId, {
      type: 'request_rejected',
      title: 'Request declined',
      body: `${ownerName} declined your request to ${ride?.destination || 'destination'}`,
      rideId: ride?.id,
      requestId: req.id,
    }).catch(() => {});

    return req;
  },

  cancelRequest: async (requestId: string): Promise<RideRequest> => {
    await delay(150);
    const allReqs = getStoredRequests();
    const req = allReqs.find((r) => r.id === requestId);
    if (!req) throw new Error('Request not found');
    req.status = 'cancelled';
    req.respondedAt = new Date().toISOString();
    saveStoredRequests(allReqs);

    const ridesWithSeats = getAllRidesWithSeats();
    const ride = ridesWithSeats.find((r) => r.id === req.rideId);
    if (ride) {
      const ownerId = ride.driverId || ride.ownerId || ride.driver?.id;
      if (ownerId) {
        notify(ownerId, {
          type: 'request_cancelled',
          title: 'Request cancelled',
          body: `${
            req.passengerName || 'Passenger'
          } cancelled their request for your ride to ${ride.destination}`,
          rideId: ride.id,
          requestId: req.id,
        }).catch(() => {});
      }
    }

    return req;
  },

  // Reviews
  getReviewsForUser: async (_userId: string): Promise<Review[]> => {
    await delay(50);
    return [];
  },

  // Email OTP
  sendEmailOtp: async (email: string): Promise<boolean> => {
    await delay(150);
    console.log(`[OTP] Sent OTP to ${email}`);
    return true;
  },

  verifyEmailOtp: async (_email: string, code: string): Promise<boolean> => {
    await delay(100);
    if (code === '1234' || code === '123456') return true;
    throw new Error('Invalid OTP code');
  },

  resendEmailOtp: async (email: string): Promise<boolean> => {
    await delay(150);
    console.log(`[OTP] Resent OTP to ${email}`);
    return true;
  },

  // Availability Check & Ride Alerts
  checkAvailability: async (params: CheckAvailabilityParams): Promise<MatchedRide[]> => {
    await delay(200);
    const matched = await mockApi.searchRides({
      fromId: params.fromPlaceId,
      toId: params.toPlaceId,
      fromPlace: params.fromPlace,
      toPlace: params.toPlace,
      when: params.when,
      currentUserId: params.currentUserId,
      currentUserUniversityDomain: params.currentUserUniversityDomain,
    });
    const seatsNeeded = params.seats || 1;
    return matched.filter((r) => r.seatsAvailable >= seatsNeeded);
  },

  createRideAlert: async (
    alertData: Omit<RideAlert, 'id' | 'createdAt' | 'status'>
  ): Promise<RideAlert> => {
    await delay(150);
    const newAlert: RideAlert = {
      ...alertData,
      id: `alt-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'active',
    };
    const stored = getStoredAlerts();
    saveStoredAlerts([newAlert, ...stored]);
    return newAlert;
  },

  getMyAlerts: async (userId: string): Promise<RideAlert[]> => {
    await delay(100);
    const stored = getStoredAlerts();
    return stored.filter((a) => a.userId === userId && a.status === 'active');
  },

  cancelAlert: async (alertId: string): Promise<boolean> => {
    await delay(100);
    const stored = getStoredAlerts();
    const alert = stored.find((a) => a.id === alertId);
    if (alert) {
      alert.status = 'cancelled';
      saveStoredAlerts(stored);
      return true;
    }
    return false;
  },
};
