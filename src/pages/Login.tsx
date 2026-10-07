import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Eye, EyeOff, Loader2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  const navigate = useNavigate();
  const { login } = useAuth();

  const { register, handleSubmit, setValue, formState: { errors } } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      // Simulate API call for login
      const user = await api.getCurrentUser();
      login(user);
      navigate('/');
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTestUser = () => {
    setValue('email', 'alex@state.edu');
    setValue('password', 'password123');
  };

  return (
    <div className="bg-surface rounded-3xl shadow-xl p-8 w-full border border-border">
      <h2 className="text-2xl font-bold text-text mb-6 text-center">Welcome back</h2>
      
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            Email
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
        </div>

        {/* Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1">
            Password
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

        <div className="flex justify-end">
          <Link to="#" className="text-xs font-medium text-text-muted hover:text-primary-600">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-black text-white font-semibold rounded-xl py-3.5 flex items-center justify-center hover:bg-gray-800 transition-colors disabled:opacity-50 mt-2"
        >
          {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Log In'}
        </button>
      </form>

      {/* Dev helper */}
      <div className="mt-4 pt-4 border-t border-border flex justify-center">
        <button 
          onClick={loadTestUser}
          className="text-xs text-primary-600 font-medium py-1 px-3 bg-primary-50 rounded-full hover:bg-primary-100 transition-colors"
        >
          Auto-fill Test User
        </button>
      </div>

      <div className="mt-6 text-center text-sm">
        <span className="text-text-muted">Don't have an account? </span>
        <Link to="/signup" className="font-semibold text-primary-600 hover:text-primary-700">
          Sign up
        </Link>
      </div>
    </div>
  );
};

export default Login;
