import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'border-2 border-[#000000] bg-[#000000] text-[#FFFFFF] hover:bg-[#FF3000] hover:text-[#000000] active:bg-[#FFFFFF] active:text-[#000000]',
  secondary:
    'border-2 border-[#000000] bg-[#F2F2F2] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]',
  outline:
    'border-2 border-[#000000] bg-[#FFFFFF] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]',
  ghost:
    'border-2 border-transparent bg-transparent text-[#000000] hover:border-[#000000] hover:bg-[#F2F2F2]',
  danger:
    'border-2 border-[#000000] bg-[#FF3000] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 py-2 text-xs tracking-[0.12em]',
  md: 'min-h-11 px-5 py-2.5 text-xs tracking-[0.14em]',
  lg: 'min-h-12 px-7 py-3 text-sm tracking-[0.14em]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      leftIcon,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(
          'cl-focusable cl-mechanical inline-flex cursor-pointer items-center justify-center gap-2 rounded-none font-bold uppercase select-none',
          'disabled:cursor-not-allowed disabled:opacity-45',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {isLoading ? (
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 border-2 border-current bg-transparent"
          />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
      </button>
    );
  },
);

Button.displayName = 'Button';
