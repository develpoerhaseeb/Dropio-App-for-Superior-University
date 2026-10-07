import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Eye, EyeOff, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type { University } from '../types';

const signupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type SignupFormValues = z.infer<typeof signupSchema>;

const Signup = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [universities, setUniversities] = useState<University[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [matchedUniversity, setMatchedUniversity] = useState<University | null>(null);
  
  const navigate = useNavigate();

  const { register, handleSubmit, watch, formState: { errors } } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onBlur',
  });

  const emailValue = watch('email');

  useEffect(() => {
    api.getUniversities().then(setUniversities);
  }, []);

  useEffect(() => {
    if (emailValue && emailValue.includes('@')) {
      const domain = emailValue.split('@')[1].toLowerCase();
      const match = universities.find(u => u.domain === domain);
      setMatchedUniversity(match || null);
    } else {
      setMatchedUniversity(null);
    }
  }, [emailValue, universities]);

  const onSubmit = async (data: SignupFormValues) => {
    if (!matchedUniversity) return; // Prevent submission if no university matched
    
    setIsLoading(true);
    try {
      // Send OTP to email
      await api.sendEmailOtp(data.email);
      
      const newUser = {
        id: `usr${Date.now()}`,
        name: data.name,
        email: data.email,
        universityId: matchedUniversity.id,
        role: 'passenger' as const,
        rating: 5.0,
        joinedAt: new Date().toISOString(),
      };
      
      navigate('/verify-email', { state: { email: data.email, pendingUser: newUser } });
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const isEmailValidAndUnsupported = emailValue && emailValue.includes('@') && !matchedUniversity && !errors.email;

  return (
    <div className="bg-surface rounded-3xl shadow-xl p-8 w-full border border-border">
      <h2 className="text-2xl font-bold text-text mb-6 text-center">Create your account</h2>
      
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Full Name */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            {...register('name')}
            type="text"
            className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
            placeholder="John Doe"
          />
          {errors.name && <p className="mt-1 text-xs text-red-500 animate-pulse">{errors.name.message}</p>}
        </div>

        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            University Email <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Mail className="h-5 w-5 text-text-muted" />
            </div>
            <input
              {...register('email')}
              type="email"
              className="w-full bg-surface-2 border border-border text-text rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              placeholder="you@university.edu"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
          
          {/* University Domain Detection */}
          {!errors.email && matchedUniversity && (
            <div className="mt-2 flex items-center text-xs text-green-600 bg-green-50 p-2 rounded-lg">
              <CheckCircle className="h-4 w-4 mr-1.5 flex-shrink-0" />
              <span>Verified domain: <span className="font-semibold">{matchedUniversity.name}</span></span>
            </div>
          )}
          {isEmailValidAndUnsupported && (
            <div className="mt-2 flex items-center text-xs text-amber-600 bg-amber-50 p-2 rounded-lg">
              <AlertCircle className="h-4 w-4 mr-1.5 flex-shrink-0" />
              <span>University not yet supported.</span>
            </div>
          )}
        </div>

        {/* Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              placeholder="••••••••"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff className="h-5 w-5 text-text-muted hover:text-text-muted" /> : <Eye className="h-5 w-5 text-text-muted hover:text-text-muted" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
        </div>

        {/* Confirm Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              {...register('confirmPassword')}
              type={showConfirmPassword ? 'text' : 'password'}
              className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              placeholder="••••••••"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              {showConfirmPassword ? <EyeOff className="h-5 w-5 text-text-muted hover:text-text-muted" /> : <Eye className="h-5 w-5 text-text-muted hover:text-text-muted" />}
            </button>
          </div>
          {errors.confirmPassword && <p className="mt-1 text-xs text-red-500">{errors.confirmPassword.message}</p>}
        </div>

        <button
          type="submit"
          disabled={isLoading || Boolean(isEmailValidAndUnsupported)}
          className="w-full bg-black text-white font-semibold rounded-xl py-3.5 flex items-center justify-center hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
        >
          {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Sign Up'}
        </button>
      </form>

      <div className="mt-6 text-center text-sm">
        <span className="text-text-muted">Already have an account? </span>
        <Link to="/login" className="font-semibold text-primary-600 hover:text-primary-700">
          Log in
        </Link>
      </div>
    </div>
  );
};

export default Signup;
