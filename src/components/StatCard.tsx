import React from 'react';

interface StatCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, icon }) => {
  return (
    <div className="bg-surface p-4 rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.04)] border border-border flex items-center gap-4">
      <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center text-primary-600">
        {icon}
      </div>
      <div>
        <p className="text-xs text-text-muted font-medium uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-text leading-tight">{value}</p>
      </div>
    </div>
  );
};
