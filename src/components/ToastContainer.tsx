import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { subscribeToasts, dismissToast, type ToastItem } from '../lib/toast';

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    return subscribeToasts(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none print:hidden"
    >
      {toasts.map((item) => {
        const styles =
          item.type === 'success'
            ? {
                bg: 'bg-emerald-950/95 border-emerald-500/40 text-emerald-50',
                icon: <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
              }
            : item.type === 'error'
            ? {
                bg: 'bg-rose-950/95 border-rose-500/40 text-rose-50',
                icon: <XCircle size={18} className="text-rose-400 shrink-0 mt-0.5" />
              }
            : item.type === 'warning'
            ? {
                bg: 'bg-amber-950/95 border-amber-500/40 text-amber-50',
                icon: <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              }
            : {
                bg: 'bg-slate-900/95 border-blue-500/40 text-slate-50',
                icon: <Info size={18} className="text-blue-400 shrink-0 mt-0.5" />
              };

        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-2xl border shadow-2xl backdrop-blur-md animate-slideInRight ${styles.bg}`}
          >
            {styles.icon}
            <div className="flex-1 min-w-0 text-xs leading-snug">
              {item.title && <div className="font-bold text-[12.5px] mb-0.5">{item.title}</div>}
              <div className="opacity-95 break-words">{item.message}</div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Fechar notificação"
              className="text-white/60 hover:text-white p-0.5 rounded-lg transition-colors shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
