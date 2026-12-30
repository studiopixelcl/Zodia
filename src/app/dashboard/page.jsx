"use client";
import React, { useEffect, useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { LogOut, Bell, Flame, Headphones, Radio, Sparkles, WifiOff } from 'lucide-react';

import { BottomNav }   from '../../components/astral/BottomNav';
import { PWAInstallPrompt } from '../../components/ui/PWAInstallPrompt';
import { NotificationManager } from '../../components/ui/NotificationManager';
import { NotificationCenterDrawer } from '../../components/ui/NotificationCenterDrawer';
import { AppStarfieldBackground } from '../../components/ui/AppStarfieldBackground';
import { CosmicStreakModal } from '../../components/astral/CosmicStreakModal';
import { FeedPostSkeleton, ListRowSkeleton } from '../../components/ui/CosmicSkeleton';
import ZodiaLogo from '../../components/ui/ZodiaLogo';

const TabLoadingFallback = ({ variant = 'default' }) => (
  <div className="px-3 sm:px-4 pt-2 space-y-3">
    {variant === 'feed' ? (
      <>
        <FeedPostSkeleton />
        <FeedPostSkeleton />
      </>
    ) : variant === 'list' ? (
      <>
        <ListRowSkeleton />
        <ListRowSkeleton />
        <ListRowSkeleton />
      </>
    ) : (
      <div className="rounded-3xl border border-white/10 bg-[#0b1020]/50 p-10 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-cyan-500/25 border-t-cyan-400 rounded-full animate-spin" />
        <span className="text-[11px] uppercase tracking-[0.25em] text-cyan-300/70">Cargando módulo...</span>
      </div>
    )}
  </div>
);

const TabEspejo = dynamic(() => import('../../components/astral/TabEspejo').then((m) => m.TabEspejo), {
  ssr: false,
  loading: () => <TabLoadingFallback />,
});
const TabEter = dynamic(() => import('../../components/astral/TabEter').then((m) => m.TabEter), {
  ssr: false,
  loading: () => <TabLoadingFallback />,
});
const TabOraculo = dynamic(() => import('../../components/astral/TabOraculo').then((m) => m.TabOraculo), {
  ssr: false,
  loading: () => <TabLoadingFallback />,
});
const TabVinculos = dynamic(() => import('../../components/astral/TabVinculos').then((m) => m.TabVinculos), {
  ssr: false,
  loading: () => <TabLoadingFallback variant="list" />,
});
const TabJuegos = dynamic(() => import('../../components/astral/TabJuegos').then((m) => m.TabJuegos), {
  ssr: false,
  loading: () => <TabLoadingFallback />,
});
const TabResonanciasFeed = dynamic(() => import('../../components/astral/TabResonanciasFeed').then((m) => m.TabResonanciasFeed), {
  ssr: false,
  loading: () => <TabLoadingFallback variant="feed" />,
});
import { apiFetch } from '../../lib/api';
import { writeSwrCache, readSwrCache } from '../../lib/swr-cache';
import { calculateAstralProfile, getZodiacSymbol } from '../../lib/astrology';
import { extractRealPhotos, isPlaceholderImageUrl } from '../../lib/astral-avatar';
import { toggle432HzDrone, is432HzDronePlaying, triggerHaptic } from '../../lib/sound-effects';
import { getGamificationStats, recordGamificationAction } from '../../lib/gamification';
import { saveOfflineAstralData, isDeviceOnline } from '../../lib/offline-storage';

// ─── PANTALLA DE ESPERA COMPARTIDA ────────────────────────────────────────────
const Sincronizando = () => (
  <div className="flex h-screen items-center justify-center">
    <div className="text-center">
      <div className="w-12 h-12 border-2 border-cyan-500/20 border-t-cyan-500 rounded-full animate-spin mx-auto mb-4" />
      <p className="text-cyan-500 animate-pulse mystic-font text-sm tracking-[0.3em] uppercase">
        Sincronizando con la red...
      </p>
    </div>
  </div>
);

// ─── CONTROLADOR PRINCIPAL ────────────────────────────────────────────────────
export default function Dashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [profile,        setProfile]        = useState(null);
  const [profileError,   setProfileError]   = useState(null);
  const [avatarSrc,      setAvatarSrc]      = useState(null);
  // La pantalla principal predeterminada al ingresar o actualizar es siempre el Perfil ('espejo')
  const [activeTab,      setActiveTab]      = useState('espejo');
  const activeTabRef = useRef(activeTab);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  const [selectedUserId,  setSelectedUserId]  = useState(null);
  const [initialGame,     setInitialGame]     = useState(null);
  const [initialRoomCode, setInitialRoomCode] = useState(null);

  // Estados de Notificaciones Cósmicas In-App y Mensajes No Leídos
  const [notifications,      setNotifications]      = useState([]);
  const [unreadNotifCount,   setUnreadNotifCount]   = useState(0);
  const [unreadMatchesCount, setUnreadMatchesCount] = useState(0);
  const [isNotifDrawerOpen,  setIsNotifDrawerOpen]  = useState(false);

  // Estados de Gamificación, Modo 432Hz y Modo Offline
  const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);
  const [isDroneActive,     setIsDroneActive]     = useState(false);
  const [isOffline,         setIsOffline]         = useState(false);
  const [streakCount,       setStreakCount]       = useState(1);

  // ── Sincronización de gamificación, drone 432Hz y red ───────────────────────
  useEffect(() => {
    const stats = getGamificationStats();
    setStreakCount(stats.streak || 1);
    setIsDroneActive(is432HzDronePlaying());

    // Reanudar audio ambiental 432Hz solo si el usuario lo dejó activado en Ajustes
    const resumeAmbientIfWanted = () => {
      try {
        if (localStorage.getItem('zodia_ambient_audio_enabled') === '1' && !is432HzDronePlaying()) {
          toggle432HzDrone();
        }
      } catch {}
    };
    window.addEventListener('pointerdown', resumeAmbientIfWanted, { once: true });

    const handleDroneEvent = (e) => {
      setIsDroneActive(e.detail?.isPlaying || false);
    };
    window.addEventListener('zodia-drone-change', handleDroneEvent);

    const updateOnline = () => setIsOffline(!navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    setIsOffline(!isDeviceOnline());

    return () => {
      window.removeEventListener('pointerdown', resumeAmbientIfWanted);
      window.removeEventListener('zodia-drone-change', handleDroneEvent);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  // ── Sincronización ligera de mensajes no leídos para el badge de Matches ─────
  useEffect(() => {
    const syncUnreadChats = async () => {
      // Evita duplicar peticiones mientras TabVinculos ya sondea en vivo o la pestaña está oculta
      if (typeof document !== 'undefined' && document.hidden) return;
      if (activeTabRef.current === 'vinculos') return;
      try {
        const res = await apiFetch('/api/vinculos');
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) {
            writeSwrCache('vinculos_list', list);
            const totalUnread = list.reduce((sum, item) => sum + Number(item.unreadCount || 0), 0);
            setUnreadMatchesCount(totalUnread);
          }
        }
      } catch {}
    };
    syncUnreadChats();
    // Pre-calentar Citas y Muro en segundo plano para apertura instantánea al cambiar de pestaña
    const prefetchTimer = setTimeout(() => {
      if (!readSwrCache('feed_posts_all', 60 * 1000)) {
        apiFetch('/api/feed').then(r => r.ok ? r.json() : null).then(d => {
          if (d?.posts) writeSwrCache('feed_posts_all', d.posts);
        }).catch(() => {});
      }
      if (!readSwrCache('eter_deck_Todos_Todos_Todos_0_Todos_Todos', 60 * 1000)) {
        apiFetch('/api/resonances?mode=deck').then(r => r.ok ? r.json() : null).then(d => {
          if (Array.isArray(d)) writeSwrCache('eter_deck_Todos_Todos_Todos_0_Todos_Todos', d);
        }).catch(() => {});
      }
    }, 1200);
    const timer = setInterval(syncUnreadChats, 25000);
    return () => {
      clearTimeout(prefetchTimer);
      clearInterval(timer);
    };
  }, []);

  // ── Sincronización de URL inicial y control de retroceso en móviles ────────
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const userParam = params.get('userId');
      const gameParam = params.get('game');
      const roomParam = params.get('room');

      const validGames = ['zelios', 'chronicles', 'arena', 'ludo', 'trivia', 'escoba'];
      if (gameParam && validGames.includes(gameParam)) {
        setInitialGame(gameParam);
        setActiveTab('juegos');
        if (roomParam) setInitialRoomCode(String(roomParam).trim().toUpperCase().slice(0, 12));
      } else if (tabParam && ['espejo', 'eter', 'vinculos', 'oraculo', 'juegos', 'feed'].includes(tabParam)) {
        setActiveTab(tabParam);
      } else {
        setActiveTab('espejo');
      }

      if (userParam) {
        setSelectedUserId(userParam);
      }

      // Establecer estado inicial en el historial
      if (!window.history.state) {
        window.history.replaceState({ tab: tabParam || 'espejo', userId: userParam || null }, '', window.location.href);
      }
    }
  }, []);

  // Manejar el botón 'Atrás' del móvil (físico o por gestos)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = (event) => {
      const state = event.state;
      if (state && state.userId) {
        setSelectedUserId(state.userId);
        setActiveTab('vinculos');
      } else if (state && state.tab) {
        setSelectedUserId(null);
        setActiveTab(state.tab);
      } else {
        // Al retroceder sin subestado, volver siempre a la página principal: el perfil ('espejo')
        setSelectedUserId(null);
        setActiveTab('espejo');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Cambiar pestaña actualizando el historial para permitir retroceso suave
  const handleSwitchTab = (newTab) => {
    if (newTab === activeTab && !selectedUserId) return;
    if (newTab !== 'juegos') {
      setIsGameActive(false);
      setInitialGame(null);
      setInitialRoomCode(null);
    }
    setSelectedUserId(null);
    setActiveTab(newTab);
    if (typeof window !== 'undefined') {
      const targetUrl = newTab === 'espejo' ? '/zodia/dashboard' : `/zodia/dashboard?tab=${newTab}`;
      window.history.pushState({ tab: newTab }, '', targetUrl);
    }
  };

  const handleSelectUser = (userId) => {
    setIsGameActive(false);
    setSelectedUserId(userId);
    setActiveTab('vinculos');
    if (typeof window !== 'undefined') {
      window.history.pushState({ tab: 'vinculos', userId }, '', `/zodia/dashboard?tab=vinculos&userId=${userId}`);
    }
  };

  const handleOpenGame = (gameId, roomCode = null) => {
    setSelectedUserId(null);
    setInitialGame(gameId);
    setInitialRoomCode(roomCode);
    setActiveTab('juegos');
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams({ tab: 'juegos', game: gameId });
      if (roomCode) params.set('room', roomCode);
      window.history.pushState({ tab: 'juegos', game: gameId }, '', `/zodia/dashboard?${params.toString()}`);
    }
  };

  useEffect(() => {
    let activeUser = session?.user;
    if (!activeUser && typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('zodia_session') || localStorage.getItem('zodia_session');
        if (stored) activeUser = JSON.parse(stored);
      } catch {}
    }

    if (activeUser && typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('zodia_session', JSON.stringify(activeUser));
      } catch {}
    }

    if (status === 'unauthenticated' && !activeUser) {
      window.location.href = '/zodia';
      return;
    }

    if (!activeUser && status !== 'authenticated') return;

    const fetchProfile = async () => {
      try {
        const res = await apiFetch('/api/profile');
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.exists && data.profile) {
            const realPhotos = extractRealPhotos(data.profile.photos, data.profile.user_image);
            const resolvedImg = realPhotos[0] || (!isPlaceholderImageUrl(activeUser?.image) ? activeUser.image : null);
            const mergedProfile = { ...data.profile, user_image: resolvedImg };
            setProfile(mergedProfile);
            setAvatarSrc(resolvedImg);

            // Mantener caché local sincronizada con el perfil real de D1
            if (typeof window !== 'undefined') {
              try {
                const updatedSession = {
                  ...(activeUser || {}),
                  id: data.profile.user_id || activeUser?.id,
                  name: data.profile.user_name || activeUser?.name,
                  dob: data.profile.birth_date || activeUser?.dob,
                  image: resolvedImg || activeUser?.image || null
                };
                sessionStorage.setItem('zodia_session', JSON.stringify(updatedSession));
                localStorage.setItem('zodia_session', JSON.stringify(updatedSession));
              } catch {}
            }
            return;
          }
        }
      } catch (err) {
        console.warn('Advertencia al consultar /api/profile:', err);
      }

      // Si no se obtuvo de la API pero tenemos la sesión del usuario activo:
      if (activeUser) {
        let calculated = null;
        if (activeUser.dob && activeUser.dob.length >= 8 && activeUser.dob !== 'registered') {
          try {
            calculated = calculateAstralProfile(activeUser.dob);
          } catch {}
        }
        setProfile({
          user_id: activeUser.id,
          birth_date: activeUser.dob || '1998-07-15',
          sign: calculated?.sign || 'Capricornio',
          element: calculated?.element || 'Tierra',
          life_path_number: calculated?.lifePath || 9,
          archetype: calculated?.archetype || 'El Ermitaño',
          user_name: activeUser.name,
          user_image: activeUser.image
        });
        setAvatarSrc(activeUser.image);

        // Sincronizar automáticamente en segundo plano con Cloudflare D1 para garantizar visibilidad
        apiFetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: activeUser.name,
            image: activeUser.image,
            dob: activeUser.dob || '1998-07-15'
          })
        }).then(r => r.json()).then(res => {
          if (res?.profile) {
            setProfile(res.profile);
            if (res.profile.user_image) setAvatarSrc(res.profile.user_image);
          }
        }).catch(() => {});
      } else {
        window.location.href = '/zodia';
      }
    };
    fetchProfile();
  }, [status, session]);
  const [isGameActive, setIsGameActive] = useState(false);

  // ── Avatar update (Cloudflare R2) ──────────────────────────────────────────
  const handleAvatarChange = (avatarUrlOrEvent) => {
    if (typeof avatarUrlOrEvent === 'string') {
      setAvatarSrc(avatarUrlOrEvent);
      return;
    }
    const file = avatarUrlOrEvent?.target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const base64 = ev.target.result;
      setAvatarSrc(base64);
    };
    reader.readAsDataURL(file);
  };

  // ── Sincronizar desde Éter ───────────────────────────────────────────────────
  const handleSyncUserFromEter = (userId) => {
    handleSelectUser(userId);
  };

  const handleSignOut = () => {
    try {
      sessionStorage.removeItem('zodia_session');
      localStorage.removeItem('zodia_session');
      document.cookie = 'next-auth.session-token=; path=/; max-age=0; SameSite=Lax';
    } catch {}
    signOut({ callbackUrl: '/zodia' });
  };

  const currentUser = session?.user || (typeof window !== 'undefined' && JSON.parse(sessionStorage.getItem('zodia_session') || localStorage.getItem('zodia_session') || 'null'));

  // ── Guardas de renderizado ─────────────────────────────────────────────────
  if (
    (!currentUser && status === 'loading') ||
    (!currentUser && status === 'unauthenticated') ||
    (!profile && !profileError)
  ) return <Sincronizando />;

  if (profileError) {
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-4">
        <p className="text-red-400 text-sm">{profileError}</p>
        <button
          onClick={() => { window.location.href = '/zodia'; }}
          className="text-cyan-400 text-xs uppercase tracking-widest hover:text-white transition"
        >
          Volver al inicio
        </button>
      </div>
    );
  }

  if (!currentUser) return <Sincronizando />;

  const handleNavigateFromNotif = (url, notif) => {
    if (!url) return;
    if (url.includes('tab=vinculos') && url.includes('userId=')) {
      const match = url.match(/userId=([^&]+)/);
      if (match && match[1]) {
        handleSelectUser(match[1]);
        return;
      }
    }
    if (url.includes('tab=')) {
      const match = url.match(/tab=([^&]+)/);
      if (match && match[1]) {
        handleSwitchTab(match[1]);
        return;
      }
    }
    window.location.href = url;
  };

  // ── Render principal ───────────────────────────────────────────────────────
  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full max-w-xl mx-auto flex flex-col justify-between overflow-hidden relative selection:bg-cyan-500 selection:text-black">
      <AppStarfieldBackground />
      <PWAInstallPrompt />

      {/* Header Fijo Arriba (cristal translúcido sobrio + safe-area para iPhone) */}
      <header className="safe-top safe-x shrink-0 flex justify-between items-center pb-2 border-b border-white/[0.08] bg-[#060912]/50 backdrop-blur-xl z-30">
        <div className="flex items-center gap-2.5">
          <ZodiaLogo size="xs" showText={false} />
          <div>
            <h2 className="mystic-font text-lg sm:text-xl text-white tracking-widest font-extrabold leading-none">
              ZODIA
            </h2>
            <p className="text-[9px] text-slate-400 uppercase tracking-wider font-medium mt-0.5">
              Astrología • Numerología • Conexiones
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Botón Modo Frecuencia 432Hz (Meditación) */}
          <button
            type="button"
            onClick={() => {
              const active = toggle432HzDrone();
              setIsDroneActive(active);
              triggerHaptic('light');
              if (active) recordGamificationAction('zen_432hz');
            }}
            className={`p-2 rounded-xl transition border shadow-sm ${
              isDroneActive
                ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400/60 shadow-[0_0_15px_rgba(6,182,212,0.4)] animate-pulse'
                : 'text-slate-400 hover:text-cyan-300 hover:bg-white/5 border-white/10'
            }`}
            title={isDroneActive ? 'Detener Frecuencia 432Hz' : 'Activar Frecuencia 432Hz (Meditación Astral)'}
          >
            <Headphones size={15} />
          </button>

          {/* Racha Cósmica Diaria (Flame Pill) */}
          <button
            type="button"
            onClick={() => {
              setIsStreakModalOpen(true);
              triggerHaptic('light');
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition shadow-sm text-[11px] font-bold cursor-pointer"
            title="Tu Racha Cósmica & Insignias"
          >
            <Flame size={14} className="text-amber-400 fill-amber-400/30 animate-pulse" />
            <span>{streakCount}d</span>
          </button>

          {/* Badge del Signo Activo del Usuario */}
          {profile?.sign && (
            <div className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/50 border border-cyan-500/30 text-cyan-200 text-[10px] font-semibold backdrop-blur-md shadow-[0_0_12px_rgba(6,182,212,0.15)]">
              <span className="text-amber-300 font-bold">{getZodiacSymbol(profile.sign)}</span>
              <span>{profile.sign}</span>
            </div>
          )}

          {/* Campanita de Notificaciones Cósmicas In-App */}
          <button
            type="button"
            onClick={() => setIsNotifDrawerOpen(true)}
            className="relative p-2 rounded-xl text-slate-300 hover:text-cyan-300 hover:bg-white/5 border border-white/10 hover:border-cyan-500/40 transition shadow-sm"
            title="Señales Cósmicas"
          >
            <Bell size={16} />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1 min-w-[17px] h-[17px] rounded-full bg-cyan-500 text-black text-[9px] font-black flex items-center justify-center shadow-[0_0_10px_#06b6d4] animate-pulse">
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Banner de Modo Offline si no hay conexión */}
      {isOffline && (
        <div className="bg-amber-950/90 border-b border-amber-500/30 px-3 py-1.5 text-[11px] text-amber-200 flex items-center justify-center gap-2 z-40 animate-fadeIn">
          <WifiOff size={13} className="text-amber-400 shrink-0" />
          <span>Modo Astral Offline: tu Carta Natal está disponible localmente.</span>
        </div>
      )}

      {/* Contenido Principal con Scroll Interno Independiente */}
      <main className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden p-1.5 sm:p-2 relative z-10 no-scrollbar">
        {activeTab === 'espejo' && (
          <TabEspejo
            profile={profile}
            user={currentUser}
            avatarSrc={avatarSrc ?? currentUser?.image}
            onAvatarChange={handleAvatarChange}
            onNavigateTab={handleSwitchTab}
            onSignOut={handleSignOut}
            onProfileUpdated={(updatedProfile) => {
              if (!updatedProfile) return;
              setProfile(updatedProfile);
              if (updatedProfile.user_image) setAvatarSrc(updatedProfile.user_image);
            }}
          />
        )}
        {activeTab === 'eter' && (
          <TabEter
            profile={profile}
            onSyncUser={handleSyncUserFromEter}
            userAvatar={avatarSrc ?? currentUser?.image}
          />
        )}
        {activeTab === 'oraculo'  && <TabOraculo profile={profile} />}
        {activeTab === 'vinculos' && (
          <TabVinculos
            selectedUserId={selectedUserId}
            onClearSelection={() => {
              setSelectedUserId(null);
              if (typeof window !== 'undefined') {
                window.history.pushState({ tab: 'vinculos' }, '', '/zodia/dashboard?tab=vinculos');
              }
            }}
            onOpenGame={handleOpenGame}
            profile={profile}
            currentUser={currentUser}
            onUnreadCountChange={setUnreadMatchesCount}
          />
        )}
        {activeTab === 'feed' && (
          <TabResonanciasFeed
            profile={profile}
            currentUser={currentUser}
            onNavigateToUser={(targetId) => handleSelectUser(targetId)}
          />
        )}
        {activeTab === 'juegos' && (
          <TabJuegos
            profile={profile}
            initialGame={initialGame}
            initialRoomCode={initialRoomCode}
            onGameActiveChange={setIsGameActive}
          />
        )}
      </main>

      {/* Nav Inferior cristal translúcido en su propio espacio (siempre visible fuera de un juego activo) */}
      {!(activeTab === 'juegos' && isGameActive) && (
        <footer className="safe-bottom safe-x shrink-0 w-full pt-1.5 z-30 bg-[#060912]/55 backdrop-blur-2xl border-t border-white/[0.08]">
          <BottomNav activeTab={activeTab} setActiveTab={handleSwitchTab} unreadMatchesCount={unreadMatchesCount} />
        </footer>
      )}

      {/* Gestor de Notificaciones Móviles y Toasts en Tiempo Real */}
      <NotificationManager
        onNavigate={handleNavigateFromNotif}
        onNavigateToChat={(targetUserId) => {
          handleSelectUser(targetUserId);
        }}
        onNotificationsUpdate={(notifs, count) => {
          setNotifications(notifs);
          setUnreadNotifCount(count);
        }}
      />

      {/* Centro de Notificaciones In-App Cósmico */}
      <NotificationCenterDrawer
        isOpen={isNotifDrawerOpen}
        onClose={() => setIsNotifDrawerOpen(false)}
        notifications={notifications}
        unreadCount={unreadNotifCount}
        onRefresh={async () => {
          try {
            const res = await apiFetch('/api/notifications');
            if (res.ok) {
              const data = await res.json();
              setNotifications(data.notifications || []);
              setUnreadNotifCount(data.unreadCount || 0);
            }
          } catch {}
        }}
        onNavigate={handleNavigateFromNotif}
      />

      {/* Altar de Racha Cósmica e Insignias de Consciencia */}
      <CosmicStreakModal
        isOpen={isStreakModalOpen}
        onClose={() => setIsStreakModalOpen(false)}
      />
    </div>
  );
}
