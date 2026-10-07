import React from 'react';
import clsx from 'clsx';
import { MapPin, Clock, Users, ChevronRight } from 'lucide-react';
import type { Ride } from '../types';

interface RideCardProps {
  ride: Ride;
  mode: 'passenger' | 'rider';
  driverName?: string;
  driverRating?: number;
  onRequest?: (rideId: string) => void;
}

export const RideCard: React.FC<RideCardProps> = ({ 
  ride, 
  mode, 
  driverName = 'Driver',
  driverRating = 5.0,
  onRequest 
}) => {
  // Format departure time nicely
  const timeStr = new Date(ride.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isFull = ride.seatsAvailable === 0;

  return (
    <div className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border flex flex-col gap-4 active:scale-[0.98] transition-transform">
      {/* Header */}
      <div className="flex justify-between items-start">
        {mode === 'passenger' ? (
          <div>
            <h3 className="font-semibold text-text">{driverName}</h3>
            <div className="flex items-center text-sm text-yellow-500 font-medium">
              ★ {driverRating.toFixed(1)}
            </div>
          </div>
        ) : (
          <div>
            <span className={clsx(
              "px-2.5 py-1 rounded-md text-xs font-semibold capitalize",
              ride.status === 'active' ? "bg-emerald-50 text-emerald-600" :
              ride.status === 'completed' ? "bg-surface-2 text-text-muted" :
              "bg-red-50 text-red-600"
            )}>
              {ride.status}
            </span>
          </div>
        )}
        <div className="text-right">
          <div className="text-lg font-bold text-text">${ride.price.toFixed(2)}</div>
          <div className="text-xs text-text-muted">per seat</div>
        </div>
      </div>

      {/* Route & Time */}
      <div className="flex gap-4">
        <div className="flex flex-col items-center justify-between py-1">
          <div className="w-2 h-2 rounded-full bg-primary-500" />
          <div className="w-0.5 h-6 bg-surface-2" />
          <div className="w-2 h-2 rounded-full bg-text" />
        </div>
        <div className="flex-1 flex flex-col justify-between">
          <div className="text-sm font-medium text-text">{ride.origin}</div>
          <div className="text-sm font-medium text-text mt-3">{ride.destination}</div>
        </div>
      </div>

      <div className="flex items-center gap-4 text-sm text-text-muted mt-2">
        <div className="flex items-center gap-1.5 bg-surface-2 px-2 py-1 rounded-md">
          <Clock className="w-4 h-4 text-primary-500" />
          <span className="font-medium">{timeStr}</span>
        </div>
        <div className="flex items-center gap-1.5 bg-surface-2 px-2 py-1 rounded-md">
          <Users className="w-4 h-4 text-primary-500" />
          <span className={clsx("font-medium", isFull && mode === 'passenger' && "text-red-500")}>
            {ride.seatsAvailable}/{ride.seatsTotal} left
          </span>
        </div>
      </div>

      {/* Action Button */}
      {mode === 'passenger' && (
        <button
          onClick={() => onRequest && onRequest(ride.id)}
          disabled={isFull}
          className={clsx(
            "w-full mt-2 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors",
            isFull 
              ? "bg-gray-100 text-gray-400 cursor-not-allowed"
              : "bg-text text-white hover:bg-black"
          )}
        >
          {isFull ? 'Ride Full' : 'Request Seat'}
          {!isFull && <ChevronRight className="w-4 h-4 opacity-70" />}
        </button>
      )}
    </div>
  );
};
