const VARIANTS = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  navy: 'bg-navy-900 text-white border-navy-900',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  unknown: 'bg-slate-100 text-slate-600 border-dashed border-slate-300',
};

const DOTS = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  blue: 'bg-sky-500',
  navy: 'bg-sky-300',
  slate: 'bg-slate-400',
  unknown: 'bg-slate-400',
};

export default function StatusBadge({ label, variant = 'slate', dot = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${VARIANTS[variant] || VARIANTS.slate} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOTS[variant] || DOTS.slate}`} />}
      {label}
    </span>
  );
}
