export interface User {
  id: string;
  name: string;
  email: string;
  universityDomain: string;
  createdAt: string;
  rating?: number | null;
  avatarUrl?: string;
  role?: string;
}

export interface Place {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
}

export interface RideStop {
  placeId: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  estimatedTime?: string;
}

export type RideStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';

export interface RideLocation {
  name: string;
  lat: number;
  lng: number;
  area?: string;
  placeId?: string;
}

export interface Ride {
  id: string;
  driverId: string;
  origin: string;
  destination: string;
  originPlaceId?: string;
  destinationPlaceId?: string;
  departureTime: string;
  seatsTotal: number;
  seatsAvailable: number;
  price: number;
  status: RideStatus;
  createdAt: string;
  stops?: RideStop[];
  driver?: User;

  // Additional fields for offered rides
  from?: RideLocation | { name: string; lat: number; lng: number };
  to?: RideLocation | { name: string; lat: number; lng: number };
  routePolyline?: [number, number][];
  samplePoints?: [number, number][];
  distanceKm?: number;
  durationMins?: number;
  distance?: number;
  duration?: number;
  departAt?: string;
  repeat?: string | string[];
  vehicle?: { type: 'car' | 'bike'; modelAndColor?: string };
  seats?: number;
  seatsBooked?: number;
  preferences?: { sameUniversityOnly: boolean; notes?: string };
  ownerId?: string;
}

export interface MatchedRide extends Ride {
  matchLabel?: string;
  pickupDistanceKm?: number;
  dropDistanceKm?: number;
}

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface RideRequest {
  id: string;
  rideId: string;
  passengerId: string;
  passengerName: string;
  pickup: {
    name: string;
    lat: number;
    lng: number;
  };
  seats: number;
  status: RequestStatus;
  createdAt: string;
  respondedAt?: string;

  // Optional backward compatibility fields
  pickupPlaceId?: string;
  requestedAt?: string;
  passenger?: Partial<User>;
  ride?: Partial<Ride>;
}

export interface Review {
  id: string;
  reviewerId: string;
  revieweeId: string;
  rideId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface RideAlert {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  when: string;
  seatsNeeded: number;
  createdAt: string;
  status: 'active' | 'cancelled' | 'fulfilled';
  from?: { name: string; lat: number; lng: number };
  to?: { name: string; lat: number; lng: number };
}

export type NotificationType =
  | 'ride_posted'
  | 'request_received'
  | 'request_accepted'
  | 'request_rejected'
  | 'request_cancelled'
  | 'ride_cancelled'
  | 'ride_available'
  | 'ride_reminder';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  rideId?: string;
  requestId?: string;
  createdAt: string;
  readAt: string | null;
}

export interface RouteResult {
  coordinates: [number, number][];
  distanceKm: number;
  durationMins: number;
  summary?: string;
  isFallback?: boolean;
}

// Request & Response helper interfaces
export interface SearchRidesParams {
  fromId?: string;
  toId?: string;
  fromPlace?: Place;
  toPlace?: Place;
  when?: string;
  sort?: string;
  query?: string;
  currentUserId?: string;
  currentUserUniversityDomain?: string;
}

export interface CheckAvailabilityParams {
  fromPlaceId?: string;
  toPlaceId?: string;
  fromPlace?: Place;
  toPlace?: Place;
  when?: string;
  seats?: number;
  currentUserId?: string;
  currentUserUniversityDomain?: string;
}

export interface RequestRideOptions {
  pickup?: { name: string; lat?: number; lng?: number } | string;
  seats?: number;
  passengerId?: string;
}

export type JoinedRide = Ride & {
  requestStatus: string;
  driverName: string;
  requestId: string;
  seatsRequested: number;
};

export type IncomingRequest = RideRequest & {
  passenger: User;
  ride: Ride;
};

export type MyRequest = RideRequest & {
  ride: Ride;
  driver: User;
};

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}
