'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Users, 
  Flame, 
  MessageSquare, 
  ShieldAlert, 
  Radio, 
  ArrowUpRight, 
  Clock, 
  Sparkles,
  RefreshCw,
  Eye,
  Newspaper,
  CheckCircle2,
  Gamepad2,
  Trophy,
  Heart,
  Bookmark
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const res = await apiFetch(forceRefresh ? '/api/admin/stats?refresh=1' : '/api/admin/stats');
      const data = await res.json();
      setStats(data);
    } catch (e) {
      console.error('Error fetching admin stats:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const cards = [
    {
      title: 'Sintonizadores',
      value: stats?.totalUsers ?? '...',
      sub: `${stats?.activeUsers ?? 0} activos · ${stats?.verifiedUsers ?? 0} verificados`,
      icon: Users,
      color: 'from-cyan-500/12 to-transparent',
      border: 'border-cyan-400/25',
      iconColor: 'text-cyan-300'
    },
    {
      title: 'Resonancias',
      value: stats?.totalMatches ?? '...',
      sub: 'Matches mutuos formados',
      icon: Flame,
      color: 'from-rose-500/12 to-transparent',
      border: 'border-rose-400/25',
      iconColor: 'text-rose-300'
    },
    {
      title: 'Mensajes',
      value: stats?.totalMessages ?? '...',
      sub: `${stats?.totalNotifications ?? 0} señales enviadas`,
      icon: MessageSquare,
      color: 'from-indigo-500/12 to-transparent',
      border: 'border-indigo-400/25',
      iconColor: 'text-indigo-300'
    },
    {
      title: 'Muro & Historias',
      value: stats?.totalPosts ?? '...',
      sub: `${stats?.activeStories ?? 0} historias · ${stats?.totalComments ?? 0} com.`,
      icon: Newspaper,
      color: 'from-purple-500/12 to-transparent',
      border: 'border-purple-400/25',
      iconColor: 'text-purple-300'
    },
    {
      title: 'Héroes RPG / Zelios',
      value: stats?.rpgPlayers ?? '...',
      sub: `Nv. prom. ${stats?.avgHeroLevel ?? 0} · ${stats?.totalZeliosClears ?? 0} cap.`,
      icon: Gamepad2,
      color: 'from-amber-500/12 to-transparent',
      border: 'border-amber-400/25',
      iconColor: 'text-amber-300'
    },
    {
      title: 'Sancionados',
      value: stats?.bannedUsers ?? 0,
      sub: 'Bloqueados por moderación',
      icon: ShieldAlert,
      color: 'from-red-500/12 to-transparent',
      border: 'border-red-400/25',
      iconColor: 'text-red-300'
    }
  ];

  const reactions = stats?.reactionsBreakdown || { love: 0, laugh: 0, fire: 0, resonate: 0, cosmos: 0 };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      
      {/* Welcome Banner cristal translúcido */}
      <div className="glass-panel flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
              Panel Maestro
            </span>
            <span className="text-xs text-slate-400">v2.0 Cósmico</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-wide mystic-font">
            Centro de Mando Zodia
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Supervisa usuarios, moderación del muro, actividad de Zelios y comunicados globales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => fetchStats(true)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-100 border border-white/10 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <Link
            href="/admin/messaging"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-[#05070e] hover:brightness-110 text-xs font-extrabold shadow-md shadow-cyan-500/20 transition-all"
          >
            <Radio className="w-3.5 h-3.5" />
            Comunicado Masivo
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid (6 métricas en vivo) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className={`glass-panel p-4 rounded-2xl bg-gradient-to-b ${card.color} ${card.border} border`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-[11px] font-medium text-slate-300 truncate">{card.title}</span>
                <div className={`p-1.5 rounded-lg bg-black/40 ${card.iconColor} shrink-0`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-2xl font-bold text-white tracking-tight font-mono">
                {card.value}
              </div>
              <p className="text-[10px] text-slate-400 mt-1 truncate">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Pulso del Muro (incluye nueva reacción 😂) + Top Héroes RPG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-panel p-5 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-pink-400" /> Pulso Social del Muro
            </h2>
            <span className="text-[11px] font-mono text-cyan-300">{stats?.totalReactions ?? 0} reacciones</span>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center">
            {[
              { emoji: '❤️', val: reactions.love, label: 'Love' },
              { emoji: '😂', val: reactions.laugh, label: 'Risa' },
              { emoji: '🔥', val: reactions.fire, label: 'Fuego' },
              { emoji: '✨', val: reactions.resonate, label: 'Conecto' },
              { emoji: '🔮', val: reactions.cosmos, label: 'Místico' },
            ].map((r) => (
              <div key={r.label} className="rounded-2xl bg-black/35 border border-white/10 p-2.5">
                <span className="text-lg block">{r.emoji}</span>
                <span className="font-mono text-sm font-bold text-white block mt-0.5">{r.val}</span>
                <span className="text-[9px] text-slate-400">{r.label}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
            <div className="rounded-xl bg-black/30 border border-white/10 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">Comentarios</span>
              <span className="font-mono font-bold text-white">{stats?.totalComments ?? 0}</span>
            </div>
            <div className="rounded-xl bg-black/30 border border-white/10 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400 flex items-center gap-1"><Bookmark className="w-3 h-3 text-amber-300" /> Guardados</span>
              <span className="font-mono font-bold text-white">{stats?.totalBookmarks ?? 0}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 glass-panel p-5 rounded-3xl space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Top Héroes (Zelios & Chronicles)
            </h2>
            <span className="text-[11px] font-mono text-slate-400">{stats?.rpgPlayers ?? 0} jugadores en D1</span>
          </div>

          {stats?.topHeroes && stats.topHeroes.length > 0 ? (
            <div className="divide-y divide-white/[0.06]">
              {stats.topHeroes.map((h, idx) => (
                <div key={h.user_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-6 h-6 rounded-lg font-mono font-black text-[11px] flex items-center justify-center shrink-0 ${
                      idx === 0 ? 'bg-amber-400 text-black' : 'bg-white/10 text-slate-300'
                    }`}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-white truncate block">{h.name}</span>
                      <span className="text-[10px] text-slate-400">{h.sign} · {h.element}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                    <span className="text-cyan-300 font-bold">Nv.{h.level}</span>
                    <span className="text-amber-300">{h.zeliosClears}/5 Cap.</span>
                    <span className="text-orange-300 hidden sm:inline">🔥 {h.streak}d</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">
              Aún no hay perfiles RPG sincronizados en D1.
            </p>
          )}
        </div>
      </div>

      {/* Distribución por Elemento & Top Signos (ideal para guiar IG/TikTok) */}
      {((stats?.byElement || []).length > 0 || (stats?.bySign || []).length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-panel p-5 rounded-3xl space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" /> Distribución por Elemento
            </h2>
            <div className="space-y-2.5">
              {(stats?.byElement || []).map((row) => {
                const total = Math.max(1, Number(stats?.totalUsers || 1));
                const pct = Math.min(100, Math.round((Number(row.count || 0) / total) * 100));
                const colorMap = {
                  Fuego: 'from-orange-400 to-rose-500',
                  Tierra: 'from-emerald-400 to-teal-500',
                  Aire: 'from-cyan-400 to-sky-500',
                  Agua: 'from-blue-400 to-indigo-500',
                };
                return (
                  <div key={row.element} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-200 font-medium">{row.element}</span>
                      <span className="font-mono text-slate-400">{row.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${colorMap[row.element] || 'from-slate-400 to-slate-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel p-5 rounded-3xl space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" /> Signos más Activos
            </h2>
            <div className="space-y-2.5">
              {(stats?.bySign || []).map((row) => {
                const total = Math.max(1, Number(stats?.totalUsers || 1));
                const pct = Math.min(100, Math.round((Number(row.count || 0) / total) * 100));
                return (
                  <div key={row.sign} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-200 font-medium">{row.sign}</span>
                      <span className="font-mono text-slate-400">{row.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Links / Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/admin/users"
          className="p-5 rounded-2xl bg-[#0a0e22] border border-cyan-500/15 hover:border-cyan-500/40 transition-all group flex flex-col justify-between"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-3 group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-cyan-300 transition-colors">
              Directorio de Sintonizadores
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Inspecciona perfiles, revisa cartas astrales y aplica suspensiones o baneos.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs text-cyan-400 font-medium">
            <span>Abrir gestión de cuentas</span>
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>

        <Link
          href="/admin/conversations"
          className="p-5 rounded-2xl bg-[#0a0e22] border border-cyan-500/15 hover:border-cyan-500/40 transition-all group flex flex-col justify-between"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-3 group-hover:scale-110 transition-transform">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-indigo-300 transition-colors">
              Moderación de Conversaciones
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Supervisa la interacción en el chat para proteger a los usuarios de spam y acoso.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs text-indigo-400 font-medium">
            <span>Revisar chats activos</span>
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>

        <Link
          href="/admin/content"
          className="p-5 rounded-2xl bg-[#0a0e22] border border-cyan-500/15 hover:border-purple-500/40 transition-all group flex flex-col justify-between"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 mb-3 group-hover:scale-110 transition-transform">
              <Newspaper className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-purple-300 transition-colors">
              Muro e Historias 24h
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Revisa y modera publicaciones del Muro Cósmico y fotos efímeras activas.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs text-purple-400 font-medium">
            <span>Moderar contenido</span>
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>

        <Link
          href="/admin/messaging"
          className="p-5 rounded-2xl bg-[#0a0e22] border border-cyan-500/15 hover:border-cyan-500/40 transition-all group flex flex-col justify-between"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3 group-hover:scale-110 transition-transform">
              <Radio className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white group-hover:text-amber-300 transition-colors">
              Difusión y Mensajería Oficial
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Envía mensajes masivos (broadcast) a toda la plataforma o avisos individuales.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs text-amber-400 font-medium">
            <span>Redactar comunicado</span>
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>
      </div>

      {/* Recent Users Table */}
      <div className="rounded-2xl bg-[#0a0e22] border border-slate-800/80 overflow-hidden">
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Últimos Sintonizadores Registrados</h2>
          </div>
          <Link
            href="/admin/users"
            className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
          >
            Ver todos los usuarios →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400 font-mono uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3">Sintonizador</th>
                <th className="px-5 py-3">Signo & Elemento</th>
                <th className="px-5 py-3">Fecha de Registro</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {stats?.recentUsers && stats.recentUsers.length > 0 ? (
                stats.recentUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {user.image ? (
                          <img
                            src={user.image}
                            alt={user.name}
                            className="w-8 h-8 rounded-full object-cover border border-cyan-500/40 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center font-bold text-cyan-300 text-xs shrink-0">
                            {user.name ? user.name[0].toUpperCase() : 'Z'}
                          </div>
                        )}
                        <div>
                          <div className="font-medium text-white flex items-center gap-1">
                            <span>{user.name}</span>
                            {user.is_verified && <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">{user.email || user.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-300">{user.sign || 'Por manifestar'}</span>
                        {user.element && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                            {user.element}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-400 font-mono">
                      {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'Reciente'}
                    </td>
                    <td className="px-5 py-3.5">
                      {user.status === 'banned' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          Baneado
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Activo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/admin/users?userId=${encodeURIComponent(user.id)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors text-[11px]"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Detalles</span>
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="px-5 py-8 text-center text-slate-500">
                    No hay sintonizadores registrados en este ciclo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
