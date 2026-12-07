import { Link } from 'react-router-dom';
import { Hammer } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';

interface FeaturePlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
}

export function FeaturePlaceholderPage({
  title,
  phase,
  description,
}: FeaturePlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Dijadwalkan pada {phase}
        </p>
      </div>

      <EmptyState
        title={`${title} — Siap Dikembangkan di ${phase}`}
        description={description}
        icon={<Hammer className="h-6 w-6" />}
        action={
          <Link
            to="/"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Kembali ke Dashboard
          </Link>
        }
      />
    </div>
  );
}
