import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { Key, ShieldCheck, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { OTP_LENGTH, DEV_OTP_CODE } from '../config/otp';
import type { User } from '../types';

type Phase = 'idle' | 'verifying' | 'success' | 'error' | 'locked';

const DIR_X = [0, 1, 0, -1];
const DIR_Y = [-1, 0, 1, 0];
const OFFSETS_X = [-90, -30, 30, 90];

const VerifyEmail = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  
  // State from Signup
  const email = location.state?.email as string;
  const pendingUser = location.state?.pendingUser as User;

  const [code, setCode] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [phase, setPhase] = useState<Phase>('idle');
  const [attempts, setAttempts] = useState(0);
  const [countdown, setCountdown] = useState(40);
  const [lockCountdown, setLockCountdown] = useState(0);
  
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Resend Countdown
  useEffect(() => {
    if (countdown > 0 && phase !== 'success') {
      const timer = setInterval(() => setCountdown(c => c - 1), 1000);
      return () => clearInterval(timer);
    }
  }, [countdown, phase]);

  // Lock Countdown
  useEffect(() => {
    if (lockCountdown > 0) {
      const timer = setInterval(() => setLockCountdown(c => c - 1), 1000);
      return () => clearInterval(timer);
    } else if (lockCountdown === 0 && phase === 'locked') {
      setPhase('idle');
      setAttempts(0);
    }
  }, [lockCountdown, phase]);

  // Prevent direct access without state
  if (!email || !pendingUser) {
    return <Navigate to="/signup" replace />;
  }

  const focusNext = (index: number) => {
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const focusPrev = (index: number) => {
    if (index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleChange = (index: number, value: string) => {
    if (phase !== 'idle' && phase !== 'error') return;
    
    // Only digits allowed
    if (!/^[0-9]*$/.test(value)) return;

    // Grab the last char typed in case they type multiple fast
    const digit = value.slice(-1);
    const newCode = [...code];
    newCode[index] = digit;
    setCode(newCode);

    if (digit !== '') {
      focusNext(index);
      // Auto-submit if all filled
      if (newCode.every(d => d !== '') && index === OTP_LENGTH - 1) {
        handleVerify(newCode.join(''));
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (phase !== 'idle' && phase !== 'error') {
      e.preventDefault();
      return;
    }

    if (e.key === 'Backspace') {
      if (code[index] === '') {
        focusPrev(index);
      } else {
        const newCode = [...code];
        newCode[index] = '';
        setCode(newCode);
      }
    } else if (e.key === 'ArrowLeft') {
      focusPrev(index);
    } else if (e.key === 'ArrowRight') {
      focusNext(index);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (phase !== 'idle' && phase !== 'error') return;

    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;

    const newCode = [...code];
    for (let i = 0; i < pasted.length; i++) {
      newCode[i] = pasted[i];
    }
    setCode(newCode);
    
    const focusIndex = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIndex]?.focus();

    if (newCode.every(d => d !== '')) {
      handleVerify(newCode.join(''));
    }
  };

  const handleVerify = async (fullCode: string) => {
    if (fullCode.length < OTP_LENGTH || phase === 'locked') return;
    
    setPhase('verifying');
    
    try {
      // Force wait for animation cycle + api call
      await Promise.all([
        api.verifyEmailOtp(email, fullCode),
        new Promise(resolve => setTimeout(resolve, 3000)) // Full sequence time
      ]);

      // Success Path
      setPhase('success');
      setTimeout(() => {
        login(pendingUser);
        navigate('/');
      }, 1500);

    } catch (_err) {
      // Error Path
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      
      if (newAttempts >= 5) {
        setPhase('locked');
        setLockCountdown(30);
      } else {
        setPhase('error');
        setCode(Array(OTP_LENGTH).fill(''));
        setTimeout(() => {
          setPhase('idle');
          inputRefs.current[0]?.focus();
        }, 400); // Error shake time
      }
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    await api.resendEmailOtp(email);
    setCountdown(40);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Mask email
  const maskedEmail = email ? email.replace(/^(.{1})(.*)(@.*)$/, (_, first, middle, domain) => {
    return `${first}${middle.replace(/./g, '*')}*${domain}`;
  }) : '';

  const isComplete = code.every(d => d !== '');

  return (
    <div className="min-h-screen bg-glassy-dark flex flex-col items-center justify-center p-4 overflow-hidden" aria-live="assertive">
      
      {/* Dev Hint */}
      {import.meta.env.DEV && (
        <div className="absolute top-4 bg-yellow-500 text-black px-4 py-2 rounded-lg text-xs font-bold shadow-lg z-50">
          DEV HINT: OTP is {DEV_OTP_CODE}
        </div>
      )}

      {/* Main Glass Card */}
      <div 
        className={clsx(
          "glass-card w-full max-w-[380px] p-8 flex flex-col items-center relative transition-all duration-500",
          phase === 'success' ? 'glass-card-glow-success' : 'glass-card-glow',
          phase === 'error' && 'animate-error-shake'
        )}
      >
        {/* Top Badge */}
        <div className="h-12 w-12 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-center mb-6 shadow-inner">
          {phase === 'success' ? (
            <ShieldCheck className="h-6 w-6 text-emerald-500" />
          ) : (
            <Key className="h-6 w-6 text-[#F2B31B]" />
          )}
        </div>

        {/* Text Headers */}
        <h1 className="text-2xl font-bold text-white mb-2 text-center">
          {phase === 'success' ? (
            <>Verified <span className="text-emerald-400">Successfully</span></>
          ) : (
            <>Verify <span className="text-[#F2B31B]">OTP</span></>
          )}
        </h1>
        
        <div className="text-sm text-gray-400 text-center mb-8 px-2 leading-relaxed">
          {phase === 'success' ? (
            <p>Your security verification code has been confirmed.</p>
          ) : phase === 'locked' ? (
            <p className="text-red-400">Too many failed attempts. Try again in {lockCountdown}s.</p>
          ) : (
            <>
              <p>Enter the {OTP_LENGTH}-digit security code sent to your email</p>
              <p className="text-gray-300 font-medium mt-1">{maskedEmail}</p>
            </>
          )}
        </div>

        {/* OTP Inputs Container */}
        <div className={clsx(
          "relative w-full flex justify-center mb-8 min-h-[80px] otp-stage",
          phase === 'verifying' && 'is-verifying',
          phase === 'success' && 'is-success'
        )}>
          
          {phase !== 'success' && (
            <div className="otp-orbit-wrapper">
              {code.map((digit, idx) => (
                <input
                  key={idx}
                  ref={el => { inputRefs.current[idx] = el; }}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  value={digit}
                  disabled={phase !== 'idle' && phase !== 'error'}
                  onChange={e => handleChange(idx, e.target.value)}
                  onKeyDown={e => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  style={{ 
                    '--offset-x': `${OFFSETS_X[idx]}px`,
                    '--dir-x': DIR_X[idx],
                    '--dir-y': DIR_Y[idx]
                  } as React.CSSProperties}
                  className={clsx(
                    "otp-box text-center text-2xl font-bold rounded-2xl transition-colors duration-300",
                    "bg-[#141414] text-white focus:outline-none",
                    "border border-white/10",
                    (phase === 'verifying') && 'pointer-events-none',
                    phase === 'error' && 'border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.2)]',
                    phase === 'idle' && digit !== '' && 'border-[#F2B31B]/70 shadow-[0_0_15px_rgba(242,179,27,0.2)]',
                    phase === 'idle' && digit === '' && 'focus:border-[#F2B31B] focus:shadow-[0_0_15px_rgba(242,179,27,0.3)]'
                  )}
                  aria-label={`Digit ${idx + 1}`}
                />
              ))}
            </div>
          )}

          {/* The Single Box and Green Ring for success transition */}
          {(phase === 'verifying' || phase === 'success') && (
            <>
              <div className="single-box">
                {phase === 'success' && (
                  <svg className="w-6 h-6 text-emerald-400 animate-check" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </div>
              <div className="green-ring" />
            </>
          )}
        </div>

        {/* Resend Logic */}
        {phase !== 'success' && (
          <div className="text-sm text-center mb-8">
            <span className="text-gray-500">Didn't receive the code? </span>
            {countdown > 0 ? (
              <span className="text-[#F2B31B] font-mono tabular-nums">
                Resend in {formatTime(countdown)}
              </span>
            ) : (
              <button 
                onClick={handleResend}
                disabled={phase !== 'idle'}
                className="text-[#F2B31B] font-semibold hover:text-white transition-colors disabled:opacity-50"
              >
                Resend
              </button>
            )}
          </div>
        )}

        {/* Submit Button */}
        <button
          onClick={() => handleVerify(code.join(''))}
          disabled={!isComplete || (phase !== 'idle' && phase !== 'error')}
          className={clsx(
            "w-full rounded-xl py-4 font-semibold text-sm flex items-center justify-center transition-all duration-300",
            phase === 'success' 
              ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-[0_4px_20px_rgba(16,185,129,0.3)]' 
              : 'bg-gradient-to-r from-[#C9A227] to-[#A8841A] text-black shadow-[0_4px_20px_rgba(242,179,27,0.2)]',
            (!isComplete || (phase !== 'idle' && phase !== 'error')) && phase !== 'success' && 'opacity-50 cursor-not-allowed grayscale-[0.5]'
          )}
        >
          {phase === 'verifying' ? (
            <><Loader2 className="animate-spin h-5 w-5 mr-2" /> Verifying Code...</>
          ) : phase === 'success' ? (
            <><ShieldCheck className="h-5 w-5 mr-2" /> Verified & Secured</>
          ) : (
            <>Verify & Proceed <span className="ml-2">→</span></>
          )}
        </button>

      </div>

      {import.meta.env.DEV && (
        <p className="mt-4 text-xs text-neutral-400 font-mono text-center">
          Dev hint: Code is 1234
        </p>
      )}
    </div>
  );
};

export default VerifyEmail;
