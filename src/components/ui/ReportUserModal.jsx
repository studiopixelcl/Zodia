'use client';

import React, { useState, useEffect } from 'react';
import { Flag, X, ShieldAlert, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { ViewportPortal } from './ViewportPortal';
import { apiFetch } from '../../lib/api';

const REPORT_REASONS = [
  'Spam o bot',
  'Acoso o falta de respeto',
  'Perfil falso',
  'Contenido inapropiado',
  'Otro'
];

export function ReportUserModal({
  isOpen,
  onClose,
  targetType = 'user',
  targetId,
  targetUserId = null,
  targetLabel = 'este usuario',
  onReported
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null); // null | { type: 'success' | 'error', text }

  useEffect(() => {
    if (isOpen) {
      setReason(REPORT_REASONS[0]);
      setDetails('');
      setAlsoBlock(false);
      setStatus(null);
      setSubmitting(false);
    }
  }, [isOpen, targetId]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetId || !reason) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await apiFetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'report',
          targetType,
          targetId: String(targetId),
          targetUserId: targetUserId ? String(targetUserId) : null,
          reason,
          details: details.trim(),
          alsoBlock: Boolean(alsoBlock && targetUserId)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar el reporte.');
      setStatus({
        type: 'success',
        text: alsoBlock && targetUserId
          ? 'Reporte enviado y usuario bloqueado. Nuestro equipo lo revisará.'
          : 'Reporte enviado. Gracias por ayudar a mantener Zodia seguro.'
      });
      if (typeof onReported === 'function') {
        onReported({ targetType, targetId, targetUserId, blocked: Boolean(alsoBlock && targetUserId) });
      }
      setTimeout(() => {
        onClose?.();
      }, 1500);
    } catch (err) {
      setStatus({
        type: 'error',
        text: err.message || 'Ocurrió un error al enviar el reporte. Intenta nuevamente.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ViewportPortal>
      <div
        className="safe-modal fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md animate-fadeIn"
        onClick={(e) => {
          if (e.target === e.currentTarget && !submitting) onClose?.();
        }}
      >
        <div
          className="relative w-full max-w-md rounded-3xl bg-[#0a0f1d]/92 backdrop-blur-2xl border border-white/[0.12] shadow-2xl p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
                <Flag size={18} />
              </div>
              <div className="min-w-0">
                <h3 id="report-modal-title" className="text-base font-bold text-white truncate">
                  Reportar {targetType === 'post' ? 'publicación' : targetType === 'comment' ? 'comentario' : 'usuario'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {targetLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => !submitting && onClose?.()}
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Cerrar"
            >
              <X size={18} />
            </button>
          </div>

          {status?.type === 'success' ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 mx-auto">
                <CheckCircle2 size={24} />
              </div>
              <p className="text-sm font-semibold text-white">Reporte recibido</p>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xs mx-auto">{status.text}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Motivo del reporte
                </label>
                <div className="flex flex-wrap gap-2">
                  {REPORT_REASONS.map((item) => {
                    const active = reason === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setReason(item)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                          active
                            ? 'bg-rose-500/20 border-rose-400/50 text-rose-100'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="report-details" className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Detalles adicionales (opcional)
                </label>
                <textarea
                  id="report-details"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Cuéntanos brevemente qué ocurrió para ayudarnos a revisar el caso..."
                  className="w-full rounded-2xl bg-black/40 border border-white/10 focus:border-rose-400/50 focus:outline-none px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 resize-none"
                />
                <div className="text-right text-[10px] text-slate-500">{details.length}/500</div>
              </div>

              {targetUserId && (
                <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={alsoBlock}
                    onChange={(e) => setAlsoBlock(e.target.checked)}
                    className="mt-0.5 accent-rose-500 w-4 h-4 shrink-0"
                  />
                  <span className="text-xs text-slate-200 leading-snug">
                    <strong className="block text-white">También bloquear usuario</strong>
                    <span className="text-[11px] text-slate-400">Evita futuras interacciones y oculta su contenido para ti.</span>
                  </span>
                </label>
              )}

              {status?.type === 'error' && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{status.text}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onClose?.()}
                  className="flex-1 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={14} />
                      <span>Enviar reporte</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[10px] text-center text-slate-500">
                El reporte es confidencial. La otra persona no sabrá que fuiste tú.
              </p>
            </form>
          )}
        </div>
      </div>
    </ViewportPortal>
  );
}
