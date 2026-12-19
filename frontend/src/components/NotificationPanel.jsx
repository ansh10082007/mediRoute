import { Bell, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const TONE = {
  alert: { icon: AlertTriangle, cls: 'text-red-600 bg-red-50' },
  success: { icon: CheckCircle2, cls: 'text-emerald-600 bg-emerald-50' },
  info: { icon: Info, cls: 'text-health-600 bg-sky-50' },
};

export default function NotificationPanel({
  notifications = [],
  title = 'Live Alerts & Updates',
  subtitle = 'Preview feed — Socket.IO sync connects in Phase 3+',
  onClose,
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-health-600" />
          <div>
            <h3 className="text-sm font-semibold text-navy-950">{title}</h3>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close notifications"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
        {notifications.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No notifications yet.
          </div>
        ) : (
          notifications.map((n) => {
            const tone = TONE[n.tone] || TONE.info;
            const Icon = tone.icon;
            return (
              <div key={n.id} className="flex items-start gap-3 px-4 py-3">
                <div className={`mt-0.5 rounded-lg p-1.5 ${tone.cls}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-navy-950">{n.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{n.time}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
