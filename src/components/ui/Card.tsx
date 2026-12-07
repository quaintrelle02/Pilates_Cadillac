import type { ReactNode } from 'react';
import { BotanicalCorner } from './WellnessMotifs';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  floralAccent?: boolean;
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
  floralAccent = false,
}: CardProps) {
  return (
    <section
      className={`relative overflow-hidden rounded-2xl border border-blush-200/75 bg-white/95 p-5 shadow-sm shadow-blush-100/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-none ${className}`}
    >
      {floralAccent && (
        <BotanicalCorner
          position="top-right"
          className="absolute -right-4 -top-4 h-24 w-36 opacity-50"
        />
      )}
      {(title || action) && (
        <div className="relative mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className="relative">{children}</div>
    </section>
  );
}
