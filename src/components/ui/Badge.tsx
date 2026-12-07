import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'success' | 'info' | 'warning' | 'danger';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  success: 'bg-sage-100 text-sage-800 border border-sage-200/80 dark:bg-sage-900/40 dark:text-sage-200 dark:border-sage-800',
  info: 'bg-blush-100 text-blush-800 border border-blush-200/80 dark:bg-blush-900/40 dark:text-blush-200 dark:border-blush-800',
  warning: 'bg-amber-50 text-amber-800 border border-amber-200/80 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-800',
  danger: 'bg-rose-100 text-rose-800 border border-rose-200/80 dark:bg-rose-900/40 dark:text-rose-200 dark:border-rose-800',
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
