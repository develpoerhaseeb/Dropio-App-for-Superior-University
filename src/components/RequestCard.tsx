import { Check, X, MapPin, Users, Clock, AlertTriangle } from 'lucide-react';
import type { RideRequest, User, Ride } from '../types';
import clsx from 'clsx';
import { Button } from './Button';

export interface RequestCardProps {
  request: RideRequest;
  onAccept?: (id: string) => void;
  onReject?: (id: string) => void;
  isProcessing?: boolean;
  isRideFull?: boolean;
}

function getInitials(name?: string): string {
  if (!name) return 'ST';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Recently';
  const diffMs = Math.max(0, Date.now() - new Date(dateStr).getTime());
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hr ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export const RequestCard: React.FC<RequestCardProps> = ({
  request,
  onAccept,
  onReject,
  isProcessing = false,
  isRideFull = false,
}) => {
  const passengerName = request.passengerName || request.passenger?.name || 'Student';
  const pickupName = request.pickup?.name || request.ride?.origin || 'Pickup location';
  const seats = request.seats || 1;
  const timeText = formatRelativeTime(request.createdAt || request.requestedAt);
  const initials = getInitials(passengerName);

  const isPending = request.status === 'pending';
  const isAccepted = request.status === 'accepted';
  const isRejected = request.status === 'rejected';
  const isCancelled = request.status === 'cancelled';

  return (
    <div
      id={`request-card-${request.id}`}
      className={clsx(
        'bg-surface rounded-2xl p-4 border border-border transition-all duration-200',
        'shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.25)]',
        isPending && 'hover:border-primary-500/40',
        (isRejected || isCancelled) && 'opacity-65'
      )}
    >
      {/* Top Header: Avatar + Name + Status / Time */}
      <div className="flex items-start gap-3.5 mb-3.5">
        {/* Passenger Initials Avatar */}
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-500/15 to-primary-600/25 border border-primary-500/30 text-primary-600 dark:text-primary-400 font-extrabold flex items-center justify-center text-sm shrink-0 shadow-inner">
          {initials}
        </div>

        {/* Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-text text-base leading-tight truncate">
              {passengerName}
            </h4>
            <span className="text-[11px] font-medium text-text-muted flex items-center gap-1 shrink-0">
              <Clock className="w-3 h-3" />
              {timeText}
            </span>
          </div>
        </div>
      </div>

      {/* Request Specs: Pickup point & Seats */}
      <div className="bg-surface-2/80 rounded-xl p-2.5 mb-3.5 flex items-center justify-between gap-2 text-xs border border-border/50">
        <div className="flex items-center gap-1.5 text-text min-w-0">
          <MapPin className="w-3.5 h-3.5 text-primary-500 shrink-0" />
          <span className="truncate font-medium text-text">
            Pickup: <strong className="font-semibold text-text">{pickupName}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1 bg-surface px-2 py-0.5 rounded-md text-[11px] font-bold text-text shrink-0 border border-border/40">
          <Users className="w-3 h-3 text-primary-500" />
          <span>{seats} {seats === 1 ? 'seat' : 'seats'}</span>
        </div>
      </div>

      {/* Ride Full Alert if pending and no seats */}
      {isPending && isRideFull && (
        <div className="mb-3 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Ride full — free up seats to accept</span>
        </div>
      )}

      {/* Bottom Actions / Status Chips */}
      {isPending ? (
        <div className="flex items-center gap-2.5 pt-1">
          <Button
            id={`reject-btn-${request.id}`}
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onReject?.(request.id);
            }}
            disabled={isProcessing}
            icon={<X className="w-3.5 h-3.5" />}
            className="flex-1"
          >
            Reject
          </Button>

          <Button
            id={`accept-btn-${request.id}`}
            variant="success"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onAccept?.(request.id);
            }}
            disabled={isProcessing || isRideFull}
            icon={<Check className="w-3.5 h-3.5" />}
            className="flex-1"
          >
            {isRideFull ? 'Ride full' : 'Accept'}
          </Button>
        </div>
      ) : isAccepted ? (
        <div className="flex items-center justify-between pt-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-500/20">
            <Check className="w-3 h-3 text-emerald-600" />
            Accepted
          </span>
          <span className="text-[11px] text-text-muted">
            Seat confirmed
          </span>
        </div>
      ) : isRejected ? (
        <div className="flex items-center justify-between pt-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-surface-2 text-text-muted border border-border">
            <X className="w-3 h-3 text-text-muted" />
            Rejected
          </span>
          <span className="text-[11px] text-text-muted">
            Declined by owner
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between pt-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-surface-2 text-text-muted border border-border">
            Cancelled
          </span>
        </div>
      )}
    </div>
  );
};
