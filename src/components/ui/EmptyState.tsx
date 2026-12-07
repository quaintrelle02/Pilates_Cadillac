import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { BotanicalCorner } from './WellnessMotifs';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-blush-300/80 bg-gradient-to-b from-white via-blush-50/40 to-sage-50/50 px-6 py-12 text-center dark:border-slate-700 dark:from-slate-900 dark:to-slate-900/70">
      <BotanicalCorner position="top-right" className="absolute -right-4 -top-4 h-28 w-40 opacity-50" />
      <BotanicalCorner position="bottom-left" className="absolute -bottom-4 -left-4 h-28 w-40 opacity-45" />
      <div className="relative mb-3 rounded-full border border-blush-200 bg-blush-50 p-3 text-sage-700 dark:border-sage-800 dark:bg-sage-900/40 dark:text-sage-300">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="relative text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="relative mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">{description}</p>
      {action && <div className="relative mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
