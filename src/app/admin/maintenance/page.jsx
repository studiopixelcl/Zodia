'use client';

import React, { useState, useEffect } from 'react';
import { ShieldAlert, Trash2, RefreshCw, Radio, Clock, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

export default function AdminMaintenancePage() {
  const [data, setData] = useState({
    auditLogs: [],
    broadcastLogs: [],
    expiredStoriesCount: 0,
    oldReadNotificationsCount: 0
  });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState('');
  const [feedback, setFeedback] = useState(null);

  const fetchMaintenance = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/maintenance');
      const json = await res.json();
      setData(json);
    } catch {
      setFeedback({ type: 'error', text: 'Error cargando auditoría y mantenimiento.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaintenance();
  }, []);

  const runAction = async (action, label) => {
    setRunning(action);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      const json = await res.json();
      if (res.ok) {
        setFeedback({ type: 'success', text: `${label}: ${json.cleaned || 0} registros limpiados.` });
        await fetchMaintenance();
      } else {
        setFeedback({ type: 'error', text: json.error || 'Error ejecutando limpieza.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Fallo de conexión.' });
    } finally {
      setRunning('');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5 mystic-font">
            <ShieldAlert className="w-6 h-6 text-cyan-400" />
            <span>Auditoría & Mantenimiento</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Limpia historias vencidas (+ R2), notificaciones antiguas y revisa el historial de acciones administrativas.
          </p>
        </div>
        <button
          onClick={fetchMaintenance}
          disabled={loading}
          className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {feedback && (
        <div className={`p-4 rounded-2xl text-xs flex items-center gap-2.5 border ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-400" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Acciones de Limpieza D1 / R2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-panel p-5 rounded-3xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" /> Historias 24h Expiradas
              </h3>
              <span className="font-mono text-lg font-bold text-purple-300">{data.expiredStoriesCount || 0}</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Elimina registros vencidos de D1 y borra sus archivos asociados en Cloudflare R2.
            </p>
          </div>
          <button
            type="button"
            disabled={running !== '' || !data.expiredStoriesCount}
            onClick={() => runAction('purge_expired_stories', 'Purga de historias')}
            className="w-full py-2.5 px-4 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {running === 'purge_expired_stories' ? 'Purgando…' : 'Purgar Historias Expiradas'}
          </button>
        </div>

        <div className="glass-panel p-5 rounded-3xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" /> Notificaciones Leídas (&gt;30 días)
              </h3>
              <span className="font-mono text-lg font-bold text-cyan-300">{data.oldReadNotificationsCount || 0}</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Libera espacio en la tabla de notificaciones eliminando avisos antiguos ya leídos.
            </p>
          </div>
          <button
            type="button"
            disabled={running !== '' || !data.oldReadNotificationsCount}
            onClick={() => runAction('purge_old_notifications', 'Limpieza de notificaciones')}
            className="w-full py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {running === 'purge_old_notifications' ? 'Limpiando…' : 'Limpiar Notificaciones Antiguas'}
          </button>
        </div>
      </div>

      {/* Bitácora de Auditoría + Historial de Broadcasts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 glass-panel rounded-3xl overflow-hidden">
          <div className="p-4 border-b border-white/[0.08]">
            <h2 className="text-sm font-bold text-white">Bitácora de Auditoría</h2>
          </div>
          <div className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto">
            {(data.auditLogs || []).length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">Sin registros aún.</p>
            ) : (
              data.auditLogs.map((log) => (
                <div key={log.id} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-cyan-300">{log.action}</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                    </span>
                  </div>
                  <p className="text-slate-300 mt-0.5 break-words">{log.details || log.target_id || '—'}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-3xl overflow-hidden">
          <div className="p-4 border-b border-white/[0.08] flex items-center gap-2">
            <Radio className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">Historial de Comunicados</h2>
          </div>
          <div className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto">
            {(data.broadcastLogs || []).length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">Sin envíos registrados aún.</p>
            ) : (
              data.broadcastLogs.map((b) => (
                <div key={b.id} className="px-4 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10px] font-bold">
                      {b.audience || b.type} · {b.sent_count}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {b.created_at ? new Date(b.created_at).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <p className="text-slate-300 line-clamp-2">{b.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
