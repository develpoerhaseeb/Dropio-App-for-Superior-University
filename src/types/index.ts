export interface University {
  id: string;
  name: string;
  domain: string;
  location: string;
}

export type Role = 'rider' | 'passenger';

export interface User {
  id: string;
  name: string;
  email: string;
  universityId: string;
  avatarUrl?: string;
  role: Role;
  rating: number;
  joinedAt: string;
}

export type RideStatus = 'active' | 'completed' | 'cancelled';

export interface Ride {
  id: string;
  driverId: string;
  origin: string;
  destination: string;
  departureTime: string;
  seatsTotal: number;
  seatsAvailable: number;
  price: number;
  status: RideStatus;
  createdAt: string;
}

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface RideRequest {
  id: string;
  rideId: string;
  passengerId: string;
  status: RequestStatus;
  requestedAt: string;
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
