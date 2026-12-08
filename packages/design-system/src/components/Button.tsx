import * as React from 'react';
import { cn } from '../utils/cn.js';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--cl-primary)] text-[var(--cl-primary-fg)] hover:bg-[var(--cl-primary-hover)] border border-transparent',
  secondary:
    'bg-[var(--cl-surface-muted)] text-[var(--cl-text)] hover:opacity-90 border border-[var(--cl-border)]',
  outline:
    'bg-transparent text-[var(--cl-text)] hover:bg-[var(--cl-surface-muted)] border border-[var(--cl-border)]',
  ghost:
    'bg-transparent text-[var(--cl-text)] hover:bg-[var(--cl-surface-muted)] border border-transparent',
  danger: 'bg-[var(--cl-urgent)] text-white hover:opacity-90 border border-transparent',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-md',
  md: 'h-10 px-4 text-sm rounded-md',
  lg: 'h-11 px-5 text-base rounded-lg',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      className,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled || isLoading);
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        className={cn(
          'cl-focusable inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {isLoading ? <span aria-hidden="true">...</span> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';
