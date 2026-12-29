"use client";
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Bell, BellRing, Sparkles, Heart, MessageCircle, Flame,
  X, CheckCheck, ChevronRight, Clock, Trash2
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { ViewportPortal } from './ViewportPortal';

function formatRelativeTime(dateString) {
  if (!dateString) return 'Reciente';
  try {
    const diff = (Date.now() - new Date(dateString).getTime()) / 1000;
    if (diff < 60) return 'Ahora';
    if (diff < 3600) return `Hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `Hace ${Math.floor(diff / 3600)} h`;
    if (diff < 172800) return 'Ayer';
    return `Hace ${Math.floor(diff / 86400)} d`;
  } catch {
    return 'Reciente';
  }
}

export const NotificationCenterDrawer = ({ 
  isOpen, 
  onClose, 
  notifications = [], 
  unreadCount = 0,
  onRefresh,
  onNavigate 
}) => {
  const [filter, setFilter] = useState('all'); // 'all' | 'match' | 'message' | 'like' | 'feed'
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingRead, setClearingRead] = useState(false);

  // Cerrar con Escape y bloquear scroll de fondo mientras esté abierto
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredNotifications = notifications.filter(n => {
    if (filter === 'all') return true;
    if (filter === 'match') return n.type === 'match';
    if (filter === 'message') return n.type === 'message';
    if (filter === 'like') return n.type === 'like' || n.type === 'superlike';
    if (filter === 'feed') return n.type === 'feed_reaction' || n.type === 'feed_comment';
    return true;
  });

  // Agrupar notificaciones consecutivas de reacciones del muro / sintonías con mismo tipo
  const groupedNotifications = [];
  for (const n of filteredNotifications) {
    const canGroup = n.type === 'feed_reaction' || n.type === 'like';
    const prev = groupedNotifications[groupedNotifications.length - 1];
    if (canGroup && prev && prev.isGroupCandidate && prev.type === n.type && Boolean(prev.is_read) === Boolean(n.is_read)) {
      prev.groupedIds.push(n.id);
      prev.groupCount += 1;
      prev.groupedItems.push(n);
    } else {
      groupedNotifications.push({
        ...n,
        isGroupCandidate: canGroup,
        groupedIds: [n.id],
        groupCount: 1,
        groupedItems: [n],
      });
    }
  }

  const readCount = notifications.filter(n => Boolean(n.is_read)).length;

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await apiFetch('/api/notifications?mark_read=true');
      if (onRefresh) await onRefresh();
    } catch (err) {
      console.warn('Error al marcar todas como leídas:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClearRead = async () => {
    setClearingRead(true);
    try {
      await apiFetch('/api/notifications?clear_read=true', { method: 'DELETE' });
      if (onRefresh) await onRefresh();
    } catch (err) {
      console.warn('Error al limpiar leídas:', err);
    } finally {
      setClearingRead(false);
    }
  };

  const handleDeleteOne = async (e, ids) => {
    e.stopPropagation();
    try {
      await Promise.all(ids.map((id) => apiFetch(`/api/notifications?id=${id}`, { method: 'DELETE' })));
      if (onRefresh) await onRefresh();
    } catch {}
  };

  const handleNotificationClick = async (notif) => {
    // 1. Marcar esta como leída
    if (!notif.is_read) {
      apiFetch(`/api/notifications?id=${notif.id}`).catch(() => {});
    }

    onClose();

    // 2. Navegar al objetivo
    if (onNavigate && notif.url) {
      onNavigate(notif.url, notif);
    } else if (notif.url) {
      window.location.href = notif.url;
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'match':
        return (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(168,85,247,0.4)]">
            <Sparkles size={18} className="text-white animate-pulse" />
          </div>
        );
      case 'like':
      case 'superlike':
      case 'feed_reaction':
        return (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-500 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(6,182,212,0.4)]">
            <Heart size={18} className="text-white fill-white/30" />
          </div>
        );
      case 'message':
      case 'feed_comment':
        return (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(59,130,246,0.4)]">
            <MessageCircle size={18} className="text-white" />
          </div>
        );
      default:
        return (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(245,158,11,0.4)]">
            <Flame size={18} className="text-white" />
          </div>
        );
    }
  };

  return (
    <ViewportPortal>
    <div className="fixed inset-0 w-screen h-[100dvh] z-[99999] flex justify-end bg-black/75 backdrop-blur-md animate-fadeIn">
      {/* Clic fuera para cerrar */}
      <div className="flex-1 cursor-pointer" onClick={onClose} />

      {/* Panel Deslizante Drawer */}
      <div 
        className="w-full max-w-md h-full bg-[#05060e] border-l border-white/10 flex flex-col shadow-[0_0_60px_rgba(0,0,0,0.9)] animate-slideInRight"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Centro de Notificaciones con safe-area para iPhone 12 */}
        <div
          className="safe-x pb-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#070b18]/95 backdrop-blur-xl shrink-0"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400/40 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
              aria-label="Volver al menú"
            >
              <ArrowLeft size={16} />
              <span>Volver</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="mystic-font text-sm sm:text-base font-bold text-white tracking-wide truncate">
                  Señales Cósmicas
                </h3>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-cyan-500 text-black shrink-0">
                    {unreadCount}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 font-light truncate">
                Resonancias, matches y mensajes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                title="Marcar todas como leídas"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-300 hover:text-cyan-300 hover:bg-white/10 transition"
              >
                <CheckCheck size={17} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar notificaciones"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
            >
              <X size={19} />
            </button>
          </div>
        </div>

        {/* Filtros de Categoría */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-white/5 bg-black/20 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'all', label: 'Todas' },
            { id: 'match', label: 'Matches ✨' },
            { id: 'message', label: 'Mensajes 💬' },
            { id: 'feed', label: 'Muro 😂' },
            { id: 'like', label: 'Sintonías 💚' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                filter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lista de Notificaciones con Scroll Independiente */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
          {filteredNotifications.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-16 h-16 rounded-full bg-cyan-500/5 border border-cyan-500/20 flex items-center justify-center text-cyan-400/60 shadow-inner">
                <Bell size={28} className="opacity-40" />
              </div>
              <h4 className="text-sm font-semibold text-slate-200">
                Tu cielo astral está sereno
              </h4>
              <p className="text-xs text-slate-400 max-w-xs font-light leading-relaxed">
                {filter === 'all'
                  ? 'No hay nuevas perturbaciones en el éter. Cuando alguien sintonice contigo o te envíe un mensaje astral, aparecerá aquí.'
                  : 'No tienes notificaciones en esta categoría por ahora.'}
              </p>
            </div>
          ) : (
            groupedNotifications.map((n) => {
              const isUnread = !n.is_read;
              const isGrouped = n.groupCount > 1;
              const displayTitle = isGrouped
                ? n.type === 'feed_reaction'
                  ? `${n.groupCount} reacciones en tu Muro`
                  : `${n.groupCount} nuevas sintonías`
                : n.title;
              const displayBody = isGrouped
                ? `${n.groupedItems.slice(0, 2).map((item) => item.body).join(' · ')}${n.groupCount > 2 ? ` (+${n.groupCount - 2} más)` : ''}`
                : n.body;

              return (
                <div
                  key={n.id}
                  onClick={() => handleNotificationClick(n)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 group relative ${
                    isUnread
                      ? 'bg-cyan-950/25 border-cyan-500/30 hover:border-cyan-400/60 shadow-[0_0_20px_rgba(6,182,212,0.1)]'
                      : 'bg-white/[0.02] border-white/5 hover:border-white/15 opacity-80 hover:opacity-100'
                  }`}
                >
                  {/* Icono temático */}
                  {getTypeIcon(n.type)}

                  {/* Contenido */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h5 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-cyan-300 transition flex items-center gap-1.5">
                        <span className="truncate">{displayTitle}</span>
                        {isGrouped && (
                          <span className="shrink-0 rounded-full bg-cyan-500/20 border border-cyan-400/40 px-1.5 py-[1px] text-[9px] font-black text-cyan-200">
                            ×{n.groupCount}
                          </span>
                        )}
                      </h5>
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5 shrink-0 font-light">
                        <Clock size={10} /> {formatRelativeTime(n.created_at)}
                      </span>
                    </div>

                    <p className="text-[11px] sm:text-xs text-slate-300 font-light mt-0.5 leading-relaxed line-clamp-2">
                      {displayBody}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-cyan-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                        Ver detalles <ChevronRight size={11} />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteOne(e, n.groupedIds)}
                        title="Eliminar notificación"
                        aria-label="Eliminar notificación"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 transition"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Punto luminoso de No Leído */}
                  {isUnread && (
                    <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] shrink-0 mt-1" />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pie de Drawer con Limpiar Leídas y botón Volver accesible con el pulgar en iPhone 12 */}
        <div className="safe-bottom safe-x pt-2.5 border-t border-white/10 bg-[#070b18]/95 shrink-0 flex items-center justify-between gap-2">
          {readCount > 0 ? (
            <button
              type="button"
              disabled={clearingRead}
              onClick={handleClearRead}
              className="min-h-[38px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/30 text-[11px] font-bold text-rose-200 flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
            >
              <Trash2 size={13} />
              {clearingRead ? 'Limpiando…' : `Limpiar leídas (${readCount})`}
            </button>
          ) : (
            <p className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
              <Sparkles size={11} className="text-cyan-400 shrink-0" />
              Señales en vivo
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white shrink-0 transition"
          >
            Volver al menú
          </button>
        </div>
      </div>
    </div>
    </ViewportPortal>
  );
};
