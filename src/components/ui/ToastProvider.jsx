'use client';

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { ViewportPortal } from './ViewportPortal';

const ToastContext = createContext({
  showToast: () => {}
});

export function useToast() {
  return useContext(ToastContext);
}

/**
 * Emisor global seguro: funciona tanto dentro de React como desde helpers/modales
 * sin necesidad de cablear props ni usar alert() nativo del navegador.
 */
export function showAppToast(message, type = 'info', duration = 4200) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('zodia-toast', {
      detail: { message: String(message), type, duration }
    })
  );
}

const STYLE_BY_TYPE = {
  success: {
    container: 'border-emerald-400/35 bg-[#071612]/92 text-emerald-100',
    icon: CheckCircle2,
    iconClass: 'text-emerald-300'
  },
  error: {
    container: 'border-rose-400/40 bg-[#1a0910]/92 text-rose-100',
    icon: AlertCircle,
    iconClass: 'text-rose-300'
  },
  warning: {
    container: 'border-amber-400/35 bg-[#181207]/92 text-amber-100',
    icon: AlertTriangle,
    iconClass: 'text-amber-300'
  },
  info: {
    container: 'border-cyan-400/35 bg-[#07101f]/92 text-slate-100',
    icon: Info,
    iconClass: 'text-cyan-300'
  }
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info', duration = 4200) => {
    if (!message) return;
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message: String(message), type }]);
    if (duration > 0) {
      setTimeout(() => dismiss(id), duration);
    }
  }, [dismiss]);

  useEffect(() => {
    const handler = (e) => {
      const detail = e?.detail || {};
      if (detail.message) {
        showToast(detail.message, detail.type || 'info', detail.duration ?? 4200);
      }
    };
    window.addEventListener('zodia-toast', handler);
    return () => window.removeEventListener('zodia-toast', handler);
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toasts.length > 0 && (
        <ViewportPortal lockScroll={false}>
          <div
            className="safe-top safe-x fixed top-0 left-0 right-0 z-[200000] pointer-events-none flex flex-col items-center gap-2 pt-3"
            aria-live="polite"
            aria-atomic="false"
          >
            {toasts.map((t) => {
              const cfg = STYLE_BY_TYPE[t.type] || STYLE_BY_TYPE.info;
              const Icon = cfg.icon;
              return (
                <div
                  key={t.id}
                  role="status"
                  className={`pointer-events-auto w-full max-w-sm rounded-2xl border backdrop-blur-2xl px-3.5 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] flex items-start gap-2.5 animate-fadeIn ${cfg.container}`}
                >
                  <Icon size={18} className={`shrink-0 mt-0.5 ${cfg.iconClass}`} />
                  <p className="text-xs leading-snug font-medium flex-1 break-words">{t.message}</p>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    aria-label="Cerrar aviso"
                    className="w-7 h-7 -mr-1 -my-0.5 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition shrink-0 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </ViewportPortal>
      )}
    </ToastContext.Provider>
  );
}
