import React from 'react';
import { Check, X } from 'lucide-react';
import type { RideRequest, User, Ride } from '../types';

interface RequestCardProps {
  request: RideRequest & { passenger: User; ride: Ride };
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  isProcessing?: boolean;
}

export const RequestCard: React.FC<RequestCardProps> = ({ request, onAccept, onReject, isProcessing }) => {
  return (
    <div className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border">
      <div className="flex items-center gap-3 mb-4">
        {/* Avatar Placeholder */}
        <div className="w-12 h-12 bg-surface-2 rounded-full flex items-center justify-center text-lg font-bold text-text-muted">
          {request.passenger.name.charAt(0)}
        </div>
        <div>
          <h4 className="font-semibold text-text">{request.passenger.name}</h4>
          <p className="text-xs text-text-muted font-medium">★ {request.passenger.rating.toFixed(1)}</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-xs font-semibold text-primary-600 bg-primary-50 px-2 py-1 rounded-md">
            Wants a seat
          </p>
        </div>
      </div>
      
      <div className="bg-surface-2 p-3 rounded-xl mb-4 text-sm flex flex-col gap-1">
        <div className="flex justify-between">
          <span className="text-text-muted">Route</span>
          <span className="font-medium text-text truncate max-w-[150px]">{request.ride.origin} → {request.ride.destination}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-text-muted">Earn</span>
          <span className="font-medium text-emerald-600">+${request.ride.price.toFixed(2)}</span>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          onClick={() => onReject(request.id)}
          disabled={isProcessing}
          className="flex-1 py-2.5 rounded-xl font-semibold text-text-muted bg-surface-2 hover:bg-border transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <X className="w-4 h-4" /> Decline
        </button>
        <button
          onClick={() => onAccept(request.id)}
          disabled={isProcessing}
          className="flex-1 py-2.5 rounded-xl font-semibold text-white bg-primary-500 hover:bg-primary-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm"
        >
          <Check className="w-4 h-4" /> Accept
        </button>
      </div>
    </div>
  );
};
