import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, Car } from 'lucide-react';
import { api } from '../api';
import type { Ride } from '../types';
import { RideCard } from '../components/RideCard';
import { RideSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import clsx from 'clsx';

export const PassengerHome = () => {
  const navigate = useNavigate();
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'today' | 'tomorrow' | 'soon'>('today');

  useEffect(() => {
    let mounted = true;
    const fetchRides = async () => {
      setLoading(true);
      try {
        const data = await api.getAvailableRides();
        if (mounted) setRides(data);
      } catch (error) {
        console.error(error);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchRides();
    return () => { mounted = false; };
  }, []);

  const handleRequest = (rideId: string) => {
    // In a real app, this would open a confirmation modal. For now, just toast.
    alert(`Request sent for ride ${rideId}! Driver will be notified.`);
  };

  return (
    <div className="flex flex-col gap-6 px-4 pb-24">
      {/* Fake Search Card */}
      <div 
        onClick={() => navigate('/search')}
        className="bg-surface rounded-2xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-border cursor-text"
      >
        <h3 className="text-lg font-bold text-text mb-4">Where are you going?</h3>
        
        <div className="relative flex flex-col gap-3">
          {/* Connecting line */}
          <div className="absolute left-[11px] top-[20px] bottom-[20px] w-0.5 bg-surface-2" />
          
          <div className="relative flex items-center gap-3">
            <div className="w-6 h-6 rounded-full bg-surface-2 flex items-center justify-center z-10 border border-border">
              <MapPin className="w-3.5 h-3.5 text-text-muted" />
            </div>
            <div className="flex-1 h-12 bg-surface-2 rounded-xl px-4 flex items-center text-text-muted font-medium">
              UCLA Campus
            </div>
          </div>
          
          <div className="relative flex items-center gap-3">
            <div className="w-6 h-6 rounded-full bg-primary-50 flex items-center justify-center z-10 border border-primary-100">
              <Search className="w-3.5 h-3.5 text-primary-600" />
            </div>
            <div className="flex-1 h-12 bg-surface-2 rounded-xl px-4 flex items-center text-text-muted font-medium border border-transparent focus-within:border-primary-500 transition-colors">
              Search drop-off area...
            </div>
          </div>
        </div>
      </div>

      {/* Rides Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-text">Rides going your way</h3>
        </div>
        
        {/* Filter Chips */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-hide">
          {['today', 'tomorrow', 'soon'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f as any)}
              className={clsx(
                "px-4 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors",
                filter === f 
                  ? "bg-gray-900 text-white" 
                  : "bg-surface-2 text-gray-600 hover:bg-gray-200"
              )}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-4">
          {loading ? (
            <>
              <RideSkeleton />
              <RideSkeleton />
            </>
          ) : rides.length > 0 ? (
            rides.map(ride => (
              <RideCard 
                key={ride.id} 
                ride={ride} 
                mode="passenger" 
                onRequest={handleRequest} 
              />
            ))
          ) : (
            <EmptyState 
              icon={<Car className="w-8 h-8" />}
              title="No rides available"
              description="There are no rides heading this way right now. Check back later!"
            />
          )}
        </div>
      </div>
    </div>
  );
};
