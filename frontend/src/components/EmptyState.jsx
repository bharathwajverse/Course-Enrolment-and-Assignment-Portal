import { Loader2 } from 'lucide-react';

export default function EmptyState({ icon: Icon, title, description, loading = false }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      {loading ? (
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      ) : Icon ? (
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <Icon className="h-6 w-6" />
        </span>
      ) : null}
      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>}
    </div>
  );
}
