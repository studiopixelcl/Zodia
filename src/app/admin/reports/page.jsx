'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Flag,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  Loader2,
  User,
  Clock,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';

const STATUS_TABS = [
  { id: 'pending', label: 'Pendientes' },
  { id: 'resolved', label: 'Resueltos' },
  { id: 'dismissed', label: 'Descartados' },
  { id: '', label: 'Todos' }
];

const TYPE_LABELS = {
  user: 'Usuario',
  post: 'Publicación',
  comment: 'Comentario',
  message: 'Mensaje'
};

export default function AdminReportsPage() {
  const [reports, setReports] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [confirmBanId, setConfirmBanId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadReports = useCallback(async (status = statusFilter) => {
    setLoading(true);
    try {
      const qs = status ? `?status=${encodeURIComponent(status)}` : '';
      const res = await apiFetch(`/api/admin/reports${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error cargando reportes');
      setReports(Array.isArray(data.reports) ? data.reports : []);
      setPendingCount(Number(data.pendingCount || 0));
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'No se pudieron cargar los reportes.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReports(statusFilter);
  }, [statusFilter, loadReports]);

  const handleAction = async (reportId, action) => {
    setActionLoadingId(reportId);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/admin/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, action })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo procesar la acción');
      setConfirmBanId(null);
      setFeedback({
        type: 'success',
        text:
          action === 'ban_user'
            ? 'Usuario sancionado y reporte marcado como resuelto.'
            : action === 'resolve'
              ? 'Reporte marcado como resuelto.'
              : 'Reporte descartado.'
      });
      await loadReports(statusFilter);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Error procesando el reporte.' });
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white mystic-font flex items-center gap-2.5">
            <Flag className="w-6 h-6 text-rose-400" />
            <span>Reportes & Denuncias</span>
            {pendingCount > 0 && (
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/40">
                {pendingCount} pendiente{pendingCount === 1 ? '' : 's'}
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Revisa denuncias del Muro y Matches, descarta falsos positivos o sanciona cuentas infractoras.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadReports(statusFilter)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current/70 hover:text-current text-[11px] font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {tab.label}
              {tab.id === 'pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
          );
        })}
      </div>

      {/* Lista de Reportes */}
      <div className="glass-panel rounded-3xl overflow-hidden border border-white/[0.08]">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
            <span>Cargando reportes de seguridad...</span>
          </div>
        ) : reports.length === 0 ? (
          <div className="py-16 text-center px-6 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-400/80 mx-auto" />
            <p className="text-sm font-semibold text-white">Sin reportes en esta vista</p>
            <p className="text-xs text-slate-400">
              {statusFilter === 'pending'
                ? 'Todo en orden por ahora. No hay denuncias pendientes de revisión.'
                : 'No hay registros que coincidan con el filtro seleccionado.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {reports.map((report) => {
              const isBusy = actionLoadingId === report.id;
              const isPending = report.status === 'pending';
              const isConfirmingBan = confirmBanId === report.id;

              return (
                <div key={report.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-white/[0.02] transition">
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-slate-500">#{report.id}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-slate-300 font-medium">
                        {TYPE_LABELS[report.target_type] || report.target_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-semibold ${
                          report.status === 'pending'
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                            : report.status === 'resolved'
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                              : 'bg-slate-500/15 border-slate-400/30 text-slate-300'
                        }`}
                      >
                        {report.status === 'pending'
                          ? 'Pendiente'
                          : report.status === 'resolved'
                            ? 'Resuelto'
                            : 'Descartado'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500 font-mono">
                        <Clock className="w-3 h-3" />
                        {report.created_at ? new Date(report.created_at).toLocaleString('es-CL') : 'Reciente'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-white">{report.reason}</h3>
                      {report.details && (
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed whitespace-pre-wrap break-words bg-black/30 border border-white/[0.06] rounded-xl p-3">
                          {report.details}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Reportado por:</span>
                        <strong className="text-slate-200">{report.reporter_name || report.reporter_id}</strong>
                      </span>

                      {report.target_user_id && (
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                          <span>Cuenta objetivo:</span>
                          <Link
                            href={`/admin/users?userId=${encodeURIComponent(report.target_user_id)}`}
                            className="text-cyan-300 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            {report.target_user_name || report.target_user_id}
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </span>
                      )}

                      <span className="font-mono text-[10px] text-slate-500">
                        ID objetivo: {report.target_id}
                      </span>
                    </div>
                  </div>

                  {/* Acciones */}
                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isConfirmingBan ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(report.id, 'resolve')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-200 transition cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>Resolver</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(report.id, 'dismiss')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-slate-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Descartar</span>
                          </button>

                          {report.target_user_id && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmBanId(report.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-semibold text-rose-200 transition cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Sancionar</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2 bg-rose-950/60 border border-rose-400/40 rounded-2xl px-3 py-2">
                          <span className="text-[11px] text-rose-200 font-medium">¿Banear cuenta?</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(report.id, 'ban_user')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? '...' : 'Sí, banear'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmBanId(null)}
                            className="px-2 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px] font-semibold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
