"use client";
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { 
  Sparkles, Flame, Mountain, Wind, Droplets, Filter, ArrowRight, 
  MapPin, Heart, MessageCircle, X, Star, Shield, RotateCcw, 
  Zap, Search, ChevronRight, Check, Compass, SlidersHorizontal, Info, Eye,
  Play, Video, CheckCircle2, Sun, Quote, Flag
} from 'lucide-react';
import { getZodiacSymbol, ZODIAC_DETAILS } from '../../lib/astrology';
import { getAstralAvatarDataUri, resolveAstralImage, extractRealPhotos } from '../../lib/astral-avatar';
import { generateAstrologicalIcebreakers, DATING_INTERESTS } from '../../lib/dating';
import { apiFetch } from '../../lib/api';
import { readSwrCache, writeSwrCache } from '../../lib/swr-cache';
import { ZodiacBadge } from './ZodiacBadge';
import { MatchCelebrationModal } from './MatchCelebrationModal';
import { AstralPortalModal } from './AstralPortalModal';
import { AstralIcebreakerAssistant } from './AstralIcebreakerAssistant';
import { BlindDateModal } from './BlindDateModal';
import { AstralStoriesRail } from './AstralStoriesRail';
import { AstralSynastryModal } from './AstralSynastryModal';
import { DailyPickModal } from './DailyPickModal';
import { ReportUserModal } from '../ui/ReportUserModal';
import { ViewportPortal } from '../ui/ViewportPortal';
import { showAppToast } from '../ui/ToastProvider';
import { playSwipeLikeSound, playSwipePassSound, playSuperlikeSound } from '../../lib/sound-effects';

export const TabEter = ({ profile, onSyncUser, userAvatar }) => {
  // Modo de visualización: 'swipe' (Tarjetas) | 'likes' (Bandeja Te dieron Like) | 'radar' (Cuadrícula)
  const [viewMode, setViewMode] = useState('swipe');

  // Listados de perfiles y contador de Likes recibidos
  const [candidates, setCandidates] = useState([]);
  const [incomingLikesCount, setIncomingLikesCount] = useState(0);
  const [superlikesRemaining, setSuperlikesRemaining] = useState(1);
  const [superlikesLimit, setSuperlikesLimit] = useState(1);
  const [noteModalTarget, setNoteModalTarget] = useState(null); // { candidate, promptRef, defaultType }
  const [likeNoteText, setLikeNoteText] = useState('');
  const [isSendingNote, setIsSendingNote] = useState(false);
  const [isRewinding, setIsRewinding] = useState(false);
  const [isResettingPasses, setIsResettingPasses] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados del Deck de Swipe
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [mediaProgress, setMediaProgress] = useState(0); // Progreso de 0 a 100%
  const [isHoldingMedia, setIsHoldingMedia] = useState(false); // Pausa al presionar
  const [swipedHistory, setSwipedHistory] = useState([]); // para Deshacer
  const [swipeDirection, setSwipeDirection] = useState(null); // 'left' | 'right' | 'up'

  // Drag / Touch gestures para Swipe
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // Filtros del Radar
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedElement, setSelectedElement] = useState('Todos');
  const [selectedSign, setSelectedSign] = useState('Todos');
  const [selectedIntent, setSelectedIntent] = useState('Todos');
  const [minAffinity, setMinAffinity] = useState(0);
  const [selectedLocationScope, setSelectedLocationScope] = useState('Todos'); // 'Todos' | 'ciudad'
  const [selectedLifePath, setSelectedLifePath] = useState('Todos');
  const [selectedInterest, setSelectedInterest] = useState('');
  const [onlyRealPhotos, setOnlyRealPhotos] = useState(false);
  const [selectedAgeRange, setSelectedAgeRange] = useState('Todos'); // 'Todos' | '18-24' | '25-30' | '31-40' | '40+'
  const [showQuickFilters, setShowQuickFilters] = useState(false);

  // Modales
  const [selectedCandidate, setSelectedCandidate] = useState(null); // Perfil completo
  const [candidateModalTab, setCandidateModalTab] = useState('perfil'); // 'perfil' | 'signo'
  const [matchData, setMatchData] = useState(null); // Modal de celebración de match
  const [icebreakerModalCandidate, setIcebreakerModalCandidate] = useState(null); // Modal de rompehielos rápido
  const [isBlindDateOpen, setIsBlindDateOpen] = useState(false); // Modal de Cita a Ciegas Cósmica
  const [isDailyPickOpen, setIsDailyPickOpen] = useState(false); // Modal de Destino del Día
  const [dailyPickData, setDailyPickData] = useState(null);
  const [loadingDailyPick, setLoadingDailyPick] = useState(false);
  const [synastryCandidate, setSynastryCandidate] = useState(null); // Modal de Sinastría Cósmica Profunda
  const [reportTarget, setReportTarget] = useState(null);

  // Generador nativo de respaldo astral según signo/elemento (sin placeholders externos)
  const getCandidateFallbackPhoto = (candidate, variant = 'card') => {
    return getAstralAvatarDataUri({
      name: candidate?.name || 'Sintonizador',
      sign: candidate?.sign || 'Cosmos',
      element: candidate?.element || 'Éter',
      variant
    });
  };

  // Consultar contador de Likes / Superlikes recibidos pendientes de Match
  const fetchIncomingLikesCount = async () => {
    try {
      const res = await apiFetch('/api/interactions');
      if (res.ok) {
        const data = await res.json();
        if (typeof data.incomingLikesCount === 'number') {
          setIncomingLikesCount(data.incomingLikesCount);
        }
        if (typeof data.superlikesRemaining === 'number') {
          setSuperlikesRemaining(data.superlikesRemaining);
        }
        if (typeof data.superlikesLimit === 'number') {
          setSuperlikesLimit(data.superlikesLimit);
        }
      }
    } catch {}
  };

  // Cargar candidatos con caché SWR instantánea (0 ms al volver a Citas) + refresco silencioso
  const fetchCandidates = async () => {
    const apiMode = viewMode === 'likes' ? 'likes' : (viewMode === 'radar' ? 'radar' : 'deck');
    const cacheKey = `eter_${apiMode}_${selectedElement}_${selectedSign}_${selectedIntent}_${minAffinity}_${selectedLocationScope}_${selectedLifePath}_${selectedInterest}_${onlyRealPhotos ? '1' : '0'}_${selectedAgeRange}${searchQuery.trim() ? `_${searchQuery.trim()}` : ''}`;
    const cached = readSwrCache(cacheKey);

    if (cached && Array.isArray(cached) && cached.length > 0) {
      setCandidates(cached);
      if (apiMode === 'likes') setIncomingLikesCount(cached.length);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const params = new URLSearchParams();
      params.append('mode', apiMode);
      if (selectedElement !== 'Todos') params.append('element', selectedElement);
      if (selectedSign !== 'Todos') params.append('sign', selectedSign);
      if (selectedIntent !== 'Todos') params.append('intent', selectedIntent);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (minAffinity > 0) params.append('minScore', minAffinity);
      if (selectedLocationScope === 'ciudad') params.append('locationScope', 'ciudad');
      if (selectedLifePath !== 'Todos') params.append('lifePath', selectedLifePath);
      if (selectedInterest.trim()) params.append('interest', selectedInterest.trim());
      if (onlyRealPhotos) params.append('onlyPhotos', '1');
      if (selectedAgeRange !== 'Todos') {
        if (selectedAgeRange === '18-24') { params.append('minAge', '18'); params.append('maxAge', '24'); }
        else if (selectedAgeRange === '25-30') { params.append('minAge', '25'); params.append('maxAge', '30'); }
        else if (selectedAgeRange === '31-40') { params.append('minAge', '31'); params.append('maxAge', '40'); }
        else if (selectedAgeRange === '40+') { params.append('minAge', '40'); params.append('maxAge', '99'); }
      }

      const res = await apiFetch(`/api/resonances?${params.toString()}`);
      if (!res.ok) {
        throw new Error('Error al conectar con la red de citas.');
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      writeSwrCache(cacheKey, list);
      setCandidates(list);
      if (apiMode === 'likes') {
        setIncomingLikesCount(list.length);
      }
      if (!cached) {
        setSwipedHistory([]);
        setCurrentIndex(0);
        setMediaIndex(0);
        setMediaProgress(0);
      }
    } catch (err) {
      if (!cached) setError(err.message || 'No se pudo alcanzar la red astral.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCandidates();
    if (viewMode !== 'likes') {
      fetchIncomingLikesCount();
    }
  }, [viewMode, selectedElement, selectedSign, selectedIntent, minAffinity, selectedLocationScope, selectedLifePath, selectedInterest, onlyRealPhotos, selectedAgeRange]);

  const fetchDailyPick = async () => {
    setLoadingDailyPick(true);
    try {
      const res = await apiFetch('/api/daily-pick');
      if (res.ok) {
        const data = await res.json();
        setDailyPickData(data);
      }
    } catch {} finally {
      setLoadingDailyPick(false);
    }
  };

  // Precargar la foto del siguiente perfil para que el swipe sea instantáneo
  useEffect(() => {
    const nextCand = candidates[currentIndex + 1];
    if (!nextCand || typeof window === 'undefined') return;
    const nextUrl = resolveAstralImage(nextCand, 'card');
    if (nextUrl && !nextUrl.startsWith('data:')) {
      const img = new window.Image();
      img.src = nextUrl;
    }
  }, [candidates, currentIndex]);

  // Manejar Like / Pass / Superlike (con nota opcional tipo Hinge)
  const handleInteraction = async (type, candidateOverride = null, extraMeta = {}) => {
    const targetCandidate = candidateOverride || candidates[currentIndex];
    if (!targetCandidate) return;

    if (type === 'superlike' && superlikesRemaining <= 0) {
      showAppToast(
        superlikesLimit < 2
          ? 'Ya usaste tu Superlike de hoy. Con racha de 3 días desbloqueas 2 diarios.'
          : 'Ya usaste tus 2 Superlikes de hoy. Vuelve mañana.',
        'warning'
      );
      return;
    }

    // Reproducir feedback sonoro sensorial inmediato
    if (type === 'like') {
      playSwipeLikeSound();
    } else if (type === 'pass') {
      playSwipePassSound();
    } else if (type === 'superlike') {
      playSuperlikeSound();
    }

    // Animación de salida en Swipe
    if (!candidateOverride) {
      setSwipeDirection(type === 'like' ? 'right' : type === 'superlike' ? 'up' : 'left');
      setSwipedHistory(prev => [...prev, { candidate: targetCandidate, index: currentIndex, type }]);
    }

    let didMatch = false;

    try {
      const res = await apiFetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: targetCandidate.id,
          type,
          note: extraMeta.note || '',
          promptRef: extraMeta.promptRef || ''
        })
      });
      const data = await res.json();

      if (res.status === 429 && data?.code === 'SUPERLIKE_LIMIT') {
        setSuperlikesRemaining(0);
        if (typeof data.superlikesLimit === 'number') setSuperlikesLimit(data.superlikesLimit);
        setSwipeDirection(null);
        showAppToast(data.error || 'Ya usaste tu Superlike diario.', 'warning');
        return;
      }

      if (res.ok && type === 'superlike') {
        setSuperlikesRemaining(prev => Math.max(0, prev - 1));
      }

      if (targetCandidate.likedMe && (data.isMatch || type === 'pass')) {
        setIncomingLikesCount(prev => Math.max(0, prev - 1));
      }

      // Si es un match mutuo, abrir celebración y excluir de citas futuras
      if (data.isMatch) {
        didMatch = true;
        setMatchData({
          candidate: targetCandidate,
          userProfile: profile,
          userAvatar: userAvatar || profile?.user_image
        });
        // Un Match confirmado no debe poder deshacerse con Rewind
        setSwipedHistory(prev => prev.filter(item => item.candidate.id !== targetCandidate.id));
        setCandidates(prev => prev.filter(c => c.id !== targetCandidate.id));
      } else if (candidateOverride) {
        if (viewMode === 'likes') {
          setCandidates(prev => prev.filter(c => c.id !== targetCandidate.id));
        } else {
          setCandidates(prev => prev.map(c => c.id === targetCandidate.id ? { ...c, myInteraction: type } : c));
        }
      }
    } catch (err) {
      console.error("Error al registrar interacción:", err);
    }

    // Avanzar a la siguiente tarjeta tras la animación (si no se removió ya por Match)
    setTimeout(() => {
      setSwipeDirection(null);
      setDragOffset({ x: 0, y: 0 });
      setMediaIndex(0);
      setMediaProgress(0);
      if (!candidateOverride && !didMatch) {
        setCurrentIndex(prev => prev + 1);
      }
    }, 280);
  };

  // Deshacer última tarjeta (persistiendo en D1)
  const handleRewind = async () => {
    if (swipedHistory.length === 0 || currentIndex === 0 || isRewinding) return;
    const lastSwiped = swipedHistory[swipedHistory.length - 1];
    setIsRewinding(true);
    try {
      const res = await apiFetch(`/api/interactions?targetUserId=${encodeURIComponent(lastSwiped.candidate.id)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setSwipedHistory(prev => prev.slice(0, -1));
        setCurrentIndex(lastSwiped.index);
        setMediaIndex(0);
        setMediaProgress(0);
        fetchIncomingLikesCount();
      }
    } catch (err) {
      console.error("Error al deshacer interacción:", err);
    } finally {
      setIsRewinding(false);
    }
  };

  // Reiniciar descartes ('pass') en D1 para volver a ver perfiles descartados
  const handleResetPasses = async () => {
    if (isResettingPasses) return;
    setIsResettingPasses(true);
    try {
      await apiFetch('/api/interactions?action=reset_passes', { method: 'DELETE' });
      await fetchCandidates();
      await fetchIncomingLikesCount();
    } catch (err) {
      console.error("Error al reiniciar descartes:", err);
    } finally {
      setIsResettingPasses(false);
    }
  };

  // Navegación de multimedia (video / fotos) dentro de la tarjeta
  const handleNextMedia = (e, totalItems) => {
    if (e?.stopPropagation) e.stopPropagation();
    setMediaIndex(prev => (prev + 1) % totalItems);
    setMediaProgress(0);
  };

  const handlePrevMedia = (e, totalItems) => {
    if (e?.stopPropagation) e.stopPropagation();
    setMediaIndex(prev => (prev - 1 + totalItems) % totalItems);
    setMediaProgress(0);
  };

  // Gestos táctiles y ratón para arrastrar tarjeta (Swipe nativo estilo Tinder)
  const handleTouchStart = (e) => {
    const touch = e.touches ? e.touches[0] : e;
    dragStartRef.current = { 
      x: touch.clientX, 
      y: touch.clientY, 
      time: Date.now() 
    };
    setIsDragging(true);
  };

  const handleTouchMove = (e) => {
    if (!isDragging || !dragStartRef.current) return;
    const touch = e.touches ? e.touches[0] : e;
    const deltaX = touch.clientX - dragStartRef.current.x;
    const deltaY = touch.clientY - dragStartRef.current.y;
    setDragOffset({ x: deltaX, y: deltaY });
  };

  const handleTouchEnd = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    setIsHoldingMedia(false);

    const touch = e.changedTouches ? e.changedTouches[0] : e;
    const totalDist = Math.hypot(dragOffset.x, dragOffset.y);
    const duration = Date.now() - (dragStartRef.current?.time || Date.now());

    // 1. Si fue un toque corto y sin desplazamiento (< 8px y < 250ms), es cambio de multimedia (Story)
    if (totalDist < 8 && duration < 250 && mediaList.length > 1) {
      const cardRect = e.currentTarget?.getBoundingClientRect?.() || { left: 0, width: window.innerWidth };
      const clickX = (touch?.clientX || 0) - cardRect.left;
      const isLeft = clickX < cardRect.width * 0.35;

      if (isLeft) {
        setMediaIndex(prev => (prev - 1 + mediaList.length) % mediaList.length);
      } else {
        setMediaIndex(prev => (prev + 1) % mediaList.length);
      }
      setMediaProgress(0);
      setDragOffset({ x: 0, y: 0 });
      return;
    }

    // 2. Umbral de confirmación de swipe rápido (80px horizontal o -70px vertical)
    const thresholdX = 80;
    const thresholdY = -70;

    if (dragOffset.x > thresholdX) {
      handleInteraction('like');
    } else if (dragOffset.x < -thresholdX) {
      handleInteraction('pass');
    } else if (dragOffset.y < thresholdY && Math.abs(dragOffset.x) < 60) {
      handleInteraction('superlike');
    } else {
      // Regreso elástico mediante física de resorte (spring-back)
      setDragOffset({ x: 0, y: 0 });
    }
  };

  // Candidato actual en el modo Swipe
  const currentCandidate = candidates[currentIndex];

  // Lista multimedia: Prioridad 1 = Video de presentación; Prioridad 2 = Fotos subidas a la galería
  const mediaList = useMemo(() => {
    if (!currentCandidate) return [];
    const fallbackPhoto = getCandidateFallbackPhoto(currentCandidate);
    const items = [];

    // 1. PRIORIDAD MÁXIMA: Mini Video de presentación (si tiene uno subido)
    if (currentCandidate.video_url) {
      items.push({ type: 'video', url: currentCandidate.video_url });
    }

    // 2. PRIORIDAD DE FOTOS: Las imágenes reales subidas por el usuario, o su tarjeta astral nativa si aún no sube foto
    const realPhotos = extractRealPhotos(currentCandidate.photos, currentCandidate.image);
    const cleanPhotos = realPhotos.length > 0 ? realPhotos : [fallbackPhoto];

    cleanPhotos.forEach(photoUrl => {
      items.push({ type: 'image', url: photoUrl });
    });

    return items.length > 0 ? items : [{ type: 'image', url: fallbackPhoto }];
  }, [currentCandidate]);

  // Resetear índice y progreso al cambiar de candidato
  useEffect(() => {
    setMediaIndex(0);
    setMediaProgress(0);
  }, [currentIndex]);

  // Temporizador de avance automático cada 5 segundos (estilo Stories)
  useEffect(() => {
    if (isDragging || isHoldingMedia || mediaList.length <= 1) return;

    const intervalTime = 50; // ms
    const totalDuration = 5000; // 5 segundos
    const step = (intervalTime / totalDuration) * 100;

    const timer = setInterval(() => {
      setMediaProgress(prev => {
        if (prev >= 100) {
          setMediaIndex(curr => (curr + 1) % mediaList.length);
          return 0;
        }
        return prev + step;
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [isDragging, isHoldingMedia, mediaList.length, mediaIndex]);

  return (
    <div className="h-full flex flex-col justify-between animate-fadeIn px-1 sm:px-2">
      {/* ── BARRA SUPERIOR DE MODOS (SWIPE VS RADAR) Y ACCESOS RÁPIDOS ── */}
      <div className="flex items-center justify-between gap-1.5 p-1 rounded-2xl bg-black/60 border border-white/10 backdrop-blur-xl mb-2 shrink-0 max-w-sm sm:max-w-md mx-auto w-full">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <button
            onClick={() => setViewMode('swipe')}
            className={`flex-1 py-1.5 sm:py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              viewMode === 'swipe'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Sparkles size={13} className="shrink-0" />
            <span className="truncate">Sintonía</span>
          </button>
          <button
            onClick={() => setViewMode('likes')}
            className={`flex-1 py-1.5 sm:py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 relative ${
              viewMode === 'likes'
                ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-[0_0_20px_rgba(236,72,153,0.45)]'
                : 'text-gray-400 hover:text-white'
            }`}
            title="Ver quién te dio Like o Superlike"
          >
            <Heart size={13} className={`shrink-0 ${incomingLikesCount > 0 ? 'fill-pink-400 text-pink-300' : ''}`} />
            <span className="truncate">Likes</span>
            {incomingLikesCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-extrabold leading-tight ${
                viewMode === 'likes'
                  ? 'bg-black/40 text-white'
                  : 'bg-pink-500 text-white shadow-[0_0_10px_rgba(236,72,153,0.8)] animate-pulse'
              }`}>
                {incomingLikesCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setViewMode('radar')}
            className={`flex-1 py-1.5 sm:py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              viewMode === 'radar'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-[0_0_20px_rgba(168,85,247,0.4)]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Compass size={13} className="shrink-0" />
            <span className="truncate">Radar</span>
          </button>
        </div>

        {/* Acceso Rápido a Destino del Día */}
        <button
          type="button"
          onClick={() => {
            setIsDailyPickOpen(true);
            if (!dailyPickData) fetchDailyPick();
          }}
          className="px-2 py-1.5 sm:py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 hover:text-white text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
          title="Destino del Día"
        >
          <Star size={13} className="fill-amber-300 text-amber-300" />
          <span className="hidden xs:inline">Hoy</span>
        </button>

        {/* Acceso Rápido a Cita a Ciegas Cósmica */}
        <button
          type="button"
          onClick={() => setIsBlindDateOpen(true)}
          className="px-2.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-purple-950/90 to-cyan-950/90 hover:from-purple-900 hover:to-cyan-900 border border-purple-400/40 text-purple-200 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 shrink-0"
          title="Cita a Ciegas Astral (5 min)"
        >
          <Sparkles size={13} className="text-amber-300 animate-spin" />
          <span className="hidden xs:inline">Cita a Ciegas</span>
          <span className="xs:hidden">Ciega</span>
        </button>

        {/* Filtros Cósmicos, Geográficos y de Edad */}
        <button
          onClick={() => setShowQuickFilters(prev => !prev)}
          className={`p-1.5 sm:p-2 rounded-xl transition border text-xs flex items-center justify-center shrink-0 ${
            showQuickFilters || selectedLocationScope !== 'Todos' || onlyRealPhotos || selectedAgeRange !== 'Todos' || minAffinity > 0 || selectedElement !== 'Todos'
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
              : 'bg-black/50 text-gray-400 hover:text-white border-white/10'
          }`}
          title="Filtros cósmicos y preferencias de sintonía"
        >
          <SlidersHorizontal size={14} />
          {(selectedLocationScope !== 'Todos' || onlyRealPhotos || selectedAgeRange !== 'Todos' || minAffinity > 0 || selectedElement !== 'Todos') && (
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse ml-0.5" />
          )}
        </button>
      </div>

      {/* ── PANEL DESPLEGABLE DE FILTROS RÁPIDOS (AFINIDAD, ELEMENTO, DISTANCIA & EDAD) ── */}
      {showQuickFilters && (
        <div className="glass-panel p-3 mb-2 rounded-2xl border border-cyan-500/30 space-y-2.5 max-w-sm sm:max-w-md mx-auto w-full animate-fadeIn shadow-2xl">
          {/* Filtro por Afinidad Mínima */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-gray-300">
              <span className="flex items-center gap-1 text-cyan-300">
                <Sparkles size={12} className="text-cyan-400" /> Afinidad Mínima:
              </span>
              <span className="text-cyan-400 font-mono text-[10px]">
                {minAffinity === 0 ? 'Cualquier afinidad' : `Desde ${minAffinity}% de resonancia`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {[
                { label: 'Todas', val: 0 },
                { label: '🔥 >60%', val: 60 },
                { label: '✨ >75%', val: 75 },
                { label: '💎 >85%', val: 85 }
              ].map(item => (
                <button
                  key={item.val}
                  onClick={() => setMinAffinity(item.val)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap ${
                    minAffinity === item.val
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-black shadow-[0_0_10px_rgba(6,182,212,0.5)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filtro por Elemento Astral */}
          <div className="space-y-1 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between text-[11px] font-bold text-gray-300">
              <span className="flex items-center gap-1 text-amber-300">
                <Filter size={12} className="text-amber-400" /> Elemento Astral:
              </span>
              <span className="text-amber-400 font-mono text-[10px]">
                {selectedElement}
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {[
                { name: 'Todos', label: 'Todos' },
                { name: 'Fuego', label: '🔥 Fuego' },
                { name: 'Tierra', label: '🌱 Tierra' },
                { name: 'Aire', label: '💨 Aire' },
                { name: 'Agua', label: '🌊 Agua' }
              ].map(el => (
                <button
                  key={el.name}
                  onClick={() => setSelectedElement(el.name)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap ${
                    selectedElement === el.name
                      ? 'bg-amber-500 text-black shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {el.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filtro real por Ciudad & Calidad de Perfil */}
          <div className="space-y-1.5 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between text-[11px] font-bold text-gray-300">
              <span className="flex items-center gap-1 text-cyan-300">
                <MapPin size={12} className="text-cyan-400" /> Alcance & Fotos:
              </span>
              <span className="text-cyan-400 font-mono text-[10px]">
                {selectedLocationScope === 'ciudad' ? 'Solo tu ciudad' : 'Cualquier ciudad'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedLocationScope('Todos')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap cursor-pointer ${
                  selectedLocationScope === 'Todos'
                    ? 'bg-cyan-500 text-black shadow-[0_0_10px_rgba(6,182,212,0.5)]'
                    : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                }`}
              >
                Todo el mapa
              </button>
              <button
                type="button"
                onClick={() => setSelectedLocationScope('ciudad')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap cursor-pointer ${
                  selectedLocationScope === 'ciudad'
                    ? 'bg-cyan-500 text-black shadow-[0_0_10px_rgba(6,182,212,0.5)]'
                    : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                }`}
              >
                Mi ciudad
              </button>
              <button
                type="button"
                onClick={() => setOnlyRealPhotos(prev => !prev)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap cursor-pointer border ${
                  onlyRealPhotos
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-black/50 text-gray-400 hover:text-white border-white/10'
                }`}
              >
                {onlyRealPhotos ? '✓ Solo foto real' : 'Solo foto real'}
              </button>
            </div>
          </div>

          {/* Filtros avanzados de Conectar: Signo, Camino de Vida e Interés */}
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
            <select
              value={selectedSign}
              onChange={(e) => setSelectedSign(e.target.value)}
              className="rounded-lg bg-black/60 border border-white/10 px-2 py-1.5 text-[10px] text-white outline-none focus:border-cyan-400"
              aria-label="Filtrar por signo"
            >
              <option value="Todos">Todos los signos</option>
              {['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'].map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={selectedLifePath}
              onChange={(e) => setSelectedLifePath(e.target.value)}
              className="rounded-lg bg-black/60 border border-white/10 px-2 py-1.5 text-[10px] text-white outline-none focus:border-cyan-400"
              aria-label="Filtrar por camino de vida"
            >
              <option value="Todos">Cualquier Camino</option>
              {[1,2,3,4,5,6,7,8,9,11,22,33].map(n => (
                <option key={n} value={String(n)}>Camino {n}</option>
              ))}
            </select>

            <input
              type="text"
              value={selectedInterest}
              onChange={(e) => setSelectedInterest(e.target.value)}
              placeholder="Interés (ej. Música, Tarot...)"
              className="col-span-2 rounded-lg bg-black/60 border border-white/10 px-2.5 py-1.5 text-[10px] text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
            />
          </div>

          {/* Filtro por Rango de Edad */}
          <div className="space-y-1 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between text-[11px] font-bold text-gray-300">
              <span className="flex items-center gap-1 text-purple-300">
                <Sparkles size={12} className="text-purple-400" /> Rango de Edad:
              </span>
              <span className="text-purple-400 font-mono text-[10px]">
                {selectedAgeRange === 'Todos' ? 'Todas las edades' : `${selectedAgeRange} años`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {['Todos', '18-24', '25-30', '31-40', '40+'].map(age => (
                <button
                  key={age}
                  onClick={() => setSelectedAgeRange(age)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition whitespace-nowrap ${
                    selectedAgeRange === age
                      ? 'bg-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.5)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {age === 'Todos' ? 'Todas' : `${age}`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODO A: TARJETAS DESLIZABLES (SWIPE / DATING DECK)                    */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {viewMode === 'swipe' && (
        <div className="flex-1 min-h-0 flex flex-col justify-between items-center w-full max-w-sm sm:max-w-md mx-auto select-none">
          {loading ? (
            <div className="w-full h-[64vh] max-h-[520px] my-auto rounded-3xl glass-panel p-5 flex flex-col justify-end space-y-3 animate-pulse">
              <div className="flex-1 rounded-2xl bg-white/[0.04]" />
              <div className="space-y-2">
                <div className="h-5 w-40 rounded-full bg-white/10" />
                <div className="h-3 w-28 rounded-full bg-white/5" />
                <div className="h-3 w-56 rounded-full bg-white/5" />
              </div>
              <div className="flex justify-center gap-4 pt-2">
                <div className="h-12 w-12 rounded-full bg-white/10" />
                <div className="h-14 w-14 rounded-full bg-white/10" />
                <div className="h-12 w-12 rounded-full bg-white/10" />
              </div>
            </div>
          ) : !currentCandidate ? (
            <div className="glass-panel p-6 sm:p-8 text-center space-y-3 border border-cyan-500/20 my-auto">
              <div className="w-14 h-14 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto text-cyan-400">
                <Sparkles size={26} className="animate-spin" />
              </div>
              <h3 className="mystic-font text-lg sm:text-xl text-white">Has explorado las sintonías disponibles</h3>
              <p className="text-xs text-gray-300 max-w-sm mx-auto font-light leading-relaxed">
                Los perfiles que ya evaluaste quedan guardados para no repetirse. Puedes volver a revisar tus descartes o explorar el Radar Cósmico.
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap gap-2 justify-center pt-2">
                {(selectedLocationScope !== 'Todos' || onlyRealPhotos || selectedAgeRange !== 'Todos' || minAffinity > 0 || selectedElement !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLocationScope('Todos');
                      setOnlyRealPhotos(false);
                      setSelectedAgeRange('Todos');
                      setMinAffinity(0);
                      setSelectedElement('Todos');
                      setSelectedSign('Todos');
                      setSelectedIntent('Todos');
                    }}
                    className="px-5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Filter size={14} /> Ampliar filtros
                  </button>
                )}
                {swipedHistory.length > 0 && (
                  <button
                    onClick={handleRewind}
                    disabled={isRewinding}
                    className="px-5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
                  >
                    <RotateCcw size={14} className={isRewinding ? 'animate-spin' : ''} />
                    Deshacer último
                  </button>
                )}
                {incomingLikesCount > 0 && (
                  <button
                    onClick={() => setViewMode('likes')}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(236,72,153,0.4)]"
                  >
                    <Heart size={14} className="fill-current" /> Ver {incomingLikesCount} Like{incomingLikesCount > 1 ? 's' : ''} recibido{incomingLikesCount > 1 ? 's' : ''}
                  </button>
                )}
                <button
                  onClick={handleResetPasses}
                  disabled={isResettingPasses}
                  className="btn-mystic px-5 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                >
                  <RotateCcw size={14} className={isResettingPasses ? 'animate-spin' : ''} />
                  {isResettingPasses ? 'Restaurando...' : 'Volver a ver descartados'}
                </button>
                <button
                  onClick={() => setViewMode('radar')}
                  className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-2 border border-white/10 transition"
                >
                  <Compass size={14} /> Abrir Radar Cósmico
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col justify-between items-center w-full select-none">
              {/* Contenedor del Mazo de Tarjetas (Stacking Deck con Proporción Retrato) */}
              <div className="relative w-full flex-1 aspect-[3/4] sm:aspect-[4/5] min-h-[380px] max-h-[580px] sm:max-h-[640px] h-[58vh] sm:h-[64vh]">
                
                {/* 1. Tarjeta Subyacente en el Mazo (Siguiente Candidato) */}
                {candidates[currentIndex + 1] && (
                  <div
                    className="absolute inset-0 rounded-2xl sm:rounded-3xl overflow-hidden pointer-events-none border border-white/10 shadow-2xl transition-all duration-300"
                    style={{
                      transform: `scale(${0.94 + Math.min(0.06, Math.abs(dragOffset.x) / 700)}) translateY(${Math.max(0, 10 - Math.abs(dragOffset.x) * 0.05)}px)`,
                      opacity: 0.55 + Math.min(0.45, Math.abs(dragOffset.x) / 200)
                    }}
                  >
                    <img
                      src={resolveAstralImage(candidates[currentIndex + 1], 'card')}
                      alt={candidates[currentIndex + 1].name}
                      onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(candidates[currentIndex + 1], 'card'); }}
                      className="w-full h-full object-cover object-[center_18%] filter brightness-75 select-none"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                  </div>
                )}

                {/* 2. Tarjeta Superior Activa (Gesto Táctil Swipe Nativo) */}
                <div
                  className="relative w-full h-full rounded-2xl sm:rounded-3xl overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing shadow-[0_20px_50px_rgba(0,0,0,0.9)] border border-white/15"
                  style={{
                    transform: swipeDirection === 'right'
                      ? 'translate3d(140%, 0, 0) rotate(18deg)'
                      : swipeDirection === 'left'
                        ? 'translate3d(-140%, 0, 0) rotate(-18deg)'
                        : swipeDirection === 'up'
                          ? 'translate3d(0, -140%, 0) scale(1.05)'
                          : isDragging
                            ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.07}deg) scale(${1 - Math.min(0.04, (Math.abs(dragOffset.x) + Math.abs(dragOffset.y)) / 3000)})`
                            : dragOffset.x !== 0 || dragOffset.y !== 0
                              ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.07}deg)`
                              : undefined,
                    transition: isDragging
                      ? 'none'
                      : 'transform 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.28s ease',
                    opacity: swipeDirection ? 0 : 1
                  }}
                  onMouseDown={handleTouchStart}
                  onMouseMove={handleTouchMove}
                  onMouseUp={handleTouchEnd}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                >
                  {/* Contenido Multimedia (Video prioritario o Fotos en rotación) */}
                  {mediaList[mediaIndex]?.type === 'video' ? (
                    <video
                      key={mediaList[mediaIndex]?.url}
                      src={mediaList[mediaIndex]?.url}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover object-[center_18%] pointer-events-none"
                    />
                  ) : (
                    <img
                      src={mediaList[mediaIndex]?.url || currentCandidate.image}
                      alt={currentCandidate.name}
                      onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(currentCandidate); }}
                      className="w-full h-full object-cover object-[center_18%] pointer-events-none select-none transition-all duration-300"
                      loading="eager"
                    />
                  )}

                  {/* Badge flotante de Mini Video */}
                  {mediaList[mediaIndex]?.type === 'video' && (
                    <div className="absolute top-6 left-3 sm:left-4 z-20">
                      <span className="px-2.5 py-1 rounded-full bg-black/75 border border-sky-400/60 backdrop-blur-md text-sky-300 font-extrabold text-[10px] flex items-center gap-1 shadow-md animate-pulse">
                        <Play size={10} className="fill-sky-300" /> Mini Video 5s
                      </span>
                    </div>
                  )}

                  {/* Degradados de fondo para legibilidad */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent pointer-events-none" />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-transparent pointer-events-none h-20" />

                  {/* Sello LIKE / CONEXIÓN dinámico con opacidad y escala progresiva */}
                  {dragOffset.x > 15 && (
                    <div 
                      className="absolute top-8 left-8 border-4 border-emerald-400 text-emerald-400 font-black text-xl sm:text-2xl uppercase px-4 py-1 rounded-2xl rotate-[-15deg] shadow-[0_0_35px_rgba(52,211,153,0.9)] pointer-events-none z-30"
                      style={{
                        opacity: Math.min(1, Math.max(0, (dragOffset.x - 15) / 60)),
                        transform: `rotate(-15deg) scale(${0.85 + Math.min(0.25, dragOffset.x / 200)})`
                      }}
                    >
                      LIKE 💚
                    </div>
                  )}

                  {/* Sello PASAR dinámico */}
                  {dragOffset.x < -15 && (
                    <div 
                      className="absolute top-8 right-8 border-4 border-rose-500 text-rose-500 font-black text-xl sm:text-2xl uppercase px-4 py-1 rounded-2xl rotate-[15deg] shadow-[0_0_35px_rgba(244,63,94,0.9)] pointer-events-none z-30"
                      style={{
                        opacity: Math.min(1, Math.max(0, (-dragOffset.x - 15) / 60)),
                        transform: `rotate(15deg) scale(${0.85 + Math.min(0.25, -dragOffset.x / 200)})`
                      }}
                    >
                      PASAR ❌
                    </div>
                  )}

                  {/* Sello SUPERLIKE dinámico */}
                  {dragOffset.y < -15 && Math.abs(dragOffset.x) < 60 && (
                    <div 
                      className="absolute top-12 left-1/2 -translate-x-1/2 border-4 border-purple-400 text-purple-300 font-black text-xl sm:text-2xl uppercase px-4 py-1 rounded-2xl shadow-[0_0_35px_rgba(192,132,252,0.9)] pointer-events-none z-30"
                      style={{
                        opacity: Math.min(1, Math.max(0, (-dragOffset.y - 15) / 55)),
                        transform: `translateX(-50%) scale(${0.85 + Math.min(0.25, -dragOffset.y / 180)})`
                      }}
                    >
                      SUPERLIKE ⭐
                    </div>
                  )}

                  {/* Barras de progreso superiores (estilo Instagram Stories, cada 5 segundos) */}
                  {mediaList.length > 1 && (
                    <div className="absolute top-2.5 inset-x-3 sm:inset-x-4 flex gap-1.5 z-30 pointer-events-none">
                      {mediaList.map((item, idx) => {
                        const isPast = idx < mediaIndex;
                        const isCurrent = idx === mediaIndex;
                        return (
                          <div key={idx} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden backdrop-blur-sm">
                            <div
                              className="h-full bg-white rounded-full transition-all duration-75 ease-linear shadow-[0_0_8px_#ffffff]"
                              style={{
                                width: isPast ? '100%' : isCurrent ? `${mediaProgress}%` : '0%'
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Insignia Flotante Superior Izquierda: Ubicación / Distancia real */}
                  {(currentCandidate.distanceKm != null || currentCandidate.location) && (
                    <div className="absolute top-5 left-3 sm:left-4 z-20">
                      <div className="px-2.5 py-1 rounded-full bg-black/70 border border-cyan-400/40 backdrop-blur-md text-cyan-200 text-[10px] sm:text-xs font-semibold flex items-center gap-1 shadow-md">
                        <MapPin size={11} className="text-cyan-400" />
                        <span>
                          {currentCandidate.distanceKm != null
                            ? `a ${currentCandidate.distanceKm} km`
                            : currentCandidate.location.split('(')[0].trim()}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Insignia Flotante Superior Derecha: % de Afinidad Cósmica + Disparador de Sinastría */}
                  <div className="absolute top-5 right-3 sm:right-4 z-20 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSynastryCandidate(currentCandidate);
                      }}
                      className="px-2.5 py-1 rounded-full bg-black/75 hover:bg-cyan-950/80 border border-cyan-400/60 hover:border-cyan-300 backdrop-blur-md text-cyan-300 font-extrabold text-[11px] sm:text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(6,182,212,0.4)] transition active:scale-95 cursor-pointer"
                      title="Ver cálculo de Sinastría Cósmica Profunda"
                    >
                      <Sparkles size={12} className="text-amber-400 animate-spin" />
                      <span>{currentCandidate.affinity}</span>
                      <span className="text-[9px] font-semibold text-cyan-200 bg-cyan-500/20 px-1 py-0.5 rounded">Sinastría ✨</span>
                    </button>
                  </div>

                  {/* Información del Candidato (Inferior) */}
                  <div className="absolute bottom-0 inset-x-0 p-3.5 sm:p-5 z-20 space-y-2 pointer-events-none bg-gradient-to-t from-black/95 via-black/80 to-transparent pt-12">
                    {/* Indicador si esta persona ya te dio Like o Superlike (incluye su nota) */}
                    {currentCandidate.likedMe && (
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-pink-500/90 via-purple-600/90 to-amber-500/90 border border-white/30 text-white text-[10px] sm:text-[11px] font-extrabold shadow-[0_0_20px_rgba(236,72,153,0.6)]">
                          {currentCandidate.likedMeType === 'superlike' ? (
                            <>
                              <Star size={12} className="fill-amber-300 text-amber-200" />
                              <span>¡Te envió un Superlike Cósmico!</span>
                            </>
                          ) : (
                            <>
                              <Heart size={12} className="fill-white text-white" />
                              <span>Le gustó tu energía • ¡Sintoniza para hacer Match!</span>
                            </>
                          )}
                        </div>
                        {currentCandidate.likedMeNote && (
                          <div className="rounded-xl bg-black/75 border border-pink-400/40 px-2.5 py-1.5 text-[11px] text-pink-100 backdrop-blur-md">
                            <span className="font-semibold text-pink-300">💬 </span>
                            “{currentCandidate.likedMeNote}”
                          </div>
                        )}
                      </div>
                    )}

                    {/* Fila principal: Avatar circular al principio del nombre + Datos + Botonera */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
                        {/* ── CÍRCULO DE FOTO DE PERFIL (BUEN TAMAÑO Y NÍTIDO) ── */}
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCandidate(currentCandidate);
                          }}
                          className="relative shrink-0 cursor-pointer group/avatar transition-transform active:scale-95 pointer-events-auto"
                          title="Ver perfil cósmico completo"
                        >
                          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full p-[2px] bg-gradient-to-tr from-cyan-400 via-sky-300 to-purple-500 shadow-[0_0_20px_rgba(6,182,212,0.6)] group-hover/avatar:shadow-[0_0_30px_rgba(6,182,212,0.9)] group-hover/avatar:scale-105 transition-all">
                            <div className="w-full h-full rounded-full overflow-hidden bg-black border border-black/80">
                              <img
                                src={resolveAstralImage(currentCandidate, 'avatar')}
                                alt={currentCandidate.name}
                                onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(currentCandidate, 'avatar'); }}
                                className="w-full h-full object-cover object-[center_18%]"
                              />
                            </div>
                          </div>
                          {/* Insignia zodiacal anclada al avatar */}
                          <div 
                            className="absolute -bottom-1 -right-1 cursor-pointer transition-transform hover:scale-110 active:scale-95"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCandidateModalTab('signo');
                              setSelectedCandidate(currentCandidate);
                            }}
                            title="Ver panel del signo astral"
                          >
                            <ZodiacBadge sign={currentCandidate.sign} size="xs" className="border border-black shadow-md" />
                          </div>
                        </div>

                        {/* ── DATOS DEL CANDIDATO ── */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h2 
                              onClick={(e) => {
                                e.stopPropagation();
                                setCandidateModalTab('perfil');
                                setSelectedCandidate(currentCandidate);
                              }}
                              className="text-xl sm:text-2xl font-extrabold text-white mystic-font drop-shadow-md leading-tight truncate cursor-pointer hover:text-cyan-300 transition pointer-events-auto"
                              title="Ver descripción de perfil"
                            >
                              {currentCandidate.name}
                            </h2>
                            {currentCandidate.is_verified && (
                              <span className="inline-flex items-center text-cyan-400 shrink-0" title="Perfil Cósmico Verificado">
                                <CheckCircle2 size={17} className="fill-cyan-500 text-black drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
                              </span>
                            )}
                            {currentCandidate.age && (
                              <span className="text-base sm:text-xl font-light text-gray-200 shrink-0">
                                {currentCandidate.age}
                              </span>
                            )}
                            {currentCandidate.activity && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold border shrink-0 ${
                                currentCandidate.activity.level === 'online'
                                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                  : currentCandidate.activity.level === 'today'
                                    ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                                    : 'bg-white/10 border-white/15 text-gray-300'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  currentCandidate.activity.level === 'online'
                                    ? 'bg-emerald-400'
                                    : currentCandidate.activity.level === 'today'
                                      ? 'bg-cyan-400'
                                      : 'bg-gray-400'
                                }`} />
                                {currentCandidate.activity.label}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-gray-300 mt-0.5 font-light flex-wrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCandidateModalTab('signo');
                                setSelectedCandidate(currentCandidate);
                              }}
                              className="text-cyan-400 font-semibold hover:underline flex items-center gap-0.5 pointer-events-auto"
                              title="Ver panel del signo astral"
                            >
                              <span>{currentCandidate.sign}</span>
                            </button>
                            <span>•</span>
                            <span className="text-amber-400 font-semibold">{currentCandidate.element}</span>
                            {currentCandidate.location && (
                              <>
                                <span>•</span>
                                <span className="inline-flex items-center gap-0.5 text-gray-300 truncate">
                                  <MapPin size={10} className="text-cyan-400 shrink-0" />
                                  <span>{currentCandidate.location.split('(')[0].trim()}</span>
                                  {currentCandidate.distanceKm != null && (
                                    <span className="text-cyan-300 font-semibold ml-0.5">({currentCandidate.distanceKm} km)</span>
                                  )}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* ── BOTONERA DE HERRAMIENTAS ── */}
                      <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                        {/* Botón Sinastría Profunda */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSynastryCandidate(currentCandidate);
                          }}
                          className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-purple-600/90 to-indigo-600/90 hover:from-purple-500 hover:to-indigo-500 text-white border border-purple-300/40 transition shadow-md flex items-center gap-1 text-[10px] sm:text-xs font-bold active:scale-95"
                          title="Calcular Sinastría Profunda"
                        >
                          <Sparkles size={12} className="text-amber-300" />
                          <span className="hidden xs:inline">Sinastría</span>
                        </button>

                        {/* Botón de inspeccionar información */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCandidateModalTab('perfil');
                            setSelectedCandidate(currentCandidate);
                          }}
                          className="p-2 sm:p-2.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border border-white/20 transition shadow-lg shrink-0 active:scale-95"
                          title="Ver perfil completo y signo"
                        >
                          <Info size={16} className="sm:w-[18px] sm:h-[18px]" />
                        </button>
                      </div>
                    </div>

                  {/* Motivo breve de compatibilidad astral */}
                  {currentCandidate.compatibilityReason && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-950/60 border border-cyan-400/30 text-[10px] sm:text-[11px] font-medium text-cyan-100 backdrop-blur-sm max-w-full">
                      <Sparkles size={11} className="text-amber-300 shrink-0" />
                      <span className="truncate">{currentCandidate.compatibilityReason}</span>
                    </div>
                  )}

                  {/* Prompt astral destacado (toca para responder con nota tipo Hinge) */}
                  {Array.isArray(currentCandidate.prompts) && currentCandidate.prompts.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLikeNoteText('');
                        setNoteModalTarget({
                          candidate: currentCandidate,
                          promptRef: currentCandidate.prompts[0].question,
                          defaultType: 'like'
                        });
                      }}
                      className="pointer-events-auto w-full text-left px-2.5 py-1.5 rounded-xl bg-black/65 hover:bg-black/80 border border-white/15 hover:border-cyan-400/50 backdrop-blur-md transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-[9px] uppercase tracking-wider text-cyan-300 font-bold truncate">
                          {currentCandidate.prompts[0].question}
                        </span>
                        <span className="block text-[11px] text-white truncate">
                          {currentCandidate.prompts[0].answer}
                        </span>
                      </div>
                      <span className="px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 text-[9px] font-bold shrink-0">
                        Comentar
                      </span>
                    </button>
                  )}

                  {/* Bio corta */}
                  {currentCandidate.bio && (
                    <p className="text-[11px] sm:text-xs text-gray-200 line-clamp-1 sm:line-clamp-2 leading-snug font-light italic drop-shadow">
                      "{currentCandidate.bio}"
                    </p>
                  )}

                  {/* Tags de intereses / pasiones */}
                  {currentCandidate.interests && currentCandidate.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1 sm:gap-1.5 pt-0.5 items-center">
                      {currentCandidate.interests.slice(0, 3).map((tag, i) => {
                        const isShared = currentCandidate.sharedInterests?.includes(tag);
                        return (
                          <span
                            key={i}
                            className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-medium backdrop-blur-sm flex items-center gap-1 border ${
                              isShared
                                ? 'bg-cyan-500/30 border-cyan-400 text-white shadow-[0_0_8px_rgba(6,182,212,0.4)]'
                                : 'bg-black/50 border-white/15 text-gray-300'
                            }`}
                          >
                            {isShared && <Sparkles size={8} className="text-amber-300" />}
                            {tag}
                          </span>
                        );
                      })}
                      {currentCandidate.sharedInterests && currentCandidate.sharedInterests.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[8px] sm:text-[9px] font-bold text-emerald-300">
                          +{currentCandidate.sharedInterests.length * 4}% afín
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ── BOTONERA FLOTANTE DE INTERACCIONES DE CITAS ── */}
              <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 pt-1.5 pb-0.5 w-full max-w-sm sm:max-w-md px-1 shrink-0 z-20">
                {/* 1. Deshacer (persistido en D1) */}
                <button
                  onClick={handleRewind}
                  disabled={swipedHistory.length === 0 || currentIndex === 0 || isRewinding}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/70 border border-amber-500/40 text-amber-400 flex items-center justify-center hover:scale-110 active:scale-95 disabled:opacity-30 transition shadow-md"
                  title="Deshacer última acción"
                >
                  <RotateCcw size={16} className={isRewinding ? 'animate-spin' : ''} />
                </button>

                {/* 2. Pasar (Dislike) */}
                <button
                  onClick={() => handleInteraction('pass')}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-black/80 border-2 border-rose-500 text-rose-400 flex items-center justify-center hover:scale-110 active:scale-95 transition shadow-[0_0_20px_rgba(244,63,94,0.4)]"
                  title="Pasar perfil"
                >
                  <X size={22} className="sm:w-6 sm:h-6" />
                </button>

                {/* 3. SuperLike / Crush Cósmico (cuota diaria ligada a racha) */}
                <button
                  onClick={() => handleInteraction('superlike')}
                  className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-600 border border-purple-400 text-white flex items-center justify-center hover:scale-110 active:scale-95 transition shadow-[0_0_20px_rgba(168,85,247,0.5)] ${
                    superlikesRemaining <= 0 ? 'opacity-50' : ''
                  }`}
                  title={`SuperLike Cósmico (${superlikesRemaining}/${superlikesLimit} hoy)`}
                >
                  <Star size={17} className="fill-current" />
                  <span className={`absolute -top-1 -right-1 min-w-[16px] h-[16px] px-0.5 rounded-full text-[9px] font-black flex items-center justify-center border border-black ${
                    superlikesRemaining > 0 ? 'bg-amber-400 text-black' : 'bg-slate-700 text-slate-300'
                  }`}>
                    {superlikesRemaining}
                  </span>
                </button>

                {/* 4. Sintonizar / Like */}
                <button
                  onClick={() => handleInteraction('like')}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-500 border-2 border-emerald-400 text-white flex items-center justify-center hover:scale-110 active:scale-95 transition shadow-[0_0_25px_rgba(16,185,129,0.5)]"
                  title="Sintonizar (Like)"
                >
                  <Heart size={22} className="fill-current sm:w-6 sm:h-6" />
                </button>

                {/* 5. Like con nota directa */}
                <button
                  onClick={() => {
                    setLikeNoteText('');
                    setNoteModalTarget({
                      candidate: currentCandidate,
                      promptRef: '',
                      defaultType: 'like'
                    });
                  }}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/70 border border-cyan-400/50 text-cyan-300 flex items-center justify-center hover:scale-110 active:scale-95 transition shadow-md"
                  title="Enviar Like con nota personal"
                >
                  <MessageCircle size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODO LIKES: BANDEJA DE QUIÉNES TE DIERON LIKE O SUPERLIKE             */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {viewMode === 'likes' && (
        <div className="space-y-4 max-w-2xl mx-auto w-full pb-6">
          <div className="glass-panel p-4 rounded-2xl border border-pink-500/30 bg-gradient-to-r from-pink-950/40 via-[#100b24] to-purple-950/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-pink-500 to-amber-500 flex items-center justify-center text-white shadow-[0_0_20px_rgba(236,72,153,0.4)] shrink-0">
                <Heart size={20} className="fill-current" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mystic-font tracking-wide">
                  Sintonías Recibidas
                </h3>
                <p className="text-[11px] text-gray-300 font-light">
                  Personas reales que ya vibraron con tu perfil. Corresponde para crear un Match instantáneo.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-pink-500/20 border border-pink-400/40 text-pink-200 text-xs font-extrabold shrink-0">
              {candidates.length}
            </span>
          </div>

          {loading ? (
            <div className="glass-panel p-12 text-center">
              <div className="w-10 h-10 border-2 border-pink-500/20 border-t-pink-500 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-pink-300 text-xs tracking-widest uppercase font-semibold animate-pulse">
                Consultando tus admiradores astrales...
              </p>
            </div>
          ) : candidates.length === 0 ? (
            <div className="glass-panel p-8 text-center space-y-3 border border-white/10">
              <div className="w-12 h-12 rounded-full bg-pink-500/10 border border-pink-500/30 flex items-center justify-center mx-auto text-pink-400">
                <Sparkles size={22} />
              </div>
              <h4 className="mystic-font text-base text-white">Aún no tienes Likes pendientes</h4>
              <p className="text-xs text-gray-400 max-w-xs mx-auto font-light leading-relaxed">
                Completa tu perfil con fotos reales desde tu dispositivo y sigue explorando el Éter para atraer nuevas resonancias.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('swipe')}
                className="btn-mystic px-5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Sparkles size={14} /> Volver a Sintonía
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {candidates.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCandidate(c)}
                  className="glass-panel overflow-hidden border border-pink-500/30 hover:border-pink-400/70 transition-all cursor-pointer group flex flex-col justify-between rounded-2xl shadow-[0_0_25px_rgba(236,72,153,0.15)]"
                >
                  <div className="relative aspect-[3/4] sm:aspect-[4/5] w-full overflow-hidden bg-black">
                    <img
                      src={resolveAstralImage(c, 'card')}
                      alt={c.name}
                      onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(c, 'card'); }}
                      className="w-full h-full object-cover object-[center_18%] group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0c0e19] via-transparent to-transparent" />

                    {/* Etiqueta Superlike o Like */}
                    <div className={`absolute top-3 left-3 px-2.5 py-1 rounded-full backdrop-blur-md text-[10px] font-extrabold flex items-center gap-1 shadow-md border ${
                      c.likedMeType === 'superlike'
                        ? 'bg-gradient-to-r from-amber-500/90 to-purple-600/90 border-amber-300/60 text-white'
                        : 'bg-pink-600/85 border-pink-300/50 text-white'
                    }`}>
                      {c.likedMeType === 'superlike' ? (
                        <><Star size={11} className="fill-amber-200 text-amber-200" /> Superlike Cósmico</>
                      ) : (
                        <><Heart size={11} className="fill-white" /> Le gustas</>
                      )}
                    </div>

                    {/* Afinidad + Sinastría */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSynastryCandidate(c);
                      }}
                      className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/75 hover:bg-cyan-950/80 border border-cyan-400/50 text-cyan-300 font-extrabold text-[11px] flex items-center gap-1 shadow-md transition"
                    >
                      <Sparkles size={11} className="text-amber-300" />
                      <span>{c.affinity}</span>
                    </button>

                    <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2.5">
                      <img
                        src={resolveAstralImage(c, 'avatar')}
                        alt={c.name}
                        onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(c, 'avatar'); }}
                        className="w-10 h-10 rounded-full object-cover border-2 border-pink-400 shrink-0 bg-black"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-extrabold text-white drop-shadow truncate">
                            {c.name}{c.age ? `, ${c.age}` : ''}
                          </span>
                          <ZodiacBadge sign={c.sign} size="xs" />
                        </div>
                        <p className="text-[10px] text-pink-200 font-medium drop-shadow truncate">
                          {c.sign} • Elemento {c.element}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      {c.likedMeNote && (
                        <div className="rounded-xl bg-pink-500/10 border border-pink-400/35 px-2.5 py-2 text-[11px] text-pink-100 leading-snug">
                          {c.likedMePromptRef && (
                            <span className="block text-[9px] uppercase tracking-wider text-pink-300/90 font-semibold mb-0.5 truncate">
                              En “{c.likedMePromptRef}”
                            </span>
                          )}
                          <span>“{c.likedMeNote}”</span>
                        </div>
                      )}
                      <p className="text-xs text-gray-300 line-clamp-2 italic font-light">
                        "{c.bio || 'Sintonizando el cosmos en busca de conexiones reales.'}"
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInteraction('pass', c);
                        }}
                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-950/60 text-gray-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/40 text-xs font-semibold transition flex items-center justify-center gap-1"
                        title="Descartar"
                      >
                        <X size={14} /> Pasar
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInteraction('like', c);
                        }}
                        className="flex-1 py-2 rounded-xl bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500 hover:opacity-95 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(236,72,153,0.4)] transition"
                      >
                        <Heart size={14} className="fill-current" /> ¡Hacer Match!
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODO B: RADAR ASTRAL (CUADRÍCULA CON FILTROS Y BÚSQUEDA)              */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {viewMode === 'radar' && (
        <div className="space-y-4">
          {/* ── HISTORIAS EFÍMERAS EN EL RADAR (STORIES 24H) ── */}
          <div className="max-w-sm sm:max-w-md mx-auto w-full">
            <AstralStoriesRail currentUser={profile} profile={profile} compact={true} />
          </div>

          {/* ── BANNER DESTACADO: CITAS A CIEGAS CÓSMICAS (BLIND DATING) ── */}
          <div className="max-w-sm sm:max-w-md mx-auto w-full">
            <button
              type="button"
              onClick={() => setIsBlindDateOpen(true)}
              className="w-full p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-purple-950/80 via-[#120c26] to-cyan-950/80 border border-purple-500/40 hover:border-cyan-400/60 transition-all flex items-center justify-between gap-3 shadow-[0_0_25px_rgba(168,85,247,0.2)] hover:shadow-[0_0_30px_rgba(6,182,212,0.3)] group active:scale-98 cursor-pointer text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-cyan-400 flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform shadow-md">
                  <Sparkles size={20} className="animate-spin-slow" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white mystic-font uppercase tracking-wider">
                      Cita a Ciegas Astral
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-300 text-[9px] font-extrabold tracking-wider border border-cyan-400/30">
                      5 MIN
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-300 font-light">
                    Conecta por energía y sinastría antes de revelar la foto
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-1 text-cyan-300 group-hover:text-white transition">
                <span className="text-xs font-bold hidden sm:inline">Entrar</span>
                <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          </div>

          {/* Barra de Búsqueda y Filtros Rápidos */}
          <div className="glass-panel p-4 space-y-3 border border-cyan-500/20">
            {/* Input de Búsqueda */}
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchCandidates()}
                placeholder="Buscar por nombre, signo, ciudad o interés..."
                className="w-full bg-black/50 border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder:text-gray-500 focus:border-cyan-400 outline-none transition shadow-inner"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    fetchCandidates();
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Filtros por Elemento */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold pr-1 flex items-center gap-1">
                <Filter size={11} /> Elemento:
              </span>
              {[
                { name: 'Todos', icon: null },
                { name: 'Fuego', icon: <Flame size={12} className="text-amber-400" /> },
                { name: 'Tierra', icon: <Mountain size={12} className="text-emerald-400" /> },
                { name: 'Aire', icon: <Wind size={12} className="text-cyan-400" /> },
                { name: 'Agua', icon: <Droplets size={12} className="text-indigo-400" /> },
              ].map((f) => (
                <button
                  key={f.name}
                  onClick={() => setSelectedElement(f.name)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition flex items-center gap-1 whitespace-nowrap ${
                    selectedElement === f.name
                      ? 'bg-cyan-500 text-black shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {f.icon} {f.name}
                </button>
              ))}
            </div>

            {/* Filtros por Intención */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold pr-1">
                Intención:
              </span>
              {['Todos', 'Citas y Pareja', 'Conexión Casual', 'Amistad Cósmica'].map((intent) => (
                <button
                  key={intent}
                  onClick={() => setSelectedIntent(intent)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition whitespace-nowrap ${
                    selectedIntent === intent
                      ? 'bg-purple-600/30 text-purple-300 border border-purple-400/50'
                      : 'bg-black/40 text-gray-400 hover:text-white border border-white/5'
                  }`}
                >
                  {intent}
                </button>
              ))}
            </div>

            {/* Filtros por Distancia */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold pr-1 flex items-center gap-1">
                <MapPin size={11} className="text-cyan-400" /> Distancia:
              </span>
              {['Todos', '5', '10', '25', '50'].map((dist) => (
                <button
                  key={dist}
                  onClick={() => setSelectedDistance(dist)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap ${
                    selectedDistance === dist
                      ? 'bg-cyan-500 text-black shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {dist === 'Todos' ? 'Sin límite' : `${dist} km`}
                </button>
              ))}
            </div>

            {/* Filtros por Edad */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold pr-1 flex items-center gap-1">
                <Sparkles size={11} className="text-purple-400" /> Edad:
              </span>
              {['Todos', '18-24', '25-30', '31-40', '40+'].map((age) => (
                <button
                  key={age}
                  onClick={() => setSelectedAgeRange(age)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap ${
                    selectedAgeRange === age
                      ? 'bg-purple-600 text-white shadow-[0_0_12px_rgba(168,85,247,0.4)]'
                      : 'bg-black/50 text-gray-400 hover:text-white border border-white/10'
                  }`}
                >
                  {age === 'Todos' ? 'Todas' : age}
                </button>
              ))}
            </div>
          </div>

          {/* Listado en Cuadrícula (Grid) */}
          {loading ? (
            <div className="glass-panel p-12 text-center">
              <div className="w-10 h-10 border-2 border-cyan-500/20 border-t-cyan-500 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-cyan-400 text-xs tracking-widest uppercase">Escaneando radar...</p>
            </div>
          ) : candidates.length === 0 ? (
            <div className="glass-panel p-8 text-center text-gray-400 text-xs">
              No se encontraron sintonías con los filtros seleccionados.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {candidates.map((c) => {
                const candidateImage = resolveAstralImage(c, 'card');

                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCandidate(c)}
                    className="glass-panel overflow-hidden border border-white/10 hover:border-cyan-500/50 transition-all cursor-pointer group flex flex-col justify-between rounded-2xl shadow-lg"
                  >
                    {/* Imagen y badges */}
                    <div className="relative aspect-[3/4] sm:aspect-[4/5] w-full overflow-hidden bg-black">
                      <img
                        src={candidateImage}
                        alt={c.name}
                        onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(c); }}
                        className="w-full h-full object-cover object-[center_18%] group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0c0e19] via-transparent to-transparent" />
                      
                      {/* Badge Distancia / Ubicación */}
                      {(c.distanceKm != null || c.location) && (
                        <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/70 border border-white/20 backdrop-blur-md text-cyan-200 text-[10px] font-semibold flex items-center gap-1">
                          <MapPin size={10} className="text-cyan-400" />
                          {c.distanceKm != null ? `a ${c.distanceKm} km` : c.location.split('(')[0].trim()}
                        </div>
                      )}

                      {/* Badge Mini Video si tiene video subido */}
                      {c.video_url && (
                        <div className="absolute top-9 left-3 px-2 py-0.5 rounded-full bg-black/75 border border-sky-400/50 backdrop-blur-md text-sky-300 text-[9px] font-bold flex items-center gap-1 shadow-md">
                          <Play size={9} className="fill-sky-300" /> Video
                        </div>
                      )}

                      {/* Badge Afinidad Interactivo (Sinastría) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSynastryCandidate(c);
                        }}
                        className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/75 hover:bg-cyan-950/80 border border-cyan-400/50 hover:border-cyan-300 backdrop-blur-md text-cyan-300 font-extrabold text-[11px] flex items-center gap-1 shadow-md transition active:scale-95"
                        title="Calcular Sinastría Profunda"
                      >
                        <Sparkles size={11} className="text-amber-300 animate-spin" />
                        <span>{c.affinity}</span>
                      </button>

                      {/* Badge Perfil: Avatar Circular de buen tamaño al principio del nombre */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2.5">
                        <div className="w-11 h-11 rounded-full p-[1.5px] bg-gradient-to-tr from-cyan-400 via-sky-300 to-purple-500 shadow-lg shrink-0">
                          <div className="w-full h-full rounded-full overflow-hidden bg-black">
                            <img
                              src={resolveAstralImage(c, 'avatar')}
                              alt={c.name}
                              onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(c, 'avatar'); }}
                              className="w-full h-full object-cover object-[center_18%]"
                            />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold text-white drop-shadow truncate">
                              {c.name}{c.age ? `, ${c.age}` : ''}
                            </span>
                            <ZodiacBadge sign={c.sign} size="xs" />
                          </div>
                          <p className="text-[10px] text-cyan-300 font-medium drop-shadow truncate">
                            {c.sign} • Elemento {c.element}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Cuerpo de la tarjeta */}
                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-[11px] text-gray-400 mb-1.5 flex-wrap">
                          <span className="text-cyan-400">{c.sign}</span>
                          <span>•</span>
                          <span className="text-amber-400">{c.element}</span>
                          {c.location && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[130px] flex items-center gap-0.5">
                                <MapPin size={10} className="text-cyan-400 shrink-0" />
                                {c.location.split('(')[0].trim()}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-xs text-gray-300 line-clamp-2 italic font-light">
                          "{c.bio || 'Buscando almas afines para compartir momentos astrales.'}"
                        </p>
                      </div>

                      {/* Botones de acción rápida */}
                      <div className="flex items-center gap-1.5 pt-2 border-t border-white/5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (c.myInteraction !== 'like' && c.myInteraction !== 'superlike') {
                              handleInteraction('like', c);
                            }
                          }}
                          disabled={c.myInteraction === 'like' || c.myInteraction === 'superlike'}
                          className={`flex-1 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1 shadow-md transition ${
                            c.myInteraction === 'like' || c.myInteraction === 'superlike'
                              ? 'bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 cursor-default'
                              : c.likedMe
                                ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500'
                                : 'btn-mystic'
                          }`}
                        >
                          {c.myInteraction === 'like' || c.myInteraction === 'superlike' ? (
                            <><Check size={14} /> Sintonizado</>
                          ) : c.likedMe ? (
                            <><Heart size={14} className="fill-current" /> ¡Hacer Match!</>
                          ) : (
                            <><Heart size={14} className="fill-current" /> Sintonizar</>
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSynastryCandidate(c);
                          }}
                          className="p-2 rounded-xl bg-purple-950/50 hover:bg-purple-900/70 text-purple-300 hover:text-white border border-purple-400/40 transition flex items-center justify-center shadow-sm"
                          title="Calcular Sinastría Profunda"
                        >
                          <Sparkles size={15} className="text-amber-300" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setIcebreakerModalCandidate(c);
                          }}
                          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-300 border border-white/10 transition flex items-center justify-center shadow-sm"
                          title="Enviar rompehielos"
                        >
                          <Zap size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: INSPECCIONAR PERFIL COMPLETO (PORTAL CENTRADO AISLADO)          */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <AstralPortalModal
        isOpen={Boolean(selectedCandidate)}
        onClose={() => setSelectedCandidate(null)}
        maxWidth="max-w-md"
      >
        {selectedCandidate && (
          <div className="space-y-4">
            {/* Header del modal */}
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
                <Sparkles size={14} /> Perfil Astral
              </span>
              <button
                onClick={() => setSelectedCandidate(null)}
                className="text-gray-400 hover:text-white p-1 rounded-full bg-white/5 hover:bg-white/10 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Avatar y Datos Principales */}
            <div className="text-center space-y-2">
              <div className="relative inline-block">
                <img
                  src={resolveAstralImage(selectedCandidate, 'avatar')}
                  alt={selectedCandidate.name}
                  onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(selectedCandidate, 'avatar'); }}
                  className="w-24 h-24 rounded-full border-2 border-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.4)] object-cover object-[center_18%] bg-black mx-auto"
                />
                <ZodiacBadge sign={selectedCandidate.sign} size="md" className="absolute -bottom-1 -right-1 border-2 border-black" />
              </div>

              <h3 className="text-2xl font-bold mystic-font text-white">
                {selectedCandidate.name}{selectedCandidate.age ? `, ${selectedCandidate.age}` : ''}
              </h3>
              <p className="text-xs text-cyan-300 font-semibold">
                {selectedCandidate.sign} • Elemento {selectedCandidate.element}
              </p>

              <div className="flex justify-center items-center gap-2 pt-1">
                {selectedCandidate.location && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-gray-300 text-xs">
                    <MapPin size={12} className="text-cyan-400" /> {selectedCandidate.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-xs">
                  {selectedCandidate.affinity} Afinidad
                </span>
              </div>
            </div>

            {/* Selector de Pestañas: 1. Descripción de Perfil | 2. Panel del Signo Astral */}
            <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => setCandidateModalTab('perfil')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  candidateModalTab === 'perfil'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Info size={13} className="text-cyan-300" />
                <span>Perfil & Pasiones</span>
              </button>
              <button
                type="button"
                onClick={() => setCandidateModalTab('signo')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  candidateModalTab === 'signo'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Sparkles size={13} className="text-amber-300" />
                <span>Signo Astral: {selectedCandidate.sign}</span>
              </button>
            </div>

            {/* Contenido según pestaña activa */}
            {candidateModalTab === 'signo' ? (
              <div className="space-y-3 animate-fadeIn">
                {/* Cómo ama en las citas */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-pink-950/40 via-purple-950/30 to-black/70 border border-pink-500/30 space-y-1.5 shadow-lg">
                  <div className="flex items-center gap-1.5 text-pink-300 font-bold text-xs uppercase tracking-wider">
                    <Heart size={14} className="fill-pink-400 text-pink-400" />
                    <span>Cómo ama {selectedCandidate.sign} en las citas</span>
                  </div>
                  <p className="text-gray-100 text-xs leading-relaxed italic font-light">
                    "{ZODIAC_DETAILS[selectedCandidate.sign]?.loveDescription || 'Conexión guiada por la autenticidad y la búsqueda de complicidad cósmica.'}"
                  </p>
                </div>

                {/* Regente Planetario & Modalidad */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-0.5">
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Regente Planetario</span>
                    <span className="text-white font-semibold text-xs flex items-center gap-1.5">
                      <Sun size={13} className="text-amber-400" />
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.ruler || 'Cosmos'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-0.5">
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Modalidad</span>
                    <span className="text-cyan-300 font-semibold text-xs flex items-center gap-1.5">
                      <Compass size={13} className="text-cyan-400" />
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.modality || 'Armónica'}
                    </span>
                  </div>
                </div>

                {/* Mantra Sagrado */}
                {ZODIAC_DETAILS[selectedCandidate.sign]?.mantra && (
                  <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-400/20 text-center">
                    <span className="text-[9px] text-purple-300 font-mono uppercase tracking-widest block mb-0.5">Mantra Sagrado</span>
                    <p className="text-xs text-purple-100 font-medium italic">
                      "{ZODIAC_DETAILS[selectedCandidate.sign]?.mantra}"
                    </p>
                  </div>
                )}

                {/* Esencia y Personalidad */}
                {ZODIAC_DETAILS[selectedCandidate.sign]?.personality && (
                  <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                    <span className="text-[10px] text-cyan-300 uppercase tracking-wider block font-bold">
                      Esencia & Personalidad
                    </span>
                    <p className="text-gray-300 text-xs leading-relaxed font-light">
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.personality}
                    </p>
                  </div>
                )}

                {/* Luz y Sombra */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-emerald-950/20 border border-emerald-400/30 space-y-1">
                    <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1">
                      <Sparkles size={11} /> Luz
                    </span>
                    <p className="text-emerald-100 leading-snug text-[11px]">
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.luz || 'Generosidad, lealtad y autenticidad'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-950/20 border border-rose-400/30 space-y-1">
                    <span className="text-[10px] text-rose-400 font-bold uppercase tracking-wider flex items-center gap-1">
                      <Shield size={11} /> Desafío
                    </span>
                    <p className="text-rose-100 leading-snug text-[11px]">
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.sombra || 'Impulsividad o reserva excesiva'}
                    </p>
                  </div>
                </div>

                {/* Signos más afines */}
                {ZODIAC_DETAILS[selectedCandidate.sign]?.idealMatches && (
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
                      Signos con Mayor Sintonía Natural
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ZODIAC_DETAILS[selectedCandidate.sign]?.idealMatches.map((mSign) => (
                        <span
                          key={mSign}
                          className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/30 text-purple-200 text-xs font-semibold"
                        >
                          {getZodiacSymbol(mSign)} {mSign}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 animate-fadeIn">
                {/* Multimedia de Presentación (Video y Fotos) */}
                {(selectedCandidate.video_url || (selectedCandidate.photos && selectedCandidate.photos.length > 0)) && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block">
                      Multimedia de Presentación
                    </span>
                    {selectedCandidate.video_url && (
                      <div className="relative rounded-2xl overflow-hidden border border-sky-400/40 bg-black mb-2">
                        <video
                          src={selectedCandidate.video_url}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="w-full h-44 object-cover"
                        />
                        <span className="absolute top-2 left-2 bg-black/75 backdrop-blur-md border border-sky-400/40 text-sky-300 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md">
                          <Play size={10} className="fill-sky-300" /> Mini Video 5s
                        </span>
                      </div>
                    )}
                    {selectedCandidate.photos && selectedCandidate.photos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {selectedCandidate.photos.map((photo, i) => {
                          const photoUrl = typeof photo === 'string' ? photo.replace(/w=\d+/, 'w=1200') : photo;
                          return (
                            <img
                              key={i}
                              src={photoUrl}
                              alt={`Foto ${i + 1}`}
                              onError={(e) => { e.currentTarget.src = getCandidateFallbackPhoto(selectedCandidate); }}
                              className="w-full aspect-square object-cover object-[center_18%] rounded-xl border border-white/10 bg-black/40 hover:opacity-90 transition cursor-pointer"
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Biografía / Sobre mí */}
                {selectedCandidate.bio && (
                  <div className="bg-black/50 p-3.5 rounded-2xl border border-white/10 space-y-1">
                    <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block flex items-center gap-1">
                      <Quote size={12} /> Sobre Mí (Descripción del Perfil)
                    </span>
                    <p className="text-xs text-gray-200 leading-relaxed italic font-light">
                      "{selectedCandidate.bio}"
                    </p>
                  </div>
                )}

                {/* Prompts Astrales interactivos */}
                {Array.isArray(selectedCandidate.prompts) && selectedCandidate.prompts.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block">
                      Prompts Astrales
                    </span>
                    {selectedCandidate.prompts.map((pr) => (
                      <div
                        key={pr.id}
                        className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1.5"
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                          {pr.question}
                        </p>
                        <p className="text-xs text-white leading-relaxed">{pr.answer}</p>
                        <button
                          type="button"
                          onClick={() => {
                            const cand = selectedCandidate;
                            setSelectedCandidate(null);
                            setLikeNoteText('');
                            setNoteModalTarget({
                              candidate: cand,
                              promptRef: pr.question,
                              defaultType: 'like'
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 transition cursor-pointer"
                        >
                          <MessageCircle size={11} /> Responder y dar Like
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Intención en la app */}
                {selectedCandidate.compatibilityReason && (
                  <div className="p-3 rounded-xl bg-cyan-950/35 border border-cyan-400/30 flex items-center gap-2 text-xs text-cyan-100">
                    <Sparkles size={14} className="text-amber-300 shrink-0" />
                    <span className="leading-snug">
                      <strong className="text-cyan-300">Por qué conectan ({selectedCandidate.affinity}):</strong>{' '}
                      {selectedCandidate.compatibilityReason}
                    </span>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between text-xs">
                  <span className="text-gray-300 font-medium">Buscando:</span>
                  <span className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-bold text-xs">
                    {selectedCandidate.intent || 'Citas y Pareja'}
                  </span>
                </div>

                {/* Pasiones & Intereses */}
                {selectedCandidate.interests && selectedCandidate.interests.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block">
                      Pasiones & Sintonías
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCandidate.interests.map((tag, i) => {
                        const isShared = selectedCandidate.sharedInterests?.includes(tag);
                        return (
                          <span
                            key={i}
                            className={`px-3 py-1 rounded-full text-xs flex items-center gap-1 border ${
                              isShared
                                ? 'bg-cyan-500/25 border-cyan-400 text-white shadow-[0_0_10px_rgba(6,182,212,0.3)]'
                                : 'bg-purple-500/10 border-purple-400/30 text-purple-300'
                            }`}
                          >
                            {isShared && <Sparkles size={11} className="text-amber-300" />}
                            {tag}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Datos Astrales Clave */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-black/40 p-3 rounded-xl border border-white/10 flex items-center gap-2">
                    <Star size={16} className="text-amber-400 flex-shrink-0" />
                    <div>
                      <span className="text-[9px] text-gray-400 uppercase block">Camino de Vida</span>
                      <span className="text-white font-bold">{selectedCandidate.path || 7}</span>
                    </div>
                  </div>
                  <div className="bg-black/40 p-3 rounded-xl border border-white/10 flex items-center gap-2">
                    <Shield size={16} className="text-purple-400 flex-shrink-0" />
                    <div>
                      <span className="text-[9px] text-gray-400 uppercase block">Arquetipo</span>
                      <span className="text-white font-bold text-[11px] truncate block max-w-[100px]">
                        {selectedCandidate.archetype || 'El Ermitaño'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Botón de Sinastría Astral Profunda */}
            <button
              onClick={() => {
                const cand = selectedCandidate;
                setSynastryCandidate(cand);
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-900/60 via-indigo-900/50 to-cyan-900/60 hover:from-purple-800 hover:to-cyan-800 border border-purple-400/40 hover:border-cyan-400 text-cyan-200 hover:text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md transition active:scale-98 cursor-pointer"
            >
              <Sparkles size={14} className="text-amber-300 animate-spin" />
              <span>Calcular Sinastría Astral Profunda</span>
            </button>

            {/* Botón de Sintonizar */}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => {
                  const cand = selectedCandidate;
                  setSelectedCandidate(null);
                  handleInteraction('like', cand);
                }}
                className="btn-mystic flex-1 py-3.5 rounded-2xl text-white font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow-lg"
              >
                <Heart size={16} className="fill-current" /> Sintonizar (Like)
              </button>
              <button
                onClick={() => {
                  const cand = selectedCandidate;
                  setSelectedCandidate(null);
                  setIcebreakerModalCandidate(cand);
                }}
                className="px-4 rounded-2xl bg-white/10 hover:bg-white/20 text-cyan-300 border border-white/10 flex items-center justify-center transition"
                title="Rompehielos"
              >
                <Zap size={18} />
              </button>
            </div>

            {/* Reportar perfil por seguridad */}
            <button
              type="button"
              onClick={() => {
                const cand = selectedCandidate;
                setSelectedCandidate(null);
                setReportTarget({
                  targetType: 'user',
                  targetId: cand.id,
                  targetUserId: cand.id,
                  targetLabel: cand.name || 'Sintonizador'
                });
              }}
              className="w-full py-2 rounded-xl text-[11px] font-medium text-rose-300/80 hover:text-rose-200 hover:bg-rose-950/30 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Flag size={12} />
              <span>Reportar o bloquear este perfil</span>
            </button>
          </div>
        )}
      </AstralPortalModal>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: ORÁCULO DE SINASTRÍA & ROMPEHIELOS INTELIGENTE                 */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <AstralPortalModal
        isOpen={Boolean(icebreakerModalCandidate)}
        onClose={() => setIcebreakerModalCandidate(null)}
        maxWidth="max-w-md"
      >
        {icebreakerModalCandidate && (
          <AstralIcebreakerAssistant
            myProfile={profile}
            targetUser={icebreakerModalCandidate}
            onClose={() => setIcebreakerModalCandidate(null)}
            onSelectIcebreaker={async (prompt) => {
              const target = icebreakerModalCandidate;
              setIcebreakerModalCandidate(null);
              // Registrar interacción y enviar mensaje con rompehielos
              try {
                await apiFetch('/api/resonances', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ targetUserId: target.id, score: 92 })
                });
                await apiFetch('/api/messages', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ receiverId: target.id, content: prompt })
                });
              } catch { /* continuar */ }
              if (onSyncUser) onSyncUser(target.id);
            }}
          />
        )}
      </AstralPortalModal>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: CELEBRACIÓN DE MATCH CÓSMICO (IT'S A MATCH!)                   */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {matchData && (
        <MatchCelebrationModal
          matchData={matchData}
          onClose={() => setMatchData(null)}
          onStartChat={(candidate) => {
            setMatchData(null);
            if (onSyncUser) onSyncUser(candidate.id);
          }}
        />
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: CITA A CIEGAS CÓSMICA (5 MIN BLIND SPEED DATING)                */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <BlindDateModal
        isOpen={isBlindDateOpen}
        onClose={() => setIsBlindDateOpen(false)}
        onConnectPartner={(partner) => {
          setIsBlindDateOpen(false);
          if (onSyncUser) onSyncUser(partner.id);
        }}
        userProfile={profile}
      />

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: SINASTRÍA ASTRAL PROFUNDA (4 DIMENSIONES & CONSEJOS DE CITA)   */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <AstralSynastryModal
        isOpen={Boolean(synastryCandidate)}
        onClose={() => setSynastryCandidate(null)}
        myProfile={profile}
        targetProfile={synastryCandidate}
        onLike={(cand) => {
          handleInteraction('like', cand);
          setSynastryCandidate(null);
        }}
        onIcebreaker={(cand) => {
          setIcebreakerModalCandidate(cand);
          setSynastryCandidate(null);
        }}
      />
      {/* MODAL: LIKE CON NOTA PERSONAL (TIPO HINGE) */}
      {noteModalTarget?.candidate && (
        <ViewportPortal>
          <div
            className="safe-modal fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSendingNote) setNoteModalTarget(null);
            }}
          >
            <div className="w-full max-w-md rounded-3xl bg-[#0a0f1d]/95 border border-cyan-400/35 shadow-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    Enviar Like con nota a {noteModalTarget.candidate.name}
                  </h3>
                  {noteModalTarget.promptRef && (
                    <p className="text-[11px] text-cyan-300 mt-0.5 truncate">
                      Respondiendo a: “{noteModalTarget.promptRef}”
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => !isSendingNote && setNoteModalTarget(null)}
                  aria-label="Cerrar"
                  className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <textarea
                rows={3}
                maxLength={200}
                value={likeNoteText}
                onChange={(e) => setLikeNoteText(e.target.value)}
                placeholder="Escribe algo auténtico para destacar (opcional, máx. 200 caracteres)..."
                className="w-full rounded-2xl bg-black/50 border border-white/15 focus:border-cyan-400 outline-none px-3.5 py-2.5 text-xs text-white placeholder:text-gray-500 resize-none"
                autoFocus
              />
              <div className="flex items-center justify-between text-[10px] text-gray-500">
                <span>Se envía junto con tu Like y abre el chat si hay Match.</span>
                <span>{likeNoteText.length}/200</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSendingNote}
                  onClick={async () => {
                    const target = noteModalTarget;
                    const noteVal = likeNoteText.trim();
                    setIsSendingNote(true);
                    setNoteModalTarget(null);
                    const isCurrentDeckCard = viewMode === 'swipe' && currentCandidate?.id === target.candidate.id;
                    await handleInteraction(target.defaultType || 'like', isCurrentDeckCard ? null : target.candidate, {
                      note: noteVal,
                      promptRef: target.promptRef || ''
                    });
                    setIsSendingNote(false);
                    setLikeNoteText('');
                    showAppToast(noteVal ? 'Like con nota enviado ✨' : 'Like enviado ✨', 'success');
                  }}
                  className="btn-mystic flex-1 py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Heart size={15} className="fill-current" />
                  <span>{likeNoteText.trim() ? 'Enviar Like con nota' : 'Enviar Like'}</span>
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* MODAL: DESTINO DEL DÍA (DAILY PICK COMPARTIBLE) */}
      <DailyPickModal
        isOpen={isDailyPickOpen}
        onClose={() => setIsDailyPickOpen(false)}
        dailyData={dailyPickData}
        loading={loadingDailyPick}
        onLike={(cand) => {
          handleInteraction('like', cand);
          setDailyPickData((prev) => prev ? { ...prev, pick: null, empty: true } : prev);
        }}
        onNote={(cand) => {
          setLikeNoteText('');
          setNoteModalTarget({ candidate: cand, promptRef: '', defaultType: 'like' });
        }}
      />

      {/* MODAL DE REPORTE / BLOQUEO DESDE CITAS */}
      <ReportUserModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="user"
        targetId={reportTarget?.targetId}
        targetUserId={reportTarget?.targetUserId}
        targetLabel={reportTarget?.targetLabel}
        onReported={({ targetUserId, blocked }) => {
          if (blocked && targetUserId) {
            setCandidates(prev => prev.filter(c => c.id !== targetUserId));
          }
        }}
      />
    </div>
  );
};
