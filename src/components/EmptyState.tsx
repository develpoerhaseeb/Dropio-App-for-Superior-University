import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description }) => {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-16 h-16 bg-surface-2 rounded-2xl flex items-center justify-center text-text-muted mb-4 shadow-sm border border-border">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-text mb-2">{title}</h3>
      <p className="text-sm text-text-muted max-w-[250px] mx-auto leading-relaxed">
        {description}
      </p>
    </div>
  );
};
