import React from 'react';
import { HomeHeader } from '../components/HomeHeader';
import { RoleToggle } from '../components/RoleToggle';
import { useRole } from '../context/RoleContext';
import { PassengerHome } from './PassengerHome';
import { RiderHome } from './RiderHome';

const Home = () => {
  const { role } = useRole();

  return (
    <div className="flex flex-col h-full bg-bg pt-safe">
      <HomeHeader />
      <RoleToggle />
      
      <div className="flex-1 overflow-y-auto">
        {role === 'passenger' ? <PassengerHome /> : <RiderHome />}
      </div>
    </div>
  );
};

export default Home;
