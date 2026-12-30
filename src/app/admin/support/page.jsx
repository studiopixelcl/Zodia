'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { LifeBuoy, RefreshCw, Loader2, CheckCircle2, Clock, Send } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

const STATUS_TABS = [
  { id: 'open', label: 'Abiertos' },
  { id: 'in_progress', label: 'En revisión' },
  { id: 'resolved', label: 'Respondidos' },
  { id: '', label: 'Todos' }
];

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState([]);
  const [openCount, setOpenCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('open');
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadTickets = useCallback(async (st = statusFilter) => {
    setLoading(true);
    try {
      const qs = st ? `?status=${encodeURIComponent(st)}` : '';
      const res = await apiFetch(`/api/admin/support${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error cargando tickets');
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      setOpenCount(Number(data.openCount || 0));
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTickets(statusFilter);
  }, [statusFilter, loadTickets]);

  const updateTicket = async (ticketId, status) => {
    setBusyId(ticketId);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/admin/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId,
          status,
          adminReply: replyDrafts[ticketId] || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Error actualizando ticket');
      setFeedback({ type: 'success', text: 'Ticket actualizado.' });
      await loadTickets(statusFilter);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white mystic-font flex items-center gap-2.5">
            <LifeBuoy className="w-6 h-6 text-cyan-400" />
            <span>Soporte & Tickets</span>
            {openCount > 0 && (
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">
                {openCount} abierto{openCount === 1 ? '' : 's'}
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Responde consultas enviadas desde el Perfil; la respuesta notifica al usuario dentro de la app.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadTickets(statusFilter)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {feedback && (
        <div className={`px-4 py-3 rounded-2xl border text-xs ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
            : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
        }`}>
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.id || 'all'}
            type="button"
            onClick={() => setStatusFilter(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              statusFilter === t.id
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="glass-panel rounded-3xl overflow-hidden border border-white/[0.08]">
        {loading ? (
          <div className="py-16 flex justify-center text-cyan-400">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : tickets.length === 0 ? (
          <div className="py-16 text-center space-y-2 px-6">
            <CheckCircle2 className="w-8 h-8 text-emerald-400/80 mx-auto" />
            <p className="text-sm font-semibold text-white">Sin tickets en esta vista</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {tickets.map((t) => (
              <div key={t.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-mono text-slate-500">#{t.id}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-slate-200">
                    {t.category}
                  </span>
                  <span className="font-semibold text-white">{t.user_name || t.email || t.user_id}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                    <Clock className="w-3 h-3" />
                    {t.created_at ? new Date(t.created_at).toLocaleString('es-CL') : 'Reciente'}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{t.subject}</h3>
                  <p className="text-xs text-slate-300 mt-1 whitespace-pre-wrap">{t.message}</p>
                </div>
                {t.admin_reply && (
                  <div className="text-xs text-cyan-100 bg-cyan-950/40 border border-cyan-400/30 rounded-xl p-3">
                    <strong className="block text-[10px] uppercase text-cyan-300 mb-0.5">Última respuesta enviada</strong>
                    {t.admin_reply}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={replyDrafts[t.id] ?? ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Escribe una respuesta para el usuario..."
                    className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:border-cyan-400 outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => updateTicket(t.id, 'in_progress')}
                    className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs font-semibold text-cyan-200 cursor-pointer"
                  >
                    En revisión
                  </button>
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => updateTicket(t.id, 'resolved')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Responder / Resolver
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
