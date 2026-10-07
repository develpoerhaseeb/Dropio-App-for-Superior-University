import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users, DollarSign, Activity } from 'lucide-react';
import { api } from '../api';
import type { Ride, RideRequest, User } from '../types';
import { useAuth } from '../context/AuthContext';
import { RideCard } from '../components/RideCard';
import { RequestCard } from '../components/RequestCard';
import { StatCard } from '../components/StatCard';
import { RequestSkeleton, RideSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';

export const RiderHome = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [rides, setRides] = useState<Ride[]>([]);
  const [requests, setRequests] = useState<(RideRequest & { passenger: User; ride: Ride })[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchData = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const [fetchedRides, fetchedReqs] = await Promise.all([
          api.getMyRides(user.id),
          api.getPendingRequests(user.id)
        ]);
        if (mounted) {
          setRides(fetchedRides);
          setRequests(fetchedReqs);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchData();
    return () => { mounted = false; };
  }, [user]);

  const handleAccept = async (reqId: string) => {
    setProcessingId(reqId);
    try {
      await api.acceptRequest(reqId);
      setRequests(prev => prev.filter(r => r.id !== reqId));
    } catch (e) {
      alert("Failed to accept");
    }
    setProcessingId(null);
  };

  const handleReject = async (reqId: string) => {
    setProcessingId(reqId);
    try {
      await api.rejectRequest(reqId);
      setRequests(prev => prev.filter(r => r.id !== reqId));
    } catch (e) {
      alert("Failed to reject");
    }
    setProcessingId(null);
  };

  return (
    <div className="flex flex-col gap-8 px-4 pb-24">
      {/* Post a Ride CTA */}
      <button 
        onClick={() => navigate('/post')}
        className="w-full bg-gradient-to-r from-primary-500 to-primary-600 rounded-2xl p-6 text-left shadow-[0_8px_20px_rgba(242,179,27,0.25)] relative overflow-hidden group active:scale-[0.98] transition-transform"
      >
        <div className="relative z-10">
          <h3 className="text-xl font-bold text-white mb-2">Heading home?</h3>
          <p className="text-primary-50 font-medium mb-6">Post your route and split the gas.</p>
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md px-4 py-2 rounded-xl text-white font-semibold group-hover:bg-white/30 transition-colors">
            <Plus className="w-5 h-5" /> Post a Ride
          </div>
        </div>
        <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
      </button>

      {/* Stats Row */}
      <div>
        <h3 className="text-sm font-bold text-text-muted uppercase tracking-wider mb-3">Your Impact</h3>
        <div className="grid grid-cols-2 gap-4">
          <StatCard label="Seats Filled" value="12" icon={<Users />} />
          <StatCard label="Earned" value="$48.50" icon={<DollarSign />} />
        </div>
      </div>

      {/* Pending Requests */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-text">Requests waiting</h3>
          {requests.length > 0 && (
            <span className="bg-red-100 text-red-600 text-xs font-bold px-2 py-0.5 rounded-full">
              {requests.length} new
            </span>
          )}
        </div>
        
        <div className="flex flex-col gap-4">
          {loading ? (
            <RequestSkeleton />
          ) : requests.length > 0 ? (
            requests.map(req => (
              <RequestCard 
                key={req.id} 
                request={req} 
                onAccept={handleAccept} 
                onReject={handleReject} 
                isProcessing={processingId === req.id}
              />
            ))
          ) : (
            <EmptyState 
              icon={<Activity className="w-8 h-8" />}
              title="No pending requests"
              description="When someone requests a seat on your ride, it will appear here."
            />
          )}
        </div>
      </div>

      {/* Upcoming Rides */}
      <div>
        <h3 className="text-lg font-bold text-gray-900 mb-4">Your upcoming rides</h3>
        <div className="flex flex-col gap-4">
          {loading ? (
            <RideSkeleton />
          ) : rides.length > 0 ? (
            rides.map(ride => (
              <RideCard key={ride.id} ride={ride} mode="rider" />
            ))
          ) : (
            <EmptyState 
              icon={<Plus className="w-8 h-8" />}
              title="No rides posted"
              description="You don't have any upcoming rides. Post one now!"
            />
          )}
        </div>
      </div>
    </div>
  );
};
