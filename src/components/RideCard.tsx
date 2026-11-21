import type React from 'react';
import clsx from 'clsx';
import { Clock, Users, ChevronRight, Check, Sparkles } from 'lucide-react';
import type { Ride } from '../types';
import { formatPrice } from '../config/app';
import { Button } from './Button';

interface RideCardProps {
  ride: Ride;
  mode?: 'passenger' | 'rider';
  driverName?: string;
  driverRating?: number | null;
  onRequest?: (rideId: string) => void;
  isRequested?: boolean;
  matchLabel?: string;
}

export const RideCard: React.FC<RideCardProps> = ({ 
  ride, 
  mode = 'passenger', 
  driverName = 'Campus Driver',
  driverRating,
  onRequest,
  isRequested = false,
  matchLabel,
}) => {
  // Format departure time nicely
  const timeStr = new Date(ride.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isFull = ride.seatsAvailable === 0;

  return (
    <div className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border flex flex-col gap-4 active:scale-[0.99] transition-transform">
      {/* Header */}
      <div className="flex justify-between items-start gap-3">
        {mode === 'passenger' ? (
          <div>
            <h3 className="font-semibold text-text">{driverName}</h3>
            {driverRating != null && !isNaN(driverRating) ? (
              <div className="flex items-center text-sm text-yellow-500 font-medium">
                ★ {driverRating.toFixed(1)}
              </div>
            ) : (
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary-500/10 text-primary-600 dark:text-primary-400">
                New
              </span>
            )}
          </div>
        ) : (
          <div>
            <span className={clsx(
              "px-2.5 py-1 rounded-md text-xs font-semibold capitalize",
              ride.status === 'active' ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400" :
              ride.status === 'completed' ? "bg-surface-2 text-text-muted" :
              "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
            )}>
              {ride.status}
            </span>
          </div>
        )}
        <div className="text-right">
          <div className="text-lg font-bold text-text">{formatPrice(ride.price)}</div>
          <div className="text-xs text-text-muted">per seat</div>
        </div>
      </div>

      {/* Match badge if available */}
      {matchLabel && (
        <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-500/10 text-primary-600 dark:text-primary-400 border border-primary-500/20">
          <Sparkles className="w-3 h-3 text-primary-500" />
          <span>{matchLabel}</span>
        </div>
      )}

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

      <div className="flex items-center gap-4 text-sm text-text-muted mt-1">
        <div className="flex items-center gap-1.5 bg-surface-2 px-2.5 py-1 rounded-lg">
          <Clock className="w-4 h-4 text-primary-500" />
          <span className="font-medium text-text">{timeStr}</span>
        </div>
        <div className="flex items-center gap-1.5 bg-surface-2 px-2.5 py-1 rounded-lg">
          <Users className="w-4 h-4 text-primary-500" />
          <span className={clsx("font-medium", isFull && mode === 'passenger' ? "text-red-500" : "text-text")}>
            {ride.seatsAvailable}/{ride.seatsTotal} left
          </span>
        </div>
      </div>

      {/* Action Button */}
      {mode === 'passenger' && (
        isRequested ? (
          <Button
            variant="outline"
            disabled
            fullWidth
            icon={<Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            className="mt-1 !bg-emerald-500/10 !text-emerald-700 dark:!text-emerald-300 !border-emerald-500/30 cursor-default"
          >
            Requested
          </Button>
        ) : isFull ? (
          <Button
            variant="primary"
            disabled
            fullWidth
            className="mt-1"
          >
            Ride Full
          </Button>
        ) : (
          <Button
            variant="primary"
            fullWidth
            onClick={() => onRequest && onRequest(ride.id)}
            icon={<ChevronRight className="w-4 h-4 opacity-75" />}
            iconPosition="right"
            className="mt-1"
          >
            Request Seat
          </Button>
        )
      )}
    </div>
  );
};
