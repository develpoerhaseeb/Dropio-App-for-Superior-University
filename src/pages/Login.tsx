import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { findAccountByEmail } from '../api';
import { Button } from '../components/Button';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const navigate = useNavigate();
  const { login } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    setLoginError(null);
    try {
      const account = findAccountByEmail(data.email);
      if (!account) {
        setLoginError('No account found with this email. Please sign up first.');
        return;
      }

      login(account);
      navigate('/');
    } catch (error) {
      console.error(error);
      setLoginError('An error occurred during login. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-surface text-text rounded-3xl shadow-xl p-8 w-full border border-border animate-auth-card-enter">
      <h2 className="text-2xl font-bold text-text text-center">Welcome back</h2>
      <p className="text-sm text-text-muted text-center mt-1 mb-6">Log in to continue</p>

      {loginError && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loginError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Mail className="h-5 w-5 text-text-muted" />
            </div>
            <input
              {...register('email')}
              type="email"
              id="login-email-input"
              className="w-full bg-surface-2 border border-border text-text rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all placeholder:text-text-muted/60"
              placeholder="you@university.edu"
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>
          )}
        </div>

        {/* Password */}
        <div>
          <label className="block text-xs font-medium text-text mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              id="login-password-input"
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

        <div className="flex justify-end">
          <Link
            to="#"
            className="text-xs font-medium text-text-muted hover:text-primary-600 transition-colors"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          id="login-submit-btn"
          variant="primary"
          fullWidth
          size="lg"
          isLoading={isLoading}
          className="mt-2"
        >
          Log in
        </Button>
      </form>

      <div className="mt-6 text-center text-sm">
        <span className="text-text-muted">Don't have an account? </span>
        <Link
          to="/signup"
          className="font-semibold text-primary-600 hover:text-primary-700 transition-colors"
        >
          Sign up
        </Link>
      </div>
    </div>
  );
};

export default Login;
