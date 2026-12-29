"use client";
import React, { useState, useEffect, useRef } from 'react';
import { Bell, BellRing, Sparkles, Heart, MessageCircle, X, Flame } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { ViewportPortal } from './ViewportPortal';
import { showAppToast } from './ToastProvider';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || 'BLyCUhTrXFc6wgy8nbDf6yfIzJzv0dcnYMqZvOUchXYn77SbXIPZrtWi8mXOwwirZs3euEGo-IL1mSZzsrikEVA';

function urlB64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const NotificationManager = ({ onNavigateToChat, onNavigate, onNotificationsUpdate }) => {
  const [permissionState, setPermissionState] = useState('default');
  const [showPrompt, setShowPrompt]           = useState(false);
  const [isSubscribing, setIsSubscribing]     = useState(false);
  const [activeToast, setActiveToast]         = useState(null);
  const lastSeenIdRef   = useRef(null);
  const hasSyncedRef    = useRef(false);
  const dismissTimerRef = useRef(null);
  const onUpdateRef     = useRef(onNotificationsUpdate);

  useEffect(() => {
    onUpdateRef.current = onNotificationsUpdate;
  }, [onNotificationsUpdate]);

  // 1. Detectar soporte y estado de permisos de notificación
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermissionState(Notification.permission);

      // Si el permiso aún no se ha decidido y no se descartó recientemente en esta sesión
      const dismissed = sessionStorage.getItem('zodia_notif_dismissed');
      if (Notification.permission === 'default' && !dismissed) {
        // Mostrar aviso con un leve retraso para no abrumar al entrar
        const timer = setTimeout(() => setShowPrompt(true), 3500);
        return () => clearTimeout(timer);
      }
    }
  }, []);

  // 2. Registrar Service Worker silenciosamente si está soportado
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/zodia/sw.js', { scope: '/zodia/' }).catch((err) => {
        console.warn('Registro de Service Worker:', err.message);
      });
    }
  }, []);

  // 3. Polling estable de notificaciones no leídas para Toasts en vivo (sin re-disparar antiguas al cargar)
  useEffect(() => {
    const showToast = (notif) => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      setActiveToast(notif);
      dismissTimerRef.current = setTimeout(() => {
        setActiveToast(prev => (prev?.id === notif.id ? null : prev));
      }, 5500);
    };

    const checkNotifications = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await apiFetch('/api/notifications');
        if (!res.ok) return;
        const data = await res.json();
        const allList = data.notifications || [];
        const unreadList = allList.filter(n => !n.is_read);

        if (onUpdateRef.current) {
          onUpdateRef.current(allList, data.unreadCount ?? unreadList.length);
        }

        if (unreadList.length > 0) {
          const latest = unreadList[0];
          const isInitial = !hasSyncedRef.current;
          hasSyncedRef.current = true;

          if (latest.id !== lastSeenIdRef.current) {
            lastSeenIdRef.current = latest.id;
            // En la carga inicial, solo mostrar toast si es muy reciente (< 90s)
            const createdMs = latest.created_at ? new Date(String(latest.created_at).replace(' ', 'T') + (String(latest.created_at).includes('Z') ? '' : 'Z')).getTime() : 0;
            const isRecent = Number.isFinite(createdMs) && (Date.now() - createdMs) < 90000;
            if (!isInitial || isRecent) {
              showToast(latest);
            }
          }
        } else {
          hasSyncedRef.current = true;
        }
      } catch {}
    };

    checkNotifications();
    const interval = setInterval(checkNotifications, 15000);
    return () => {
      clearInterval(interval);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, []);

  // 4. Solicitar permiso y registrar suscripción Web Push
  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showAppToast('Tu navegador no soporta notificaciones Web Push.', 'warning');
      return;
    }

    setIsSubscribing(true);

    try {
      const permission = await Notification.requestPermission();
      setPermissionState(permission);

      if (permission === 'granted') {
        const registration = await navigator.serviceWorker.ready;
        
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription && VAPID_PUBLIC_KEY) {
          try {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC_KEY)
            });
          } catch (subErr) {
            console.warn('Error en pushManager.subscribe:', subErr.message);
          }
        }

        if (subscription) {
          await apiFetch('/api/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription })
          });
        }

        setShowPrompt(false);
      } else {
        setShowPrompt(false);
      }
    } catch (err) {
      console.error('Error al solicitar notificaciones:', err);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleDismissPrompt = () => {
    setShowPrompt(false);
    sessionStorage.setItem('zodia_notif_dismissed', 'true');
  };

  const handleToastClick = async () => {
    if (!activeToast) return;
    const notif = activeToast;
    const targetUrl = notif.url || '/zodia/dashboard';

    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    setActiveToast(null);

    // Marcar como leída
    try {
      apiFetch(`/api/notifications?id=${notif.id}`).catch(() => {});
    } catch {}

    // Navegación in-app preferida (evita recargar toda la PWA en iPhone)
    if (onNavigate) {
      onNavigate(targetUrl, notif);
      return;
    }

    if (onNavigateToChat && targetUrl.includes('userId=')) {
      const match = targetUrl.match(/userId=([^&]+)/);
      if (match && match[1]) {
        onNavigateToChat(match[1]);
        return;
      }
    }

    window.location.href = targetUrl;
  };

  const renderToastIcon = (type) => {
    switch (type) {
      case 'match':
        return (
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center shrink-0">
            <Sparkles size={19} className="text-white" />
          </div>
        );
      case 'like':
      case 'superlike':
      case 'feed_reaction':
        return (
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-500 flex items-center justify-center shrink-0">
            <Heart size={19} className="text-white fill-white/30" />
          </div>
        );
      case 'message':
      case 'feed_comment':
        return (
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shrink-0">
            <MessageCircle size={19} className="text-white" />
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center shrink-0">
            <Flame size={19} className="text-white" />
          </div>
        );
    }
  };

  return (
    <ViewportPortal>
      {/* ── TOAST FLOTANTE CÓSMICO (CON SAFE-AREA IPHONE Y SIN REBOTE) ── */}
      {activeToast && (
        <div
          className="fixed inset-x-0 z-[999999] flex justify-center px-3 pointer-events-none"
          style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div
            role="status"
            onClick={handleToastClick}
            className="pointer-events-auto w-full max-w-sm p-3 rounded-2xl bg-[#070d1f]/95 backdrop-blur-xl border border-cyan-400/60 shadow-[0_12px_40px_rgba(0,0,0,0.85),0_0_24px_rgba(6,182,212,0.3)] flex items-center gap-3 cursor-pointer hover:border-cyan-300 active:scale-[0.98] transition-all animate-fadeIn"
          >
            {renderToastIcon(activeToast.type)}

            <div className="flex-1 min-w-0">
              <h5 className="text-white font-bold text-xs truncate">
                {activeToast.title}
              </h5>
              <p className="text-[11px] text-slate-200 line-clamp-2 mt-0.5 leading-snug">
                {activeToast.body}
              </p>
            </div>

            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={(e) => {
                e.stopPropagation();
                if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
                setActiveToast(null);
              }}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ── BANNER DISCRETO DE PERMISO PUSH CÓSMICO (CON SAFE-AREA INFERIOR) ── */}
      {showPrompt && permissionState === 'default' && (
        <div
          className="fixed inset-x-0 z-[9998] flex justify-center px-3 pointer-events-none animate-fadeIn"
          style={{ bottom: 'calc(5.2rem + env(safe-area-inset-bottom))' }}
        >
          <div className="pointer-events-auto w-full max-w-md p-4 rounded-2xl bg-[#090d1f]/95 backdrop-blur-xl border border-cyan-500/40 shadow-[0_0_40px_rgba(0,0,0,0.9),0_0_20px_rgba(6,182,212,0.25)] flex items-start gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 shrink-0 mt-0.5">
              <BellRing size={20} className="animate-pulse" />
            </div>

            <div className="flex-1 min-w-0">
              <h5 className="text-white font-bold text-xs sm:text-sm flex items-center gap-1.5">
                Activar Notificaciones Cósmicas
              </h5>
              <p className="text-[11px] text-gray-300 font-light mt-1 leading-relaxed">
                Recibe avisos inmediatos en tu móvil cuando alguien haga <strong>Match</strong> contigo o te envíe un <strong>mensaje</strong>.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  disabled={isSubscribing}
                  onClick={handleEnableNotifications}
                  className="btn-mystic px-3.5 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1 shadow-md disabled:opacity-50"
                >
                  <Bell size={13} /> {isSubscribing ? 'Conectando...' : 'Activar'}
                </button>
                <button
                  type="button"
                  onClick={handleDismissPrompt}
                  className="px-3 py-1.5 rounded-xl text-gray-400 hover:text-white text-xs font-semibold hover:bg-white/5 transition"
                >
                  Más tarde
                </button>
              </div>
            </div>

            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={handleDismissPrompt}
              className="text-gray-400 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </ViewportPortal>
  );
};
