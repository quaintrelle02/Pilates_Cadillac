import { ShieldCheck, Sparkles } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

export function DisclaimerBanner() {
  const { t } = useAppStore();

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="flex items-start gap-2.5 rounded-xl border border-sage-200 bg-sage-50/90 px-3.5 py-2.5 text-xs text-sage-900 dark:border-sage-900/60 dark:bg-sage-950/40 dark:text-sage-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-600 dark:text-sage-400" aria-hidden="true" />
        <span>{t.app.privacyNotice}</span>
      </div>
      <div className="flex items-start gap-2.5 rounded-xl border border-blush-200 bg-blush-50/90 px-3.5 py-2.5 text-xs text-blush-900 dark:border-blush-900/60 dark:bg-blush-950/40 dark:text-blush-200">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blush-600 dark:text-blush-400" aria-hidden="true" />
        <span>{t.app.operationalDisclaimer}</span>
      </div>
    </div>
  );
}
