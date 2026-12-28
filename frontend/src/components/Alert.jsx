import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error: {
    wrap: 'border-red-200 bg-red-50 text-red-800',
    Icon: AlertCircle,
  },
  success: {
    wrap: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
  },
  info: {
    wrap: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    Icon: Info,
  },
};

export default function Alert({ variant = 'error', message, details = [] }) {
  if (!message) return null;
  const { wrap, Icon } = STYLES[variant] || STYLES.error;

  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${wrap}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-1">
        <p className="font-medium">{message}</p>
        {details.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-xs opacity-90">
            {details.map((d, idx) => (
              <li key={idx}>
                {d.field ? <span className="font-semibold">{d.field}: </span> : null}
                {d.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
