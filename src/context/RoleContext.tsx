import React, { createContext, useContext, useState, useEffect } from 'react';

export type Role = 'passenger' | 'rider';

interface RoleContextType {
  role: Role;
  setRole: (role: Role) => void;
  toggleRole: () => void;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export const RoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRoleState] = useState<Role>(() => {
    const saved = localStorage.getItem('campus-rides-role');
    return (saved as Role) || 'passenger';
  });

  const setRole = (newRole: Role) => {
    setRoleState(newRole);
    localStorage.setItem('campus-rides-role', newRole);
  };

  const toggleRole = () => {
    setRole(role === 'passenger' ? 'rider' : 'passenger');
  };

  return (
    <RoleContext.Provider value={{ role, setRole, toggleRole }}>
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = () => {
  const context = useContext(RoleContext);
  if (context === undefined) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};
