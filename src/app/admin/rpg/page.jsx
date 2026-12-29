'use client';

import React, { useState, useEffect } from 'react';
import { Gamepad2, Coins, Gift, RefreshCw, Flame, Trophy, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

export default function AdminRpgPage() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [giftAllAmount, setGiftAllAmount] = useState(150);
  const [giftAllReason, setGiftAllReason] = useState('Regalo de marcha blanca para Zelios ✨');
  const [sendingGift, setSendingGift] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [busyUserId, setBusyUserId] = useState(null);

  const loadPlayers = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/rpg');
      const data = await res.json();
      setPlayers(data.players || []);
    } catch {
      setFeedback({ type: 'error', text: 'No se pudo cargar la lista de héroes RPG.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlayers();
  }, []);

  const handleGiftAll = async (e) => {
    e.preventDefault();
    setSendingGift(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/admin/rpg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'gift_all_polvo',
          polvoAmount: Number(giftAllAmount),
          reason: giftAllReason
        })
      });
      const data = await res.json();
      if (res.ok) {
        setFeedback({ type: 'success', text: `¡+${data.amount} Polvo Estelar enviados a ${data.count} jugadores!` });
        await loadPlayers();
      } else {
        setFeedback({ type: 'error', text: data.error || 'Error enviando regalo.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Fallo de conexión.' });
    } finally {
      setSendingGift(false);
    }
  };

  const handleQuickPlayerGift = async (userId, amount, streakDelta = null) => {
    setBusyUserId(userId);
    setFeedback(null);
    try {
      const target = players.find(p => p.user_id === userId);
      const res = await apiFetch('/api/admin/rpg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_player',
          userId,
          polvoAmount: amount,
          streakValue: streakDelta !== null ? Math.max(0, (target?.dailyStreak || 0) + streakDelta) : null
        })
      });
      if (res.ok) {
        setFeedback({ type: 'success', text: `Progreso de ${target?.name || userId} actualizado.` });
        await loadPlayers();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Error actualizando jugador.' });
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5 mystic-font">
            <Gamepad2 className="w-6 h-6 text-amber-400" />
            <span>Gestión RPG & Zelios</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Supervisa niveles, capítulos de Zelios, rachas diarias y entrega Polvo Estelar en D1.
          </p>
        </div>
        <button
          onClick={loadPlayers}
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

      {/* Regalo Global de Evento */}
      <form onSubmit={handleGiftAll} className="glass-panel p-5 sm:p-6 rounded-3xl space-y-4">
        <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
          <Gift className="w-4 h-4" /> Regalo Global a Todos los Héroes ({players.length})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-slate-400 mb-1">Polvo Estelar (+)</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={giftAllAmount}
              onChange={(e) => setGiftAllAmount(e.target.value)}
              className="input-glass w-full px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-[11px] text-slate-400 mb-1">Mensaje de notificación</label>
            <input
              type="text"
              value={giftAllReason}
              onChange={(e) => setGiftAllReason(e.target.value)}
              className="input-glass w-full px-3.5 py-2.5 text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={sendingGift || players.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-[#05070e] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {sendingGift ? 'Enviando…' : 'Enviar Regalo'}
            </button>
          </div>
        </div>
      </form>

      {/* Tabla de Jugadores */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" /> Héroes Sincronizados ({players.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-black/35 text-slate-400 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Héroe</th>
                <th className="px-4 py-3">Nivel</th>
                <th className="px-4 py-3">Zelios / Casas</th>
                <th className="px-4 py-3">Polvo Estelar</th>
                <th className="px-4 py-3">Racha</th>
                <th className="px-4 py-3 text-right">Acciones rápidas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {players.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-slate-400">
                    {loading ? 'Cargando héroes…' : 'No hay perfiles RPG sincronizados todavía.'}
                  </td>
                </tr>
              ) : (
                players.map((p) => (
                  <tr key={p.user_id} className="hover:bg-white/[0.03] transition">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[10px] text-slate-400">{p.sign} · {p.element} · {p.companionsCount} comp.</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-cyan-300">Nv.{p.level}</td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      <span className="text-cyan-200">{p.zeliosClears}/5</span> · <span className="text-amber-200">{p.maxHouseCleared}/12</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-300 font-bold">
                      <span className="inline-flex items-center gap-1"><Coins className="w-3.5 h-3.5" /> {p.polvoEstelar}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-orange-300">
                      <span className="inline-flex items-center gap-1"><Flame className="w-3.5 h-3.5" /> {p.dailyStreak}d</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyUserId === p.user_id}
                          onClick={() => handleQuickPlayerGift(p.user_id, 100)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 font-bold text-[10px] disabled:opacity-40"
                        >
                          +100 ✦
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === p.user_id}
                          onClick={() => handleQuickPlayerGift(p.user_id, 500)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 font-bold text-[10px] disabled:opacity-40"
                        >
                          +500 ✦
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === p.user_id}
                          onClick={() => handleQuickPlayerGift(p.user_id, 0, 1)}
                          className="px-2.5 py-1 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-orange-200 font-bold text-[10px] disabled:opacity-40"
                        >
                          +1d 🔥
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
