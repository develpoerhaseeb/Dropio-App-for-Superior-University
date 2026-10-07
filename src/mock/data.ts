import type { University, User, Ride, RideRequest, Review } from '../types';

export const universities: University[] = [
  { id: 'u1', name: 'State University', domain: 'state.edu', location: 'City Center' },
  { id: 'u2', name: 'Tech Institute', domain: 'tech.edu', location: 'North Campus' },
  { id: 'u3', name: 'City College', domain: 'city.edu', location: 'Downtown' },
];

export const users: User[] = [
  { id: 'usr1', name: 'Alex Johnson', email: 'alex@state.edu', universityId: 'u1', role: 'rider', rating: 4.8, joinedAt: '2023-09-01T10:00:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr1' },
  { id: 'usr2', name: 'Maria Garcia', email: 'maria@tech.edu', universityId: 'u2', role: 'passenger', rating: 5.0, joinedAt: '2023-10-15T09:30:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr2' },
  { id: 'usr3', name: 'David Smith', email: 'david@city.edu', universityId: 'u3', role: 'rider', rating: 4.5, joinedAt: '2024-01-20T14:15:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr3' },
  { id: 'usr4', name: 'Sarah Lee', email: 'sarah@state.edu', universityId: 'u1', role: 'passenger', rating: 4.9, joinedAt: '2023-11-05T11:45:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr4' },
  { id: 'usr5', name: 'James Brown', email: 'james@tech.edu', universityId: 'u2', role: 'rider', rating: 4.7, joinedAt: '2023-08-22T08:20:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr5' },
  { id: 'usr6', name: 'Emily Davis', email: 'emily@city.edu', universityId: 'u3', role: 'passenger', rating: 4.6, joinedAt: '2024-02-10T16:00:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr6' },
  { id: 'usr7', name: 'Michael Wilson', email: 'michael@state.edu', universityId: 'u1', role: 'rider', rating: 4.2, joinedAt: '2023-12-01T13:10:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr7' },
  { id: 'usr8', name: 'Jessica Taylor', email: 'jessica@tech.edu', universityId: 'u2', role: 'passenger', rating: 4.8, joinedAt: '2024-03-05T09:50:00Z', avatarUrl: 'https://i.pravatar.cc/150?u=usr8' },
];

export const rides: Ride[] = [
  { id: 'r1', driverId: 'usr1', origin: 'State University', destination: 'Downtown Metro', departureTime: '2026-10-08T17:30:00Z', seatsTotal: 4, seatsAvailable: 3, price: 3.50, status: 'active', createdAt: '2026-10-07T10:00:00Z' },
  { id: 'r2', driverId: 'usr3', origin: 'City College', destination: 'North Suburbs', departureTime: '2026-10-08T18:00:00Z', seatsTotal: 3, seatsAvailable: 1, price: 4.00, status: 'active', createdAt: '2026-10-07T11:30:00Z' },
  { id: 'r3', driverId: 'usr5', origin: 'Tech Institute', destination: 'Central Station', departureTime: '2026-10-09T08:00:00Z', seatsTotal: 4, seatsAvailable: 4, price: 2.50, status: 'active', createdAt: '2026-10-07T12:15:00Z' },
  { id: 'r4', driverId: 'usr7', origin: 'Westwood Apartments', destination: 'State University', departureTime: '2026-10-09T09:00:00Z', seatsTotal: 2, seatsAvailable: 2, price: 3.00, status: 'active', createdAt: '2026-10-07T14:45:00Z' },
  { id: 'r5', driverId: 'usr1', origin: 'Downtown Metro', destination: 'State University', departureTime: '2026-10-10T08:30:00Z', seatsTotal: 4, seatsAvailable: 4, price: 3.50, status: 'active', createdAt: '2026-10-07T15:20:00Z' },
  { id: 'r6', driverId: 'usr3', origin: 'North Suburbs', destination: 'City College', departureTime: '2026-10-10T07:45:00Z', seatsTotal: 3, seatsAvailable: 3, price: 4.00, status: 'active', createdAt: '2026-10-07T16:00:00Z' },
  { id: 'r7', driverId: 'usr5', origin: 'Central Station', destination: 'Tech Institute', departureTime: '2026-10-11T08:15:00Z', seatsTotal: 4, seatsAvailable: 2, price: 2.50, status: 'active', createdAt: '2026-10-07T16:30:00Z' },
  { id: 'r8', driverId: 'usr7', origin: 'State University', destination: 'Westwood Apartments', departureTime: '2026-10-11T17:00:00Z', seatsTotal: 2, seatsAvailable: 0, price: 3.00, status: 'completed', createdAt: '2026-10-05T09:00:00Z' },
  { id: 'r9', driverId: 'usr1', origin: 'State University', destination: 'Airport', departureTime: '2026-10-15T06:00:00Z', seatsTotal: 4, seatsAvailable: 2, price: 10.00, status: 'active', createdAt: '2026-10-06T10:00:00Z' },
  { id: 'r10', driverId: 'usr3', origin: 'City College', destination: 'Shopping Mall', departureTime: '2026-10-12T13:00:00Z', seatsTotal: 3, seatsAvailable: 3, price: 5.00, status: 'active', createdAt: '2026-10-07T08:00:00Z' },
];

export const requests: RideRequest[] = [
  { id: 'req1', rideId: 'r1', passengerId: 'usr4', status: 'accepted', requestedAt: '2026-10-07T10:30:00Z' },
  { id: 'req2', rideId: 'r2', passengerId: 'usr6', status: 'accepted', requestedAt: '2026-10-07T12:00:00Z' },
  { id: 'req3', rideId: 'r2', passengerId: 'usr8', status: 'accepted', requestedAt: '2026-10-07T12:30:00Z' },
  { id: 'req4', rideId: 'r7', passengerId: 'usr2', status: 'accepted', requestedAt: '2026-10-07T17:00:00Z' },
  { id: 'req5', rideId: 'r7', passengerId: 'usr8', status: 'pending', requestedAt: '2026-10-07T17:15:00Z' },
];

export const reviews: Review[] = [
  { id: 'rev1', reviewerId: 'usr4', revieweeId: 'usr1', rideId: 'r8', rating: 5, comment: 'Great driver, on time and very friendly!', createdAt: '2026-10-11T18:00:00Z' },
  { id: 'rev2', reviewerId: 'usr1', revieweeId: 'usr4', rideId: 'r8', rating: 5, comment: 'Nice passenger.', createdAt: '2026-10-11T18:30:00Z' },
];
