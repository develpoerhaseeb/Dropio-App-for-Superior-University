import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, PiggyBank, GraduationCap, ChevronRight } from 'lucide-react';
import { Button } from '../components/Button';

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

  const navigate = useNavigate();

  return (
    <div className="bg-surface text-text rounded-3xl shadow-xl p-8 w-full border border-border flex flex-col min-h-[400px] animate-auth-card-enter">
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="transition-all duration-500 ease-in-out transform">
          {slides[currentSlide].icon}
          <h2 className="text-2xl font-bold text-text mb-3">{slides[currentSlide].title}</h2>
          <p className="text-text-muted text-sm max-w-[250px] mx-auto leading-relaxed">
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
          <Button
            variant="primary"
            fullWidth
            size="lg"
            onClick={nextSlide}
            icon={<ChevronRight className="ml-1 h-5 w-5" />}
            iconPosition="right"
          >
            Next
          </Button>
        ) : (
          <Button
            variant="primary"
            fullWidth
            size="lg"
            onClick={() => navigate('/signup')}
          >
            Get Started
          </Button>
        )}
        <Button
          variant="outline"
          fullWidth
          size="lg"
          onClick={() => navigate('/login')}
        >
          I already have an account
        </Button>
      </div>
    </div>
  );
};

export default Welcome;
