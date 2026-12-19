import { Activity, Home, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Sidebar({
  roleLabel,
  entityLabel,
  items,
  activeKey,
  onSelect,
  open,
  onClose,
}) {
  const navContent = (
    <div className="flex h-full flex-col bg-navy-950 text-slate-100">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-health-500 text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">MediRoute</p>
            <p className="text-[11px] text-slate-400">{roleLabel}</p>
          </div>
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {entityLabel && (
        <div className="mx-4 mt-4 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">
            Assigned Unit
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-white">{entityLabel}</p>
        </div>
      )}

      {/* Navigation items */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelect(item.key);
                if (onClose) onClose();
              }}
              className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                active
                  ? 'bg-health-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-red-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer note */}
      <div className="border-t border-white/10 p-4">
        <Link
          to="/"
          className="mb-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <Home className="h-3.5 w-3.5" />
          Back to Landing Page
        </Link>
        <p className="text-[11px] leading-relaxed text-slate-400">
          Decision-support prototype. All hospital, ambulance &amp; traffic data are simulated.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-navy-950/50" onClick={onClose} />
          <aside className="relative z-10 h-full w-64 max-w-[80vw] shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
