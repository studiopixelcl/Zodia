'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { LifeBuoy, X, Send, Loader2, CheckCircle2, Mail, Clock } from 'lucide-react';
import { ViewportPortal } from './ViewportPortal';
import { apiFetch } from '../../lib/api';
import { showAppToast } from './ToastProvider';
import { SUPPORT_EMAIL } from '../../lib/site-config';

const CATEGORIES = [
  { id: 'general', label: 'Consulta general' },
  { id: 'bug', label: 'Error técnico' },
  { id: 'cuenta', label: 'Mi cuenta' },
  { id: 'sugerencia', label: 'Sugerencia' },
  { id: 'seguridad', label: 'Seguridad' }
];

const STATUS_META = {
  open: { label: 'Abierto', cls: 'bg-amber-500/15 text-amber-200 border-amber-400/35' },
  in_progress: { label: 'En revisión', cls: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35' },
  resolved: { label: 'Respondido', cls: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35' }
};

export function SupportTicketModal({ isOpen, onClose }) {
  const [tab, setTab] = useState('new'); // 'new' | 'list'
  const [category, setCategory] = useState('general');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await apiFetch('/api/support');
      if (res.ok) {
        const data = await res.json();
        setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      }
    } catch {} finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadTickets();
    }
  }, [isOpen, loadTickets]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 10) {
      showAppToast('Completa el asunto y describe tu consulta (mín. 10 caracteres).', 'warning');
      return;
    }
    setSending(true);
    try {
      const res = await apiFetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, subject: subject.trim(), message: message.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar el mensaje.');
      setSubject('');
      setMessage('');
      showAppToast('Solicitud enviada. Te responderemos pronto ✨', 'success');
      setTab('list');
      await loadTickets();
    } catch (err) {
      showAppToast(err.message || 'Error enviando ticket.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <ViewportPortal>
      <div
        className="safe-modal fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center animate-fadeIn"
        onClick={(e) => {
          if (e.target === e.currentTarget && !sending) onClose?.();
        }}
      >
        <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl bg-[#0a0f1d]/95 border border-white/12 shadow-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                <LifeBuoy size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Soporte & Ayuda</h3>
                <p className="text-[11px] text-slate-400">Respuesta habitual en menos de 24 h</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/45 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'new' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              Nueva consulta
            </button>
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'list' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              Mis tickets ({tickets.length})
            </button>
          </div>

          {tab === 'new' ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Asunto
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej: Problema al subir foto o sugerencia"
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Mensaje
                </label>
                <textarea
                  rows={4}
                  maxLength={1200}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Cuéntanos qué ocurrió o qué mejora te gustaría ver..."
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="btn-mystic w-full py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                <span>Enviar solicitud</span>
              </button>

              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 hover:text-cyan-300 pt-1 transition"
              >
                <Mail size={12} /> O escríbenos directo a {SUPPORT_EMAIL}
              </a>
            </form>
          ) : loadingTickets ? (
            <div className="py-10 flex justify-center text-cyan-300">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-400/70 mx-auto" />
              <p className="text-xs text-slate-300">Aún no tienes solicitudes enviadas.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[50dvh] overflow-y-auto pr-1">
              {tickets.map((t) => {
                const meta = STATUS_META[t.status] || STATUS_META.open;
                return (
                  <div key={t.id} className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className={`px-2 py-0.5 rounded-full border font-semibold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-slate-500 font-mono flex items-center gap-1">
                        <Clock size={10} />
                        {t.created_at ? new Date(t.created_at).toLocaleDateString('es-CL') : 'Reciente'}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-white">{t.subject}</h4>
                    <p className="text-[11px] text-slate-300 leading-snug">{t.message}</p>
                    {t.admin_reply && (
                      <div className="mt-2 p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-400/30 text-[11px] text-cyan-100">
                        <strong className="block text-[10px] text-cyan-300 uppercase tracking-wider mb-0.5">
                          Respuesta de Soporte
                        </strong>
                        {t.admin_reply}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ViewportPortal>
  );
}
