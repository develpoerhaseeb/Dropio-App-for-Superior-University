import React from 'react';

export const RideSkeleton = () => {
  return (
    <div className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border flex flex-col gap-4 animate-pulse">
      <div className="flex justify-between">
        <div className="flex flex-col gap-2">
          <div className="w-24 h-5 bg-border rounded-md" />
          <div className="w-16 h-4 bg-surface-2 rounded-md" />
        </div>
        <div className="flex flex-col gap-2 items-end">
          <div className="w-12 h-6 bg-border rounded-md" />
          <div className="w-16 h-3 bg-surface-2 rounded-md" />
        </div>
      </div>
      
      <div className="flex gap-4">
        <div className="flex flex-col items-center justify-between py-1">
          <div className="w-2 h-2 rounded-full bg-border" />
          <div className="w-0.5 h-6 bg-surface-2" />
          <div className="w-2 h-2 rounded-full bg-border" />
        </div>
        <div className="flex-1 flex flex-col justify-between py-0.5 gap-4">
          <div className="w-3/4 h-4 bg-border rounded-sm" />
          <div className="w-full h-4 bg-border rounded-sm" />
        </div>
      </div>
    </div>
  );
};

export const RequestSkeleton = () => {
  return (
    <div className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border animate-pulse">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 bg-border rounded-full" />
        <div className="flex flex-col gap-2">
          <div className="w-24 h-4 bg-border rounded-md" />
          <div className="w-16 h-3 bg-surface-2 rounded-md" />
        </div>
      </div>
      <div className="bg-surface-2 h-16 rounded-xl mb-4" />
      <div className="flex gap-3">
        <div className="flex-1 h-10 bg-surface-2 rounded-xl" />
        <div className="flex-1 h-10 bg-border rounded-xl" />
      </div>
    </div>
  );
};
