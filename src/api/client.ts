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
} from './types';

export interface ApiClient {
  // Users & Auth
  getCurrentUser(): Promise<User | null>;
  getUserById(id: string): Promise<User | undefined>;
  sendEmailOtp(email: string): Promise<boolean>;
  verifyEmailOtp(email: string, code: string): Promise<boolean>;
  resendEmailOtp(email: string): Promise<boolean>;

  // Places
  searchPlaces(query: string): Promise<Place[]>;
  getPlaceById(id: string): Promise<Place | undefined>;
  getRecentPlaces(): Promise<Place[]>;
  saveRecentPlace(place: Place): Promise<void>;
  clearRecentPlaces(): Promise<void>;

  // Rides
  getRides(): Promise<Ride[]>;
  getAvailableRides(): Promise<Ride[]>;
  searchRides(params: SearchRidesParams): Promise<MatchedRide[]>;
  getMyOfferedRides(userId: string): Promise<Ride[]>;
  getMyJoinedRides(userId: string): Promise<JoinedRide[]>;
  getRideById(id: string): Promise<Ride | undefined>;
  getRequestsForRide(rideId: string): Promise<RideRequest[]>;
  createRide(rideData: Partial<Ride>): Promise<Ride>;
  cancelRide(rideId: string): Promise<boolean>;

  // Requests
  getIncomingRequests(driverId: string): Promise<IncomingRequest[]>;
  getMyRequests(passengerId: string): Promise<MyRequest[]>;
  requestRide(
    rideId: string,
    optionsOrPassengerId: RequestRideOptions | string,
    pickupPlaceId?: string
  ): Promise<RideRequest>;
  acceptRequest(requestId: string, currentUserId?: string): Promise<RideRequest>;
  rejectRequest(requestId: string): Promise<RideRequest>;
  cancelRequest(requestId: string): Promise<RideRequest>;

  // Reviews
  getReviewsForUser(userId: string): Promise<Review[]>;

  // Availability & Alerts
  checkAvailability(params: CheckAvailabilityParams): Promise<MatchedRide[]>;
  createRideAlert(alertData: Omit<RideAlert, 'id' | 'createdAt' | 'status'>): Promise<RideAlert>;
  getMyAlerts(userId: string): Promise<RideAlert[]>;
  cancelAlert(alertId: string): Promise<boolean>;
}
