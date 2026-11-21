import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Eye, EyeOff, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { api, createAccount } from '../api';
import { ACADEMIC_SUFFIXES, deriveUniversityDomain } from '../config/app';
import type { User } from '../types';
import { Button } from '../components/Button';

const signupSchema = z
  .object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export const Signup = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onBlur',
  });

  const emailValue = watch('email') || '';
  const isDev = Boolean(import.meta.env.DEV);

  const isAcademic = emailValue.includes('@') &&
    ACADEMIC_SUFFIXES.some((suffix) => emailValue.toLowerCase().trim().endsWith(suffix));

  const derivedDomain = emailValue.includes('@') ? deriveUniversityDomain(emailValue) : '';

  const isInvalidUniversityEmail =
    !isDev && emailValue.includes('@') && !isAcademic && !errors.email;

  const isDevBypass =
    isDev && emailValue.includes('@') && !isAcademic && !errors.email;

  const onSubmit = async (data: SignupFormValues) => {
    if (!isDev && !isAcademic) {
      setSubmitError('Please use your university email.');
      return;
    }

    setIsLoading(true);
    setSubmitError(null);

    try {
      await api.sendEmailOtp(data.email);

      const domain = derivedDomain || data.email.split('@')[1]?.toLowerCase().trim() || '';

      const newUser: User = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        universityDomain: domain,
        createdAt: new Date().toISOString(),
        rating: null,
      };

      // Store account so it is saved in storage
      createAccount(newUser);

      navigate('/verify-email', {
        state: { email: data.email, pendingUser: newUser },
      });
    } catch (error) {
      console.error(error);
      setSubmitError('Failed to send verification code. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-surface text-text rounded-3xl shadow-xl p-8 w-full border border-border animate-auth-card-enter">
      <h2 className="text-2xl font-bold text-text text-center">Create your account</h2>
      <p className="text-sm text-text-muted text-center mt-1 mb-6">Sign up to get started</p>

      {submitError && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Full Name */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            {...register('name')}
            type="text"
            id="signup-name-input"
            className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all placeholder:text-text-muted/60"
            placeholder="John Doe"
          />
          {errors.name && (
            <p className="mt-1 text-xs text-red-500 animate-pulse">
              {errors.name.message}
            </p>
          )}
        </div>

        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            University Email <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Mail className="h-5 w-5 text-text-muted" />
            </div>
            <input
              {...register('email')}
              type="email"
              id="signup-email-input"
              className="w-full bg-surface-2 border border-border text-text rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all placeholder:text-text-muted/60"
              placeholder="you@university.edu"
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>
          )}

          {/* Academic Suffix Detection / Hints */}
          {!errors.email && isAcademic && derivedDomain && (
            <div className="mt-2 flex items-center text-xs text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800/40 p-2 rounded-lg">
              <CheckCircle className="h-4 w-4 mr-1.5 flex-shrink-0" />
              <span>
                Verified university domain: <span className="font-semibold">{derivedDomain}</span>
              </span>
            </div>
          )}

          {isDevBypass && (
            <div className="mt-2 flex items-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 p-2 rounded-lg">
              <span>Dev: any email works</span>
            </div>
          )}

          {isInvalidUniversityEmail && (
            <div className="mt-2 flex items-center text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 p-2 rounded-lg">
              <AlertCircle className="h-4 w-4 mr-1.5 flex-shrink-0" />
              <span>Please use your university email</span>
            </div>
          )}
        </div>

        {/* Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              id="signup-password-input"
              className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all placeholder:text-text-muted/60"
              placeholder="••••••••"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center cursor-pointer"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5 text-text-muted hover:text-text transition-colors" />
              ) : (
                <Eye className="h-5 w-5 text-text-muted hover:text-text transition-colors" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>
          )}
        </div>

        {/* Confirm Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              {...register('confirmPassword')}
              type={showConfirmPassword ? 'text' : 'password'}
              id="signup-confirm-password-input"
              className="w-full bg-surface-2 border border-border text-text rounded-xl px-4 py-3 pr-10 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all placeholder:text-text-muted/60"
              placeholder="••••••••"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center cursor-pointer"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              {showConfirmPassword ? (
                <EyeOff className="h-5 w-5 text-text-muted hover:text-text transition-colors" />
              ) : (
                <Eye className="h-5 w-5 text-text-muted hover:text-text transition-colors" />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-red-500">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          id="signup-submit-btn"
          variant="primary"
          fullWidth
          size="lg"
          disabled={Boolean(isInvalidUniversityEmail)}
          isLoading={isLoading}
          className="mt-3"
        >
          Sign up
        </Button>
      </form>

      <div className="mt-6 text-center text-sm">
        <span className="text-text-muted">Already have an account? </span>
        <Link
          to="/login"
          className="font-semibold text-primary-600 hover:text-primary-700 transition-colors"
        >
          Log in
        </Link>
      </div>
    </div>
  );
};

export default Signup;
