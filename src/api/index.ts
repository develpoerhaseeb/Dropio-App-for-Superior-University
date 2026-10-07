import { universities, users, rides, requests, reviews } from '../mock/data';
import type { University, User, Ride, RideRequest, Review } from '../types';

// Simulate network delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const api = {
  // Universities
  getUniversities: async (): Promise<University[]> => {
    await delay(300);
    return universities;
  },

  // Users (Mock auth)
  getCurrentUser: async (): Promise<User> => {
    await delay(300);
    // Hardcode a mock logged-in user for now
    return users[0];
  },
  
  getUserById: async (id: string): Promise<User | undefined> => {
    await delay(300);
    return users.find(u => u.id === id);
  },

  // Rides
  getRides: async (): Promise<Ride[]> => {
    await delay(500);
    return rides.filter(r => r.status === 'active');
  },

  getAvailableRides: async (): Promise<Ride[]> => {
    await delay(400);
    return rides.filter(r => r.status === 'active' && r.seatsAvailable > 0);
  },

  getMyRides: async (userId: string): Promise<Ride[]> => {
    await delay(400);
    return rides.filter(r => r.driverId === userId);
  },

  getRideById: async (id: string): Promise<Ride | undefined> => {
    await delay(300);
    return rides.find(r => r.id === id);
  },

  createRide: async (rideData: Omit<Ride, 'id' | 'createdAt' | 'status'>): Promise<Ride> => {
    await delay(600);
    const newRide: Ride = {
      ...rideData,
      id: `r${Date.now()}`,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    rides.push(newRide);
    return newRide;
  },

  // Requests
  getPendingRequests: async (driverId: string): Promise<(RideRequest & { passenger: User; ride: Ride })[]> => {
    await delay(400);
    // Find rides owned by the driver
    const driverRides = rides.filter(r => r.driverId === driverId).map(r => r.id);
    
    // Find pending requests for those rides
    const pending = requests.filter(r => r.status === 'pending' && driverRides.includes(r.rideId));
    
    // Populate passenger and ride data
    return pending.map(req => {
      const passenger = users.find(u => u.id === req.passengerId)!;
      const ride = rides.find(r => r.id === req.rideId)!;
      return { ...req, passenger, ride };
    });
  },

  requestRide: async (rideId: string, passengerId: string): Promise<RideRequest> => {
    await delay(500);
    const newReq: RideRequest = {
      id: `req${Date.now()}`,
      rideId,
      passengerId,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };
    requests.push(newReq);
    return newReq;
  },

  acceptRequest: async (requestId: string): Promise<RideRequest> => {
    await delay(400);
    const req = requests.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');
    req.status = 'accepted';
    return req;
  },

  rejectRequest: async (requestId: string): Promise<RideRequest> => {
    await delay(400);
    const req = requests.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');
    req.status = 'rejected';
    return req;
  },
  
  // Reviews
  getReviewsForUser: async (userId: string): Promise<Review[]> => {
    await delay(300);
    return reviews.filter(r => r.revieweeId === userId);
  },

  // Email OTP (Mock)
  sendEmailOtp: async (email: string): Promise<boolean> => {
    await delay(600);
    console.log(`[MOCK] Sent OTP to ${email}`);
    return true;
  },

  verifyEmailOtp: async (email: string, code: string): Promise<boolean> => {
    // delay is handled by the Verify component for the animation timing (or here)
    // we will rely on the component's internal timing for the animation, so we do a quick check here.
    await delay(300);
    if (code === '1234' || code === '123456') return true;
    throw new Error('Invalid OTP code');
  },

  resendEmailOtp: async (email: string): Promise<boolean> => {
    await delay(600);
    console.log(`[MOCK] Resent OTP to ${email}`);
    return true;
  }
};
