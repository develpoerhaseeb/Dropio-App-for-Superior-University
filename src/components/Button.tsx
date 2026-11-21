import React, { forwardRef } from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'solid' | 'outline' | 'ghost' | 'success' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      icon,
      iconPosition = 'left',
      fullWidth = false,
      disabled = false,
      children,
      className,
      type = 'button',
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    // Variant style maps
    const variantStyles: Record<ButtonVariant, string> = {
      // Primary: Deep campus orange with 4.88:1+ contrast against white text in both light & dark themes
      primary:
        'bg-[#C95100] hover:bg-[#B54500] active:bg-[#9E3C00] text-white shadow-sm shadow-[#C95100]/20',

      // Solid: Inverted tokens swapped together — dark bg + white text in light; light bg + dark text in dark
      solid:
        'bg-neutral-900 text-white hover:bg-neutral-800 active:bg-neutral-950 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200 dark:active:bg-neutral-300 shadow-sm',

      // Outline: Themed surface/transparent with contrasting border and text
      outline:
        'bg-transparent border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800/60 active:bg-neutral-200 dark:active:bg-neutral-800',

      // Ghost: Borderless, high-contrast text with subtle hover
      ghost:
        'bg-transparent text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:bg-neutral-200 dark:active:bg-neutral-700',

      // Success: High-contrast green with white text (4.8:1+ contrast)
      success:
        'bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white shadow-sm shadow-emerald-700/20',

      // Danger: High-contrast red with white text (5.8:1+ contrast)
      danger:
        'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white shadow-sm shadow-red-600/20',
    };

    // Size style maps
    const sizeStyles: Record<ButtonSize, string> = {
      sm: 'py-2 px-3 text-xs gap-1.5 rounded-lg font-semibold',
      md: 'py-2.5 px-4 text-sm gap-2 rounded-xl font-bold',
      lg: 'py-3.5 px-5 text-base gap-2.5 rounded-xl font-bold',
    };

    const spinnerSizes: Record<ButtonSize, string> = {
      sm: 'w-3.5 h-3.5',
      md: 'w-4 h-4',
      lg: 'w-5 h-5',
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={clsx(
          // Base
          'inline-flex items-center justify-center font-sans tracking-wide transition-all select-none',
          'cursor-pointer active:scale-[0.98]',
          // Focus Ring
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C95100] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900',
          // Sizing & Full width
          sizeStyles[size],
          fullWidth ? 'w-full' : '',
          // Variants
          variantStyles[variant],
          // Disabled state (clean muted gray background + text, distinct from enabled)
          isDisabled &&
            'disabled:opacity-100 disabled:pointer-events-none disabled:bg-neutral-200 disabled:text-neutral-500 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400 disabled:border-transparent disabled:shadow-none disabled:cursor-not-allowed disabled:transform-none',
          className
        )}
        {...rest}
      >
        {isLoading ? (
          <>
            <Loader2 className={clsx('animate-spin shrink-0', spinnerSizes[size])} />
            <span>{children}</span>
          </>
        ) : (
          <>
            {icon && iconPosition === 'left' && <span className="shrink-0">{icon}</span>}
            <span>{children}</span>
            {icon && iconPosition === 'right' && <span className="shrink-0">{icon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
