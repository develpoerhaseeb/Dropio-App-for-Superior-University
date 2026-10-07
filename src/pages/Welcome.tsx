import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, PiggyBank, GraduationCap, ChevronRight } from 'lucide-react';

const Welcome = () => {
  const [currentSlide, setCurrentSlide] = useState(0);

  const slides = [
    {
      icon: <Car className="h-16 w-16 text-primary-500 mb-6 mx-auto" />,
      title: "Share Your Ride Home",
      desc: "Post your route or find someone heading your way."
    },
    {
      icon: <PiggyBank className="h-16 w-16 text-primary-500 mb-6 mx-auto" />,
      title: "Split the Fuel Cost",
      desc: "Travel cheaply. No surge pricing, just fair sharing."
    },
    {
      icon: <GraduationCap className="h-16 w-16 text-primary-500 mb-6 mx-auto" />,
      title: "Students Only",
      desc: "Verified university emails keep our community safe."
    }
  ];

  const nextSlide = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  return (
    <div className="bg-white rounded-3xl shadow-xl p-8 w-full border border-gray-100 flex flex-col min-h-[400px]">
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="transition-all duration-500 ease-in-out transform">
          {slides[currentSlide].icon}
          <h2 className="text-2xl font-bold text-gray-900 mb-3">{slides[currentSlide].title}</h2>
          <p className="text-gray-500 text-sm max-w-[250px] mx-auto leading-relaxed">
            {slides[currentSlide].desc}
          </p>
        </div>
      </div>

      {/* Pagination Dots */}
      <div className="flex justify-center space-x-2 my-8">
        {slides.map((_, idx) => (
          <div
            key={idx}
            className={`h-2 rounded-full transition-all duration-300 ${
              idx === currentSlide ? 'w-6 bg-primary-600' : 'w-2 bg-gray-200'
            }`}
          />
        ))}
      </div>

      <div className="space-y-3">
        {currentSlide < slides.length - 1 ? (
          <button
            onClick={nextSlide}
            className="w-full bg-black text-white font-semibold rounded-xl py-3.5 flex items-center justify-center hover:bg-gray-800 transition-colors"
          >
            Next <ChevronRight className="ml-1 h-5 w-5" />
          </button>
        ) : (
          <Link
            to="/signup"
            className="w-full bg-black text-white font-semibold rounded-xl py-3.5 flex items-center justify-center hover:bg-gray-800 transition-colors"
          >
            Get Started
          </Link>
        )}
        <Link
          to="/login"
          className="w-full bg-white text-gray-900 border border-gray-200 font-semibold rounded-xl py-3.5 flex items-center justify-center hover:bg-gray-50 transition-colors"
        >
          I already have an account
        </Link>
      </div>
    </div>
  );
};

export default Welcome;
