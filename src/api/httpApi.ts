import type { ApiClient } from './client';
import type {
  User,
  Place,
  Ride,
  MatchedRide,
  RideRequest,
  Review,
  RideAlert,
  SearchRidesParams,
  CheckAvailabilityParams,
  RequestRideOptions,
  JoinedRide,
  IncomingRequest,
  MyRequest,
  ApiError,
} from './types';

export class ApiHttpError extends Error implements ApiError {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.code = code;
  }
}

const getBaseUrl = (): string => {
  return (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
};

const getAuthToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem('campus_ride_jwt') || localStorage.getItem('campus_ride_token');
  } catch {
    return null;
  }
};

async function httpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${getBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const token = getAuthToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    let data: any = null;
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    }

    if (!res.ok) {
      const code = data?.code || `HTTP_${res.status}`;
      const message = data?.message || res.statusText || 'Request failed';
      throw new ApiHttpError(code, message);
    }

    return data as T;
  } catch (err: any) {
    if (err instanceof ApiHttpError) {
      throw err;
    }
    throw new ApiHttpError('NETWORK_ERROR', err?.message || 'Failed to connect to backend server');
  }
}

export const httpApi: ApiClient = {
  // Users & Auth
  getCurrentUser: async (): Promise<User | null> => {
    try {
      return await httpFetch<User>('/api/v1/auth/me');
    } catch {
      return null;
    }
  },

  getUserById: async (id: string): Promise<User | undefined> => {
    try {
      return await httpFetch<User>(`/api/v1/users/${id}`);
    } catch {
      return undefined;
    }
  },

  sendEmailOtp: async (email: string): Promise<boolean> => {
    const res = await httpFetch<{ success: boolean }>('/api/v1/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return res?.success ?? true;
  },

  verifyEmailOtp: async (email: string, code: string): Promise<boolean> => {
    const res = await httpFetch<{ success: boolean; token?: string; user?: User }>(
      '/api/v1/auth/otp/verify',
      {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      }
    );
    if (res?.token && typeof window !== 'undefined') {
      try {
        localStorage.setItem('campus_ride_jwt', res.token);
      } catch {}
    }
    return res?.success ?? true;
  },

  resendEmailOtp: async (email: string): Promise<boolean> => {
    const res = await httpFetch<{ success: boolean }>('/api/v1/auth/otp/resend', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return res?.success ?? true;
  },

  // Places
  searchPlaces: async (query: string): Promise<Place[]> => {
    const q = query.trim();
    if (!q) return [];
    try {
      return await httpFetch<Place[]>(`/api/v1/places/search?q=${encodeURIComponent(q)}`);
    } catch {
      // Fallback to direct Photon if backend place search is not implemented yet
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
    }
  },

  getPlaceById: async (id: string): Promise<Place | undefined> => {
    try {
      return await httpFetch<Place>(`/api/v1/places/${id}`);
    } catch {
      return undefined;
    }
  },

  getRecentPlaces: async (): Promise<Place[]> => {
    try {
      return await httpFetch<Place[]>('/api/v1/places/recent');
    } catch {
      return [];
    }
  },

  saveRecentPlace: async (place: Place): Promise<void> => {
    try {
      await httpFetch<void>('/api/v1/places/recent', {
        method: 'POST',
        body: JSON.stringify(place),
      });
    } catch {}
  },

  clearRecentPlaces: async (): Promise<void> => {
    try {
      await httpFetch<void>('/api/v1/places/recent', {
        method: 'DELETE',
      });
    } catch {}
  },

  // Rides
  getRides: async (): Promise<Ride[]> => {
    return httpFetch<Ride[]>('/api/v1/rides');
  },

  getAvailableRides: async (): Promise<Ride[]> => {
    return httpFetch<Ride[]>('/api/v1/rides/available');
  },

  searchRides: async (params: SearchRidesParams): Promise<MatchedRide[]> => {
    return httpFetch<MatchedRide[]>('/api/v1/rides/search', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getMyOfferedRides: async (userId: string): Promise<Ride[]> => {
    return httpFetch<Ride[]>(`/api/v1/users/${userId}/rides/offered`);
  },

  getMyJoinedRides: async (userId: string): Promise<JoinedRide[]> => {
    return httpFetch<JoinedRide[]>(`/api/v1/users/${userId}/rides/joined`);
  },

  getRideById: async (id: string): Promise<Ride | undefined> => {
    try {
      return await httpFetch<Ride>(`/api/v1/rides/${id}`);
    } catch {
      return undefined;
    }
  },

  getRequestsForRide: async (rideId: string): Promise<RideRequest[]> => {
    return httpFetch<RideRequest[]>(`/api/v1/rides/${rideId}/requests`);
  },

  createRide: async (rideData: Partial<Ride>): Promise<Ride> => {
    return httpFetch<Ride>('/api/v1/rides', {
      method: 'POST',
      body: JSON.stringify(rideData),
    });
  },

  cancelRide: async (rideId: string): Promise<boolean> => {
    const res = await httpFetch<{ success: boolean }>(`/api/v1/rides/${rideId}/cancel`, {
      method: 'POST',
    });
    return res?.success ?? true;
  },

  // Requests
  getIncomingRequests: async (driverId: string): Promise<IncomingRequest[]> => {
    return httpFetch<IncomingRequest[]>(`/api/v1/users/${driverId}/requests/incoming`);
  },

  getMyRequests: async (passengerId: string): Promise<MyRequest[]> => {
    return httpFetch<MyRequest[]>(`/api/v1/users/${passengerId}/requests/outgoing`);
  },

  requestRide: async (
    rideId: string,
    optionsOrPassengerId: RequestRideOptions | string,
    pickupPlaceId?: string
  ): Promise<RideRequest> => {
    const payload =
      typeof optionsOrPassengerId === 'string'
        ? { passengerId: optionsOrPassengerId, pickupPlaceId }
        : { ...optionsOrPassengerId, pickupPlaceId };

    return httpFetch<RideRequest>(`/api/v1/rides/${rideId}/requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  acceptRequest: async (requestId: string, currentUserId?: string): Promise<RideRequest> => {
    return httpFetch<RideRequest>(`/api/v1/requests/${requestId}/accept`, {
      method: 'POST',
      body: JSON.stringify({ currentUserId }),
    });
  },

  rejectRequest: async (requestId: string): Promise<RideRequest> => {
    return httpFetch<RideRequest>(`/api/v1/requests/${requestId}/reject`, {
      method: 'POST',
    });
  },

  cancelRequest: async (requestId: string): Promise<RideRequest> => {
    return httpFetch<RideRequest>(`/api/v1/requests/${requestId}/cancel`, {
      method: 'POST',
    });
  },

  // Reviews
  getReviewsForUser: async (userId: string): Promise<Review[]> => {
    try {
      return await httpFetch<Review[]>(`/api/v1/users/${userId}/reviews`);
    } catch {
      return [];
    }
  },

  // Availability & Alerts
  checkAvailability: async (params: CheckAvailabilityParams): Promise<MatchedRide[]> => {
    return httpFetch<MatchedRide[]>('/api/v1/rides/check-availability', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  createRideAlert: async (
    alertData: Omit<RideAlert, 'id' | 'createdAt' | 'status'>
  ): Promise<RideAlert> => {
    return httpFetch<RideAlert>('/api/v1/alerts', {
      method: 'POST',
      body: JSON.stringify(alertData),
    });
  },

  getMyAlerts: async (userId: string): Promise<RideAlert[]> => {
    return httpFetch<RideAlert[]>(`/api/v1/users/${userId}/alerts`);
  },

  cancelAlert: async (alertId: string): Promise<boolean> => {
    const res = await httpFetch<{ success: boolean }>(`/api/v1/alerts/${alertId}`, {
      method: 'DELETE',
    });
    return res?.success ?? true;
  },
};
