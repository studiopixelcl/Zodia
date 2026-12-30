"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Send, ArrowLeft, Sparkles, Heart,
  Mic, Trash2, Check, CheckCheck, Loader2, Volume2, AlertCircle,
  Image as ImageIcon, Search, X, Palette, Eye, Lock, MoreVertical,
  Reply, Smile, User, ShieldCheck, MapPin, Ban, UserX, RefreshCw,
  Compass, ChevronLeft, ChevronRight, Clock, Flag, Gamepad2
} from 'lucide-react';
import { getZodiacSymbol } from '../../lib/astrology';
import { resolveAstralImage, extractRealPhotos, getAstralAvatarDataUri } from '../../lib/astral-avatar';
import { generateAstrologicalIcebreakers } from '../../lib/dating';
import { apiFetch } from '../../lib/api';
import { readSwrCache, writeSwrCache } from '../../lib/swr-cache';
import { ListRowSkeleton } from '../ui/CosmicSkeleton';
import { compressImage } from '../../lib/media-processor';
import { AstralIcebreakerAssistant } from './AstralIcebreakerAssistant';
import { AstralSynastryModal } from './AstralSynastryModal';
import { AstralPortalModal } from './AstralPortalModal';
import { ZodiacBadge } from './ZodiacBadge';
import { ViewportPortal } from '../ui/ViewportPortal';
import { ReportUserModal } from '../ui/ReportUserModal';
import { AstralStoriesRail } from './AstralStoriesRail';
import { playMessageSentSound, playIncomingChimeSound } from '../../lib/sound-effects';

const QUICK_REACTIONS = ['❤️', '🔥', '✨', '😂', '🌙', '🔮'];

const CHAT_THEMES = {
  auto: {
    id: 'auto',
    name: 'Auto (Según su Elemento)',
    desc: 'Adapta la atmósfera al elemento astral de tu vínculo',
    swatch: 'from-cyan-400 via-purple-500 to-pink-500'
  },
  eter: {
    id: 'eter',
    name: 'Éter Celeste',
    desc: 'Brillo cian profundo y constelación astral',
    swatch: 'from-cyan-500 to-blue-600',
    headerBorder: 'border-cyan-500/35',
    areaClass: 'bg-gradient-to-b from-[#061124]/90 via-[#040914]/90 to-black/85 border-cyan-500/20',
    myBubbleClass: 'bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 text-white border border-cyan-300/30 shadow-[0_4px_18px_rgba(6,182,212,0.25)]',
    accentText: 'text-cyan-300'
  },
  fuego: {
    id: 'fuego',
    name: 'Llama Solar',
    desc: 'Energía cálida carmesí, ámbar y pasión',
    swatch: 'from-amber-500 via-orange-500 to-rose-600',
    headerBorder: 'border-amber-500/35',
    areaClass: 'bg-gradient-to-b from-[#230b13]/90 via-[#14070c]/90 to-black/85 border-rose-500/20',
    myBubbleClass: 'bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 text-white border border-amber-300/30 shadow-[0_4px_18px_rgba(244,63,94,0.25)]',
    accentText: 'text-amber-300'
  },
  tierra: {
    id: 'tierra',
    name: 'Bosque Esmeralda',
    desc: 'Serenidad orgánica, jade y armonía',
    swatch: 'from-emerald-400 to-teal-700',
    headerBorder: 'border-emerald-500/35',
    areaClass: 'bg-gradient-to-b from-[#061e18]/90 via-[#04110e]/90 to-black/85 border-emerald-500/20',
    myBubbleClass: 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white border border-emerald-300/30 shadow-[0_4px_18px_rgba(16,185,129,0.25)]',
    accentText: 'text-emerald-300'
  },
  amatista: {
    id: 'amatista',
    name: 'Nebulosa Amatista',
    desc: 'Misticismo violeta, magia y complicidad',
    swatch: 'from-purple-500 via-fuchsia-500 to-pink-600',
    headerBorder: 'border-purple-500/35',
    areaClass: 'bg-gradient-to-b from-[#1d0b2e]/90 via-[#0f061a]/90 to-black/85 border-purple-500/20',
    myBubbleClass: 'bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-600 text-white border border-purple-300/30 shadow-[0_4px_18px_rgba(168,85,247,0.28)]',
    accentText: 'text-purple-300'
  },
  agua: {
    id: 'agua',
    name: 'Océano Abisal',
    desc: 'Profundidad índigo, luna y telepatía',
    swatch: 'from-indigo-500 via-blue-600 to-violet-700',
    headerBorder: 'border-indigo-500/35',
    areaClass: 'bg-gradient-to-b from-[#0a102e]/90 via-[#060919]/90 to-black/85 border-indigo-500/20',
    myBubbleClass: 'bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-700 text-white border border-indigo-300/30 shadow-[0_4px_18px_rgba(99,102,241,0.28)]',
    accentText: 'text-indigo-300'
  },
  obsidiana: {
    id: 'obsidiana',
    name: 'Obsidiana Nocturna',
    desc: 'Minimalismo oscuro de alto contraste',
    swatch: 'from-slate-600 to-zinc-900',
    headerBorder: 'border-white/20',
    areaClass: 'bg-gradient-to-b from-[#0b0d13]/95 via-[#06070a]/95 to-black/95 border-white/10',
    myBubbleClass: 'bg-gradient-to-br from-slate-700 via-slate-800 to-zinc-900 text-white border border-white/20 shadow-md',
    accentText: 'text-slate-200'
  }
};

const COSMIC_COUPLE_PROMPTS = [
  { category: 'Química & Destino', question: 'Si esta noche pudiéramos teletransportarnos a cualquier rincón del mundo durante 3 horas, ¿adónde me llevarías?' },
  { category: 'Verdad Astral', question: '¿Qué es lo primero que notaste de mi perfil o energía que te hizo detenerte?' },
  { category: 'Primera Cita Ideal', question: '¿Prefieres una cita espontánea con música y luces de ciudad, o un rincón tranquilo donde perdamos la noción del tiempo conversando?' },
  { category: 'Mundo Interior', question: '¿Cuál es esa pasión o tema del que podrías hablar durante horas con los ojos brillando?' },
  { category: 'Complicidad', question: '¿Qué pequeño gesto cotidiano hace que alguien te conquiste por completo?' },
  { category: ' Sintonía Nocturna', question: '¿Cuál es la canción que mejor describe el momento de vida en el que estás hoy?' },
  { category: 'Mapa de Vida', question: '¿Cuál ha sido la decisión más valiente o espontánea que has tomado en los últimos años?' },
  { category: 'Juego de Espejos', question: 'Según tu intuición, ¿qué crees que tenemos más en común tú y yo aunque recién nos estemos conociendo?' }
];

function resolveThemeConfig(themeKey, counterpartElement) {
  if (themeKey && themeKey !== 'auto' && CHAT_THEMES[themeKey]) {
    return CHAT_THEMES[themeKey];
  }
  switch (counterpartElement) {
    case 'Fuego': return CHAT_THEMES.fuego;
    case 'Tierra': return CHAT_THEMES.tierra;
    case 'Agua': return CHAT_THEMES.agua;
    case 'Aire': return CHAT_THEMES.eter;
    default: return CHAT_THEMES.amatista;
  }
}

/**
 * Normaliza fechas provenientes de SQLite D1 (YYYY-MM-DD HH:MM:SS en UTC sin 'Z')
 * o cadenas ISO estándar para que la hora local del dispositivo sea 100% exacta.
 */
function parseUtcDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  if (!s) return null;
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s + 'Z';
  }
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getCalendarDayKey(dateObj) {
  if (!dateObj) return '';
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

function formatDaySeparatorLabel(dateObj) {
  if (!dateObj) return '';
  const now = new Date();
  const todayKey = getCalendarDayKey(now);
  const msgKey = getCalendarDayKey(dateObj);
  if (msgKey === todayKey) return 'Hoy';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (msgKey === getCalendarDayKey(yesterday)) return 'Ayer';

  const sameYear = dateObj.getFullYear() === now.getFullYear();
  return dateObj.toLocaleDateString('es-CL', sameYear
    ? { weekday: 'short', day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

function formatConversationListDate(raw) {
  const d = parseUtcDate(raw);
  if (!d) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  if (diffMs >= 0 && diffMs < 60 * 1000) return 'Ahora';

  const todayKey = getCalendarDayKey(now);
  const msgKey = getCalendarDayKey(d);
  if (msgKey === todayKey) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (msgKey === getCalendarDayKey(yesterday)) return 'Ayer';

  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays >= 0 && diffDays < 6) {
    return d.toLocaleDateString('es-CL', { weekday: 'short' });
  }

  return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
}

function parseStructuredMessage(content) {
  if (!content || typeof content !== 'string') return null;
  const trimmed = content.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && parsed.type) return parsed;
  } catch {}
  return null;
}

function formatLastMessagePreview(content) {
  if (!content || typeof content !== 'string') return '';
  const parsed = parseStructuredMessage(content);
  if (parsed) {
    if (parsed.type === 'audio') return '🎤 Nota de voz';
    if (parsed.type === 'image') {
      if (parsed.viewOnce) {
        return parsed.viewed ? '✨ Foto efímera vista' : '🔒 Foto efímera (1 vista)';
      }
      return parsed.caption ? `📷 ${parsed.caption}` : '📷 Foto';
    }
    if (parsed.type === 'reply') {
      return parsed.text || '↩ Respuesta';
    }
    if (parsed.type === 'cosmic_prompt') {
      return `✨ ${parsed.question || 'Pregunta cósmica para dos'}`;
    }
    if (parsed.type === 'game_invite') {
      return `🎮 Invitación a jugar ${parsed.label || 'Juego Astral'}`;
    }
  }
  return content;
}

function groupReactions(reactionsRaw, myIdsSet) {
  if (!reactionsRaw) return [];
  let obj = {};
  if (typeof reactionsRaw === 'string') {
    try { obj = JSON.parse(reactionsRaw) || {}; } catch { obj = {}; }
  } else if (typeof reactionsRaw === 'object') {
    obj = reactionsRaw;
  }
  const counts = new Map();
  const mine = new Set();
  for (const [uid, emoji] of Object.entries(obj)) {
    if (!emoji || typeof emoji !== 'string') continue;
    counts.set(emoji, (counts.get(emoji) || 0) + 1);
    if (myIdsSet.has(uid)) mine.add(emoji);
  }
  return Array.from(counts.entries()).map(([emoji, count]) => ({
    emoji,
    count,
    isMine: mine.has(emoji)
  }));
}

/**
 * Reproductor Cósmico de Notas de Voz
 */
function AudioMessagePlayer({ audioUrl, duration = 8, isMine }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef(null);

  const togglePlay = (e) => {
    e.stopPropagation();
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const totalDuration = duration || 8;

  return (
    <div className="flex items-center gap-2.5 py-1 min-w-[190px] sm:min-w-[230px]">
      <audio
        ref={audioRef}
        src={audioUrl}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        preload="metadata"
      />
      <button
        type="button"
        onClick={togglePlay}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-md transition-all ${
          isMine
            ? 'bg-black/40 text-white hover:bg-black/70 border border-white/25'
            : 'bg-cyan-500 text-black hover:bg-cyan-400 font-bold'
        }`}
      >
        {isPlaying ? <span className="text-[10px] font-black">❚❚</span> : <span className="text-[11px] ml-0.5">▶</span>}
      </button>

      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-0.5 h-4">
          {[40, 75, 100, 60, 85, 45, 95, 65, 35, 80, 50, 75, 40].map((h, i) => (
            <div
              key={i}
              className={`w-1 rounded-full transition-all duration-300 ${
                isMine ? 'bg-white/90' : 'bg-cyan-400'
              } ${isPlaying ? 'animate-pulse' : 'opacity-60'}`}
              style={{
                height: `${isPlaying ? Math.max(25, h * (0.6 + (i % 3) * 0.2)) : h}%`,
                animationDelay: `${i * 60}ms`
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-between text-[9px] opacity-85 font-mono">
          <span>{formatTime(currentTime)}</span>
          <span className="flex items-center gap-0.5">
            <Volume2 size={9} /> {formatTime(totalDuration)}
          </span>
        </div>
      </div>
    </div>
  );
}

export const TabVinculos = ({ selectedUserId, onClearSelection, onOpenGame, profile, currentUser, onUnreadCountChange }) => {
  const [vinculos, setVinculos]         = useState([]);
  const [loadingList, setLoadingList]   = useState(true);
  const [activeUser, setActiveUser]     = useState(null);
  const [listSearch, setListSearch]     = useState('');

  const [messages, setMessages]         = useState([]);
  const [loadingChat, setLoadingChat]   = useState(false);
  const [inputText, setInputText]       = useState('');
  const [sending, setSending]           = useState(false);
  const [chatError, setChatError]       = useState('');

  // Modales y paneles flotantes (siempre renderizados en viewport)
  const [showOraculoModal, setShowOraculoModal]   = useState(false);
  const [showSynastryModal, setShowSynastryModal] = useState(false);
  const [showProfileModal, setShowProfileModal]   = useState(false);
  const [profilePhotoIdx, setProfilePhotoIdx]     = useState(0);
  const [showThemeModal, setShowThemeModal]       = useState(false);
  const [showOptionsModal, setShowOptionsModal]   = useState(false);
  const [reportTarget, setReportTarget]           = useState(null);
  const [confirmUnmatchMode, setConfirmUnmatchMode] = useState(null); // null | 'unmatch' | 'block'
  const [isUnmatching, setIsUnmatching]           = useState(false);

  // Dinámica "Pregunta Cósmica para Dos" e invitación a Juegos Casuales
  const [showPromptModal, setShowPromptModal]     = useState(false);
  const [promptIdx, setPromptIdx]                 = useState(0);
  const [showGameModal, setShowGameModal]         = useState(false);

  // Temas por conversación persistidos en localStorage
  const [chatThemesMap, setChatThemesMap]         = useState({});

  // Respuestas citadas, reacciones y menú contextual por mensaje
  const [replyingTo, setReplyingTo]               = useState(null); // { id, senderName, preview }
  const [activeActionMsgId, setActiveActionMsgId] = useState(null);

  // Búsqueda dentro del chat activo
  const [showChatSearch, setShowChatSearch]       = useState(false);
  const [chatSearchQuery, setChatSearchQuery]     = useState('');

  // Estados para envío de Foto desde el dispositivo (permanente o 1 sola vista)
  const [selectedPhotoFile, setSelectedPhotoFile]       = useState(null);
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState(null);
  const [isViewOncePhoto, setIsViewOncePhoto]           = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto]       = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl]         = useState(null);

  // Visor de Foto Efímera (1 sola vista • 10s con autodestrucción)
  const [ephemeralViewer, setEphemeralViewer]           = useState(null); // { dataUrl, caption, secondsLeft, totalSeconds, senderName }
  const [openingEphemeralId, setOpeningEphemeralId]     = useState(null);

  const photoInputRef = useRef(null);
  const inputRef      = useRef(null);

  // Estados para Grabación de Notas de Voz
  const [isRecording, setIsRecording]           = useState(false);
  const [recordingTime, setRecordingTime]       = useState(0);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);

  const mediaRecorderRef    = useRef(null);
  const audioChunksRef      = useRef([]);
  const recordingTimerRef   = useRef(null);
  const chatEndRef          = useRef(null);
  const lastFetchedMsgIdRef = useRef(0);
  const prevMsgCountRef     = useRef(0);

  const mySign = profile?.sign || 'Escorpio';

  const myIdsSet = useMemo(() => {
    const s = new Set(['me']);
    if (currentUser?.id) s.add(currentUser.id);
    if (currentUser?.raw_id) s.add(currentUser.raw_id);
    if (currentUser?.email) s.add(currentUser.email);
    return s;
  }, [currentUser]);

  const myInterestsSet = useMemo(() => {
    const raw = profile?.interests;
    let arr = [];
    if (Array.isArray(raw)) arr = raw;
    else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      try { arr = JSON.parse(raw) || []; } catch {}
    } else if (typeof raw === 'string') {
      arr = raw.split(',').map(x => x.trim()).filter(Boolean);
    }
    return new Set(arr.map(i => String(i).toLowerCase()));
  }, [profile?.interests]);

  // Cargar preferencias de tema de chat guardadas
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('zodia_chat_themes_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') setChatThemesMap(parsed);
      }
    } catch {}
  }, []);

  const handleSelectTheme = (themeKey) => {
    if (!activeUser?.id) return;
    setChatThemesMap(prev => {
      const next = { ...prev, [activeUser.id]: themeKey };
      try {
        localStorage.setItem('zodia_chat_themes_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Cuenta regresiva automática para foto efímera abierta (10s)
  useEffect(() => {
    if (!ephemeralViewer) return;
    const timer = setInterval(() => {
      setEphemeralViewer(prev => {
        if (!prev) return null;
        if (prev.secondsLeft <= 1) return null;
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [Boolean(ephemeralViewer)]);

  const syncTotalUnread = (list) => {
    if (typeof onUnreadCountChange === 'function' && Array.isArray(list)) {
      const total = list.reduce((acc, item) => acc + Number(item.unreadCount || 0), 0);
      onUnreadCountChange(total);
    }
  };

  const fetchVinculos = async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const res = await apiFetch('/api/vinculos');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        writeSwrCache('vinculos_list', list);
        setVinculos(list);
        syncTotalUnread(list);
        // Mantener activeUser enriquecido si ya está abierto
        setActiveUser(prev => {
          if (!prev?.id) return prev;
          const updated = list.find(v => v.id === prev.id);
          return updated ? { ...prev, ...updated } : prev;
        });
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    // Render instantáneo (0 ms) desde caché SWR compartida con el Header
    const cached = readSwrCache('vinculos_list');
    if (cached && Array.isArray(cached) && cached.length > 0) {
      setVinculos(cached);
      syncTotalUnread(cached);
      setLoadingList(false);
    }
    fetchVinculos();
    const interval = setInterval(fetchVinculos, 15000);
    return () => clearInterval(interval);
  }, []);

  // Resolver perfil real cuando se navega directamente a un userId (desde Match, Muro o Notificación)
  useEffect(() => {
    if (!selectedUserId) return;

    const found = vinculos.find(v => v.id === selectedUserId);
    if (found) {
      setActiveUser(found);
      return;
    }

    if (loadingList) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`/api/vinculos?userId=${encodeURIComponent(selectedUserId)}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data?.user) {
            setActiveUser(data.user);
          }
        }
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedUserId, vinculos, loadingList]);

  // Refrescar detalles completos del perfil del interlocutor al abrir su ficha si faltan campos
  const handleOpenInterlocutorProfile = async () => {
    if (!activeUser?.id) return;
    setProfilePhotoIdx(0);
    setShowProfileModal(true);
    try {
      const res = await apiFetch(`/api/vinculos?userId=${encodeURIComponent(activeUser.id)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          setActiveUser(prev => (prev && prev.id === data.user.id ? { ...prev, ...data.user } : prev));
        }
      }
    } catch {}
  };

  // Limpiar contador local de no leídos al abrir una conversación
  useEffect(() => {
    if (!activeUser?.id) return;
    setVinculos(prev => {
      const target = prev.find(v => v.id === activeUser.id);
      if (!target || !target.unreadCount) return prev;
      const updated = prev.map(v => v.id === activeUser.id ? { ...v, unreadCount: 0, lastMessageIsRead: true } : v);
      syncTotalUnread(updated);
      return updated;
    });
  }, [activeUser?.id]);

  // Carga inicial e incremental de mensajes (?afterId=...) con sincronización de reacciones, efímeras y borrados
  const fetchMessages = async (userId, silent = false) => {
    if (!userId) return;
    if (silent && typeof document !== 'undefined' && document.hidden) return;

    try {
      if (!silent) setLoadingChat(true);

      const useIncremental = silent && lastFetchedMsgIdRef.current > 0;
      const url = useIncremental
        ? `/api/messages?with=${encodeURIComponent(userId)}&afterId=${lastFetchedMsgIdRef.current}`
        : `/api/messages?with=${encodeURIComponent(userId)}`;

      const res = await apiFetch(url);
      if (!res.ok) return;

      const data = await res.json();

      if (useIncremental && data && !Array.isArray(data)) {
        const incomingRows = Array.isArray(data.messages) ? data.messages : [];
        const readUpToId = Number(data.readUpToId || 0);
        const recentSync = Array.isArray(data.recentSync) ? data.recentSync : null;
        const minRecentId = Number(data.minRecentId || 0);
        const hasAnyMessages = data.hasAnyMessages !== false;

        for (const row of incomingRows) {
          if (typeof row.id === 'number' && row.id > lastFetchedMsgIdRef.current) {
            lastFetchedMsgIdRef.current = row.id;
          }
        }

        setMessages(prev => {
          if (!hasAnyMessages) {
            const onlyOptimistic = prev.filter(m => String(m.id).startsWith('temp_'));
            return onlyOptimistic.length === prev.length ? prev : onlyOptimistic;
          }

          let changed = false;
          const syncMap = recentSync ? new Map(recentSync.map(r => [r.id, r])) : null;

          // 1. Filtrar mensajes eliminados y sincronizar reacciones, lecturas y estado de fotos efímeras
          let next = [];
          for (const m of prev) {
            const isTemp = String(m.id).startsWith('temp_');
            if (!isTemp && syncMap && typeof m.id === 'number' && minRecentId > 0 && m.id >= minRecentId && !syncMap.has(m.id)) {
              changed = true;
              continue; // Mensaje fue eliminado
            }

            let updatedMsg = m;
            if (!m.is_read && typeof m.id === 'number' && readUpToId >= m.id) {
              updatedMsg = { ...updatedMsg, is_read: 1 };
              changed = true;
            }

            if (syncMap && syncMap.has(m.id)) {
              const sRow = syncMap.get(m.id);
              const nextReactions = sRow.reactions || '{}';
              if ((updatedMsg.reactions || '{}') !== nextReactions) {
                updatedMsg = { ...updatedMsg, reactions: nextReactions };
                changed = true;
              }
              if (sRow.content && updatedMsg.content !== sRow.content) {
                updatedMsg = { ...updatedMsg, content: sRow.content };
                changed = true;
              }
            }
            next.push(updatedMsg);
          }

          // 2. Añadir mensajes nuevos
          const existingIds = new Set(next.map(m => m.id));
          const fresh = incomingRows.filter(m => !existingIds.has(m.id));
          if (fresh.length > 0) {
            changed = true;
            const hasNewFromOther = fresh.some(m => m.sender_id === userId);
            if (hasNewFromOther) {
              playIncomingChimeSound();
            }
            next = [...next, ...fresh];
          }

          return changed ? next : prev;
        });
        return;
      }

      if (Array.isArray(data)) {
        let maxId = 0;
        for (const row of data) {
          if (typeof row.id === 'number' && row.id > maxId) {
            maxId = row.id;
          }
        }
        lastFetchedMsgIdRef.current = maxId;
        setMessages(data);
      }
    } catch {
      // Silencioso
    } finally {
      if (!silent) setLoadingChat(false);
    }
  };

  // Sincronización inteligente durante el chat activo
  useEffect(() => {
    if (!activeUser?.id) return;
    lastFetchedMsgIdRef.current = 0;
    prevMsgCountRef.current = 0;
    setChatError('');
    setShowChatSearch(false);
    setChatSearchQuery('');
    setReplyingTo(null);
    setActiveActionMsgId(null);
    setConfirmUnmatchMode(null);
    setSelectedPhotoFile(null);
    setSelectedPhotoPreview(null);
    setIsViewOncePhoto(false);
    setLoadingChat(true);
    fetchMessages(activeUser.id, false);

    const interval = setInterval(() => {
      fetchMessages(activeUser.id, true);
    }, 4000);

    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchMessages(activeUser.id, true);
      fetchVinculos();
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    let channel = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        channel = new BroadcastChannel('zodia_chat_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'message_sent') {
            fetchMessages(activeUser.id, true);
            fetchVinculos();
          }
        };
      } catch {}
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      if (channel) channel.close();
    };
  }, [activeUser?.id]);

  // Hacer auto-scroll solo cuando llegan mensajes nuevos o se graba audio
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current || isRecording) {
      chatEndRef.current?.scrollIntoView({ behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, isRecording]);

  // ── Selección y Compresión de Foto desde el Dispositivo ─────────────────────
  const handleSelectChatPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (!file.type.startsWith('image/')) {
      setChatError('Selecciona una imagen válida desde tu dispositivo.');
      return;
    }

    setIsProcessingPhoto(true);
    setChatError('');
    try {
      const { file: readyFile, previewUrl } = await compressImage(file, 1280, 0.82);
      setSelectedPhotoFile(readyFile);
      setSelectedPhotoPreview(previewUrl);
    } catch (err) {
      console.error('Error procesando imagen para el chat:', err);
      setChatError('No se pudo procesar la foto seleccionada.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleClearSelectedPhoto = () => {
    if (selectedPhotoPreview && selectedPhotoPreview.startsWith('blob:')) {
      try { URL.revokeObjectURL(selectedPhotoPreview); } catch {}
    }
    setSelectedPhotoFile(null);
    setSelectedPhotoPreview(null);
    setIsViewOncePhoto(false);
  };

  // ── Revelar Foto Efímera de 1 Sola Vista (10s) ──────────────────────────────
  const handleOpenEphemeralPhoto = async (msg) => {
    if (!msg?.id || openingEphemeralId) return;
    setOpeningEphemeralId(msg.id);
    setChatError('');
    try {
      const res = await apiFetch('/api/messages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_ephemeral', messageId: msg.id })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.ephemeralDataUrl) {
        const secs = Number(data.durationSeconds) || 10;
        setMessages(prev =>
          prev.map(m => m.id === msg.id ? { ...m, content: data.updatedContent || m.content } : m)
        );
        setEphemeralViewer({
          dataUrl: data.ephemeralDataUrl,
          caption: data.caption || '',
          secondsLeft: secs,
          totalSeconds: secs,
          senderName: activeUser?.name || 'Vínculo'
        });
        fetchVinculos();
      } else {
        if (data?.alreadyViewed) {
          setMessages(prev =>
            prev.map(m => {
              if (m.id !== msg.id) return m;
              const p = parseStructuredMessage(m.content) || {};
              return { ...m, content: JSON.stringify({ ...p, type: 'image', viewOnce: true, viewed: true }) };
            })
          );
        }
        setChatError(data?.error || 'No se pudo abrir la foto efímera.');
      }
    } catch {
      setChatError('Error de conexión al abrir la foto efímera.');
    } finally {
      setOpeningEphemeralId(null);
    }
  };

  // ── Reacciones rápidas, Responder y Borrar Mensaje Propio ───────────────────
  const handleToggleReaction = async (msg, emoji) => {
    if (!msg?.id || String(msg.id).startsWith('temp_')) return;
    setActiveActionMsgId(null);

    const myKey = currentUser?.id || 'me';
    // Actualización optimista
    setMessages(prev => prev.map(m => {
      if (m.id !== msg.id) return m;
      let map = {};
      try { map = JSON.parse(m.reactions || '{}') || {}; } catch {}
      const existingEmoji = map[myKey] || (currentUser?.raw_id ? map[currentUser.raw_id] : null);
      if (currentUser?.raw_id) delete map[currentUser.raw_id];
      if (existingEmoji === emoji) delete map[myKey];
      else map[myKey] = emoji;
      return { ...m, reactions: JSON.stringify(map) };
    }));

    try {
      const res = await apiFetch('/api/messages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'react', messageId: msg.id, emoji })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.reactions) {
        setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, reactions: data.reactions } : m));
      }
    } catch {}
  };

  const handleStartReply = (msg, isMine) => {
    setActiveActionMsgId(null);
    setReplyingTo({
      id: msg.id,
      senderName: isMine ? 'Ti' : (activeUser?.name?.split(' ')[0] || 'Vínculo'),
      preview: formatLastMessagePreview(msg.content).slice(0, 90)
    });
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleDeleteOwnMessage = async (msgId) => {
    if (!msgId || String(msgId).startsWith('temp_')) return;
    setActiveActionMsgId(null);
    const previous = messages;
    setMessages(prev => prev.filter(m => m.id !== msgId));
    try {
      const res = await apiFetch(`/api/messages?messageId=${encodeURIComponent(msgId)}`, {
        method: 'DELETE'
      });
      if (!res.ok) {
        setMessages(previous);
        setChatError('No se pudo eliminar el mensaje.');
      } else {
        fetchVinculos();
      }
    } catch {
      setMessages(previous);
      setChatError('Error de conexión al eliminar el mensaje.');
    }
  };

  // ── Deshacer Vínculo o Bloquear Usuario ─────────────────────────────────────
  const handleUnmatchOrBlock = async (shouldBlock = false) => {
    if (!activeUser?.id || isUnmatching) return;
    setIsUnmatching(true);
    try {
      const targetId = activeUser.id;
      const res = await apiFetch(
        `/api/vinculos?targetUserId=${encodeURIComponent(targetId)}&block=${shouldBlock ? '1' : '0'}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setShowOptionsModal(false);
        setConfirmUnmatchMode(null);
        setVinculos(prev => {
          const filtered = prev.filter(v => v.id !== targetId);
          syncTotalUnread(filtered);
          return filtered;
        });
        setActiveUser(null);
        if (onClearSelection) onClearSelection();
      } else {
        setChatError('No se pudo completar la acción sobre este vínculo.');
      }
    } catch {
      setChatError('Error de red al procesar la solicitud.');
    } finally {
      setIsUnmatching(false);
    }
  };

  // ── Grabación de Audio ──────────────────────────────────────────────────────
  const startRecording = async () => {
    setChatError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start(100);
      setIsRecording(true);
      setRecordingTime(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => {
          if (prev >= 20) {
            stopAndSendRecording();
            return 20;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      console.error('Error accediendo al micrófono:', err);
      setChatError('Habilita el permiso de micrófono en tu navegador para enviar notas de voz.');
    }
  };

  const cancelRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      }
    }
    setIsRecording(false);
    setRecordingTime(0);
    audioChunksRef.current = [];
  };

  const stopAndSendRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;

    const finalDuration = recordingTime || 1;
    const activeReply = replyingTo;
    setIsRecording(false);
    setIsUploadingAudio(true);

    mediaRecorderRef.current.onstop = async () => {
      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      }

      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      audioChunksRef.current = [];

      try {
        const formData = new FormData();
        formData.append('file', audioBlob, `voice_${Date.now()}.webm`);
        formData.append('type', 'audio');

        const res = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          setReplyingTo(null);
          const audioPayload = JSON.stringify({
            type: 'audio',
            audioUrl: data.url,
            duration: finalDuration,
            ...(activeReply ? { replyTo: activeReply } : {})
          });
          await transmitMessageContent(audioPayload);
        } else {
          setChatError(data?.error || 'No se pudo subir la nota de voz. Inténtalo de nuevo.');
        }
      } catch (err) {
        console.error('Error subiendo audio:', err);
        setChatError('Ocurrió un error al enviar la nota de voz.');
      } finally {
        setIsUploadingAudio(false);
        setRecordingTime(0);
      }
    };

    mediaRecorderRef.current.stop();
  };

  // ── Envío de Mensajes (Texto, Respuesta, Foto permanente/efímera o Dinámica) ─
  const handleSendMessage = async (payloadOverride = null) => {
    if (!activeUser || sending) return;
    setChatError('');

    // 1. Envío de foto desde el dispositivo (permanente o 1 sola vista)
    if (!payloadOverride && selectedPhotoFile) {
      setSending(true);
      const viewOnceFlag = isViewOncePhoto;
      const activeReply = replyingTo;
      try {
        const formData = new FormData();
        formData.append('file', selectedPhotoFile);
        formData.append('type', 'photo');

        const upRes = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData?.url) {
          setChatError(upData?.error || 'No se pudo subir la foto desde tu dispositivo.');
          setSending(false);
          return;
        }

        const captionText = inputText.trim();
        setInputText('');
        setReplyingTo(null);
        handleClearSelectedPhoto();

        const imagePayload = JSON.stringify({
          type: 'image',
          imageUrl: upData.url,
          imageKey: upData.key || null,
          caption: captionText,
          ...(viewOnceFlag ? { viewOnce: true, viewed: false } : {}),
          ...(activeReply ? { replyTo: activeReply } : {})
        });
        setSending(false);
        await transmitMessageContent(imagePayload);
        return;
      } catch (err) {
        console.error('Error subiendo foto en chat:', err);
        setChatError('Error de conexión al subir la foto.');
        setSending(false);
        return;
      }
    }

    // 2. Envío de payload estructurado directo o texto (con soporte para respuesta citada)
    const rawText = (payloadOverride || inputText).trim();
    if (!rawText) return;

    let finalPayload = rawText;
    if (!payloadOverride) {
      setInputText('');
      if (replyingTo && !rawText.startsWith('{"type":')) {
        finalPayload = JSON.stringify({
          type: 'reply',
          text: rawText,
          replyTo: replyingTo
        });
      }
      setReplyingTo(null);
    }

    await transmitMessageContent(finalPayload);
  };

  const handleSendCosmicPrompt = async () => {
    const chosen = COSMIC_COUPLE_PROMPTS[promptIdx % COSMIC_COUPLE_PROMPTS.length];
    setShowPromptModal(false);
    const payload = JSON.stringify({
      type: 'cosmic_prompt',
      category: chosen.category,
      question: chosen.question
    });
    await transmitMessageContent(payload);
  };

  const handleSendGameInvite = async (gameId, label, promptText) => {
    setShowGameModal(false);
    const payload = JSON.stringify({
      type: 'game_invite',
      gameId,
      label,
      text: promptText
    });
    await transmitMessageContent(payload);
  };

  const transmitMessageContent = async (content) => {
    setSending(true);
    playMessageSentSound();

    const parsedOptimistic = parseStructuredMessage(content);
    const displayContent = (parsedOptimistic?.type === 'image' && parsedOptimistic.viewOnce)
      ? JSON.stringify({
          type: 'image',
          viewOnce: true,
          viewed: false,
          caption: parsedOptimistic.caption || '',
          replyTo: parsedOptimistic.replyTo || null
        })
      : content;

    const tempId = 'temp_' + Date.now();
    const optimisticMsg = {
      id: tempId,
      sender_id: 'me',
      receiver_id: activeUser.id,
      content: displayContent,
      is_read: 0,
      reactions: '{}',
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, optimisticMsg]);

    try {
      const res = await apiFetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiverId: activeUser.id, content }),
      });

      const savedMsg = await res.json().catch(() => null);

      if (res.ok && savedMsg) {
        if (typeof savedMsg.id === 'number' && savedMsg.id > lastFetchedMsgIdRef.current) {
          lastFetchedMsgIdRef.current = savedMsg.id;
        }
        setMessages(prev => {
          const alreadyExists = prev.some(m => m.id === savedMsg.id);
          if (alreadyExists) {
            return prev.filter(m => m.id !== tempId);
          }
          return prev.map(m => (m.id === tempId ? savedMsg : m));
        });

        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          try {
            const bc = new BroadcastChannel('zodia_chat_sync');
            bc.postMessage({ type: 'message_sent', receiverId: activeUser.id });
            bc.close();
          } catch {}
        }
        fetchVinculos();
      } else {
        setMessages(prev => prev.filter(m => m.id !== tempId));
        if (!content.startsWith('{"type":')) {
          setInputText(content);
        }
        setChatError(savedMsg?.error || 'No se pudo entregar el mensaje. Intenta nuevamente.');
      }
    } catch (err) {
      console.error('Fallo de red al enviar mensaje:', err);
      setMessages(prev => prev.filter(m => m.id !== tempId));
      if (!content.startsWith('{"type":')) {
        setInputText(content);
      }
      setChatError('Error de conexión al transmitir el mensaje.');
    } finally {
      setSending(false);
    }
  };

  const handleBack = () => {
    cancelRecording();
    handleClearSelectedPhoto();
    setReplyingTo(null);
    setActiveActionMsgId(null);
    setActiveUser(null);
    if (onClearSelection) onClearSelection();
    fetchVinculos();
  };

  // Filtrado por búsqueda en lista de Vínculos
  const normalizedListSearch = listSearch.trim().toLowerCase();
  const filteredVinculos = normalizedListSearch
    ? vinculos.filter(v =>
        (v.name || '').toLowerCase().includes(normalizedListSearch) ||
        (v.sign || '').toLowerCase().includes(normalizedListSearch) ||
        (v.element || '').toLowerCase().includes(normalizedListSearch) ||
        formatLastMessagePreview(v.lastMessage).toLowerCase().includes(normalizedListSearch)
      )
    : vinculos;

  const newMatches = filteredVinculos.filter(v => v.isNewMatch || !v.lastMessage);
  const activeChats = filteredVinculos.filter(v => v.lastMessage);

  // ── RENDER 1: PANTALLA DE CHAT ACTIVO ──────────────────────────────────────
  if (activeUser) {
    const zodiacSymbol = getZodiacSymbol(activeUser.sign);
    const icebreakers = generateAstrologicalIcebreakers(mySign, activeUser.sign, activeUser.name);
    const normalizedChatQuery = chatSearchQuery.trim().toLowerCase();
    const visibleMessages = normalizedChatQuery
      ? messages.filter(m => formatLastMessagePreview(m.content).toLowerCase().includes(normalizedChatQuery))
      : messages;

    const selectedThemeKey = chatThemesMap[activeUser.id] || 'auto';
    const activeTheme = resolveThemeConfig(selectedThemeKey, activeUser.element);
    const galleryPhotos = extractRealPhotos(activeUser.photos, activeUser.image);
    const profileSlides = galleryPhotos.length > 0 ? galleryPhotos : [resolveAstralImage(activeUser, 'card')];
    const currentPrompt = COSMIC_COUPLE_PROMPTS[promptIdx % COSMIC_COUPLE_PROMPTS.length];

    let lastRenderedDayKey = '';

    return (
      <div className="space-y-2 animate-fadeIn px-1.5 sm:px-4 flex flex-col h-[78dvh] sm:h-[76vh]">
        {/* Input oculto para adjuntar foto desde dispositivo */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handleSelectChatPhoto}
          className="hidden"
        />

        {/* ── CABECERA DEL CHAT INTERACTIVA ── */}
        <div className={`glass-panel p-2.5 sm:p-3 flex items-center justify-between shadow-lg border ${activeTheme.headerBorder} gap-1.5`}>
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="p-1.5 text-gray-400 hover:text-cyan-300 transition rounded-full hover:bg-white/5 shrink-0 cursor-pointer"
              title="Volver a conversaciones"
            >
              <ArrowLeft size={18} />
            </button>

            {/* Tocar avatar o nombre abre el Perfil Completo del interlocutor */}
            <button
              type="button"
              onClick={handleOpenInterlocutorProfile}
              className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer rounded-xl py-0.5 pr-1.5 hover:bg-white/5 transition"
              title={`Ver perfil completo de ${activeUser.name}`}
            >
              <div className="relative shrink-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black border-2 border-cyan-400/50 group-hover:border-cyan-300 overflow-hidden flex items-center justify-center shadow-inner transition">
                  <img
                    src={resolveAstralImage(activeUser, 'avatar')}
                    alt={activeUser.name}
                    className="w-full h-full object-cover object-[center_18%]"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = getAstralAvatarDataUri({
                        name: activeUser.name,
                        sign: activeUser.sign,
                        element: activeUser.element,
                        variant: 'avatar'
                      });
                    }}
                  />
                </div>
                <div className="absolute -bottom-1 -right-1 bg-cyan-500 rounded-full w-4 h-4 flex items-center justify-center text-[9px] text-white font-bold shadow-md">
                  {zodiacSymbol}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <h4 className="text-white group-hover:text-cyan-300 font-bold text-xs sm:text-sm truncate transition">
                    {activeUser.name}
                  </h4>
                  {activeUser.is_verified && (
                    <ShieldCheck size={13} className="text-cyan-400 shrink-0" title="Perfil verificado" />
                  )}
                </div>
                <p className={`text-[10px] ${activeTheme.accentText} font-semibold flex items-center gap-1 truncate`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">{activeUser.sign} • Ver perfil</span>
                </p>
              </div>
            </button>
          </div>

          {/* Botonera superior derecha: Compatibilidad/Sinastría, Tema, Buscar y Menú ⋮ */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Botón de Compatibilidad y Sinastría Profunda */}
            <button
              type="button"
              onClick={() => setShowSynastryModal(true)}
              className="bg-gradient-to-r from-cyan-500/20 to-purple-500/25 hover:from-cyan-500/35 hover:to-purple-500/40 border border-cyan-400/40 px-2 sm:px-2.5 py-1 rounded-full text-cyan-200 font-extrabold text-[10px] sm:text-[11px] flex items-center gap-1 transition cursor-pointer shadow-sm"
              title="Ver compatibilidad y sinastría astral profunda"
            >
              <Sparkles size={11} className="text-amber-300 shrink-0" />
              <span>{activeUser.affinity || '90%'}</span>
            </button>

            {/* Personalización de Tema del Chat */}
            <button
              type="button"
              onClick={() => setShowThemeModal(true)}
              className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-purple-300 hover:text-white transition cursor-pointer"
              title="Personalizar colores y fondo del chat"
            >
              <Palette size={14} />
            </button>

            {/* Buscar en el chat (visible directo en escritorio y también en menú ⋮) */}
            <button
              type="button"
              onClick={() => {
                setShowChatSearch(prev => !prev);
                if (showChatSearch) setChatSearchQuery('');
              }}
              className={`hidden sm:inline-flex p-1.5 rounded-full border transition cursor-pointer ${
                showChatSearch
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                  : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
              }`}
              title="Buscar en esta conversación"
            >
              <Search size={14} />
            </button>

            {/* Menú de Opciones y Seguridad ⋮ */}
            <button
              type="button"
              onClick={() => {
                setConfirmUnmatchMode(null);
                setShowOptionsModal(true);
              }}
              className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-gray-300 hover:text-white transition cursor-pointer"
              title="Opciones del vínculo"
            >
              <MoreVertical size={15} />
            </button>
          </div>
        </div>

        {/* Barra desplegable de búsqueda en el chat */}
        {showChatSearch && (
          <div className="relative animate-fadeIn">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={chatSearchQuery}
              onChange={(e) => setChatSearchQuery(e.target.value)}
              placeholder="Buscar palabra o mensaje en este chat..."
              className="w-full bg-black/75 border border-cyan-500/35 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={() => {
                if (chatSearchQuery) setChatSearchQuery('');
                else setShowChatSearch(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Aviso de error no intrusivo */}
        {chatError && (
          <div className="px-3 py-2 rounded-xl bg-rose-950/75 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2 animate-fadeIn">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="text-rose-400 shrink-0" />
              <span>{chatError}</span>
            </div>
            <button type="button" onClick={() => setChatError('')} className="text-rose-300 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* ── FLUJO DE MENSAJES PERSONALIZADO CON SEPARADORES DE FECHA ── */}
        <div
          onClick={() => {
            if (activeActionMsgId) setActiveActionMsgId(null);
          }}
          className={`flex-1 overflow-y-auto space-y-2.5 p-3 rounded-2xl glass-panel border transition-colors duration-500 ${activeTheme.areaClass}`}
        >
          {loadingChat ? (
            <div className="text-center py-12 text-cyan-400 animate-pulse text-xs tracking-widest uppercase">
              Abriendo canal cósmico...
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-6 px-3 space-y-3">
              <div className="w-12 h-12 rounded-full bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center mx-auto text-cyan-300">
                <Sparkles size={22} />
              </div>
              <div>
                <h5 className="text-sm font-bold text-white">¡Hicieron Resonancia Astral!</h5>
                <p className="text-xs text-gray-300 max-w-xs mx-auto mt-1 font-light">
                  {mySign} y {activeUser.sign} comparten un {activeUser.affinity || '90%'} de afinidad. Toca su foto arriba para explorar su perfil o elige un rompehielos:
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1 max-w-sm mx-auto">
                {icebreakers.slice(0, 3).map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSendMessage(prompt)}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/50 text-left text-gray-200 hover:text-cyan-200 transition text-[11px] flex items-center justify-between group cursor-pointer"
                  >
                    <span>"{prompt}"</span>
                    <Send size={12} className="text-cyan-400 opacity-70 group-hover:opacity-100 transition shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="text-center py-8 text-xs text-gray-400">
              No se encontraron mensajes con "{chatSearchQuery}".
            </div>
          ) : (
            visibleMessages.map((msg, idx) => {
              const isMine =
                msg.sender_id === 'me' ||
                (currentUser?.id && (msg.sender_id === currentUser.id || msg.sender_id === currentUser.raw_id)) ||
                (currentUser?.email && msg.sender_id?.toLowerCase() === currentUser.email.toLowerCase()) ||
                (msg.sender_id !== activeUser.id && msg.sender_id !== 'zodia_bot');

              const parsed = parseStructuredMessage(msg.content);
              const audioData = parsed?.type === 'audio' ? parsed : null;
              const imageData = parsed?.type === 'image' ? parsed : null;
              const replyData = parsed?.type === 'reply' ? parsed : null;
              const cosmicPromptData = parsed?.type === 'cosmic_prompt' ? parsed : null;
              const gameInviteData = parsed?.type === 'game_invite' ? parsed : null;
              const isTriviaChallengeText = !parsed && typeof msg.content === 'string' && msg.content.includes('Desafío Preguntados');
              const quotedReply = parsed?.replyTo || null;

              const msgDate = parseUtcDate(msg.created_at);
              const dayKey = getCalendarDayKey(msgDate);
              let showDaySeparator = false;
              if (dayKey && dayKey !== lastRenderedDayKey) {
                showDaySeparator = true;
                lastRenderedDayKey = dayKey;
              }

              const formattedTime = msgDate
                ? msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '';

              const reactionChips = groupReactions(msg.reactions, myIdsSet);
              const isActionOpen = activeActionMsgId === msg.id;
              const isRealMsg = !String(msg.id).startsWith('temp_');

              return (
                <React.Fragment key={msg.id || idx}>
                  {/* Píldora separadora de día (Hoy, Ayer, fecha) */}
                  {showDaySeparator && (
                    <div className="flex items-center justify-center my-2 select-none">
                      <span className="px-3 py-0.5 rounded-full bg-black/60 border border-white/10 text-[10px] font-semibold text-gray-300 tracking-wide shadow-sm">
                        {formatDaySeparatorLabel(msgDate)}
                      </span>
                    </div>
                  )}

                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {/* Barra flotante contextual de Reacciones, Responder y Borrar */}
                    {isActionOpen && isRealMsg && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`mb-1.5 flex items-center gap-1 px-2 py-1 rounded-2xl bg-[#0b1022]/95 border border-cyan-400/35 shadow-xl animate-fadeIn z-10 flex-wrap ${
                          isMine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {QUICK_REACTIONS.map(emoji => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg, emoji)}
                            className="w-7 h-7 rounded-full hover:bg-white/15 active:scale-110 flex items-center justify-center text-sm transition cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                        <span className="w-px h-4 bg-white/15 mx-0.5" />
                        <button
                          type="button"
                          onClick={() => handleStartReply(msg, isMine)}
                          className="px-2 py-1 rounded-xl hover:bg-white/10 text-[10px] font-bold text-cyan-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Reply size={11} /> Responder
                        </button>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => handleDeleteOwnMessage(msg.id)}
                            className="px-2 py-1 rounded-xl hover:bg-rose-500/20 text-[10px] font-bold text-rose-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={11} /> Borrar
                          </button>
                        )}
                      </div>
                    )}

                    {/* Contenedor de burbuja + botón rápido de reacción/acciones */}
                    <div className={`flex items-end gap-1.5 max-w-[88%] sm:max-w-[80%] group ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isRealMsg) {
                            setActiveActionMsgId(prev => (prev === msg.id ? null : msg.id));
                          }
                        }}
                        className={`px-3.5 py-2.5 transition cursor-pointer ${
                          cosmicPromptData
                            ? 'rounded-2xl bg-gradient-to-br from-purple-950/90 via-indigo-950/90 to-cyan-950/90 border border-purple-400/45 text-white shadow-[0_0_24px_rgba(168,85,247,0.25)]'
                            : (gameInviteData || isTriviaChallengeText)
                              ? 'rounded-2xl bg-gradient-to-br from-rose-950/90 via-[#15102b]/95 to-cyan-950/90 border border-rose-400/45 text-white shadow-[0_0_24px_rgba(244,63,94,0.2)]'
                            : isMine
                              ? `${activeTheme.myBubbleClass} rounded-2xl rounded-tr-none`
                              : 'bg-white/10 text-gray-100 rounded-2xl rounded-tl-none border border-white/15 backdrop-blur-md shadow-md'
                        }`}
                      >
                        {/* Bloque de mensaje citado si es una respuesta */}
                        {quotedReply && (
                          <div className={`mb-2 px-2.5 py-1.5 rounded-xl border-l-2 text-[10px] ${
                            isMine
                              ? 'bg-black/30 border-white/70 text-white/90'
                              : 'bg-black/40 border-cyan-400 text-gray-200'
                          }`}>
                            <span className="font-bold block text-[10px] opacity-90">
                              ↩ {quotedReply.senderName || 'Mensaje'}
                            </span>
                            <span className="line-clamp-2 opacity-80 font-light">
                              {quotedReply.preview}
                            </span>
                          </div>
                        )}

                        {/* CONTENIDO SEGÚN TIPO DE MENSAJE */}
                        {audioData ? (
                          <AudioMessagePlayer
                            audioUrl={audioData.audioUrl}
                            duration={audioData.duration}
                            isMine={isMine}
                          />
                        ) : imageData && imageData.viewOnce ? (
                          /* FOTO EFÍMERA / 1 SOLA VISTA (10S) */
                          <div className="space-y-1.5 min-w-[205px]">
                            {imageData.viewed ? (
                              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-gray-300/80 select-none">
                                <Sparkles size={15} className="text-purple-300/70 shrink-0" />
                                <div>
                                  <p className="text-xs font-semibold italic">Foto efímera vista</p>
                                  <p className="text-[9px] opacity-70">Autodestruida tras su lectura</p>
                                </div>
                              </div>
                            ) : isMine ? (
                              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/30 border border-white/20 text-white select-none">
                                <Lock size={15} className="text-amber-300 shrink-0" />
                                <div>
                                  <p className="text-xs font-bold">Foto Efímera (1 vista • 10s)</p>
                                  <p className="text-[10px] opacity-80">Enviada • Pendiente de abrir</p>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={openingEphemeralId === msg.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEphemeralPhoto(msg);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/25 via-pink-500/25 to-purple-600/25 hover:from-amber-500/35 hover:to-purple-500/40 border border-amber-300/50 text-left transition shadow-[0_0_15px_rgba(245,158,11,0.25)] cursor-pointer"
                              >
                                <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shrink-0">
                                  {openingEphemeralId === msg.id ? (
                                    <Loader2 size={15} className="text-amber-200 animate-spin" />
                                  ) : (
                                    <Eye size={15} className="text-amber-200" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-amber-100">
                                    Foto Efímera • 1 Vista
                                  </p>
                                  <p className="text-[10px] text-amber-200/90">
                                    Toca para revelar durante 10s
                                  </p>
                                </div>
                              </button>
                            )}
                            {imageData.caption && (
                              <p className="text-xs leading-relaxed whitespace-pre-wrap font-light pt-0.5">
                                {imageData.caption}
                              </p>
                            )}
                          </div>
                        ) : imageData && imageData.imageUrl ? (
                          /* FOTO PERMANENTE */
                          <div className="space-y-1.5">
                            <img
                              src={imageData.imageUrl}
                              alt={imageData.caption || 'Foto compartida'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxImageUrl(imageData.imageUrl);
                              }}
                              className="rounded-xl max-h-60 w-auto object-cover cursor-pointer border border-white/15 hover:opacity-95 transition"
                              loading="lazy"
                              decoding="async"
                            />
                            {imageData.caption && (
                              <p className="text-xs leading-relaxed whitespace-pre-wrap font-light">
                                {imageData.caption}
                              </p>
                            )}
                          </div>
                        ) : cosmicPromptData ? (
                          /* TARJETA DE PREGUNTA CÓSMICA PARA DOS */
                          <div className="space-y-1.5 max-w-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[9px] font-extrabold uppercase tracking-widest text-amber-300 flex items-center gap-1">
                                <Sparkles size={11} /> Dinámica para Dos • {cosmicPromptData.category || 'Conexión'}
                              </span>
                            </div>
                            <p className="text-xs sm:text-[13px] font-medium text-white leading-relaxed italic">
                              "{cosmicPromptData.question}"
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartReply(msg, isMine);
                              }}
                              className="text-[10px] font-bold text-cyan-300 hover:text-white underline pt-0.5 cursor-pointer"
                            >
                              ↩ Responder a esta pregunta
                            </button>
                          </div>
                        ) : (gameInviteData || isTriviaChallengeText) ? (
                          /* TARJETA INTERACTIVA DE DESAFÍO / JUEGO CASUAL */
                          <div className="space-y-2 max-w-xs">
                            <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-widest text-rose-300">
                              <Gamepad2 size={12} />
                              <span>{gameInviteData ? `Invitación • ${gameInviteData.label || 'Juego Astral'}` : 'Desafío • Preguntados «Conectar»'}</span>
                            </div>
                            <p className="text-xs leading-relaxed text-white/95 font-light">
                              {gameInviteData ? (gameInviteData.text || `¿Jugamos una partida rápida de ${gameInviteData.label}?`) : msg.content}
                            </p>
                            {onOpenGame && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenGame(gameInviteData?.gameId || 'trivia');
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-400 via-fuchsia-400 to-cyan-400 px-3 py-1.5 text-[11px] font-black text-black hover:brightness-110 transition cursor-pointer"
                              >
                                <Gamepad2 size={13} />
                                <span>Jugar ahora</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          /* TEXTO PLANO O RESPUESTA DE TEXTO */
                          <p className="text-xs leading-relaxed whitespace-pre-wrap font-light">
                            {replyData ? replyData.text : msg.content}
                          </p>
                        )}

                        {/* Hora local exacta + checks de lectura */}
                        <div className={`flex items-center justify-end gap-1 mt-1 ${isMine ? 'text-white/80' : 'text-gray-400'}`}>
                          {formattedTime && <span className="text-[9px]">{formattedTime}</span>}
                          {isMine && (
                            <span title={msg.is_read ? 'Leído' : 'Entregado'}>
                              {msg.is_read ? (
                                <CheckCheck size={12} className="text-cyan-200 font-bold" />
                              ) : (
                                <Check size={12} className="text-white/70" />
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Botón rápido de reacción / responder */}
                      {isRealMsg && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveActionMsgId(prev => (prev === msg.id ? null : msg.id));
                          }}
                          className={`p-1 rounded-full text-gray-400 hover:text-cyan-300 hover:bg-white/10 transition shrink-0 cursor-pointer ${
                            isActionOpen ? 'opacity-100 text-cyan-300 bg-white/10' : 'opacity-60 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                          title="Reaccionar o responder"
                        >
                          <Smile size={13} />
                        </button>
                      )}
                    </div>

                    {/* Píldoras de reacciones activas debajo de la burbuja */}
                    {reactionChips.length > 0 && (
                      <div className={`flex items-center gap-1 mt-1 flex-wrap ${isMine ? 'justify-end pr-1' : 'justify-start pl-1'}`}>
                        {reactionChips.map(chip => (
                          <button
                            key={chip.emoji}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleReaction(msg, chip.emoji);
                            }}
                            className={`px-1.5 py-0.5 rounded-full text-[10px] flex items-center gap-1 border transition cursor-pointer ${
                              chip.isMine
                                ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                                : 'bg-black/60 border-white/15 text-gray-200 hover:border-white/30'
                            }`}
                          >
                            <span>{chip.emoji}</span>
                            {chip.count > 1 && <span className="font-bold">{chip.count}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}

          {isUploadingAudio && (
            <div className="flex justify-end">
              <div className="bg-cyan-500/20 text-cyan-200 rounded-2xl rounded-tr-none border border-cyan-400/40 px-3 py-1.5 text-xs flex items-center gap-2 animate-pulse">
                <Loader2 size={13} className="animate-spin" />
                <span>Transmitiendo nota de voz...</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* ── BARRA DE RESPUESTA CITADA ACTIVA ── */}
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cyan-950/60 border border-cyan-400/40 animate-fadeIn">
            <div className="min-w-0 border-l-2 border-cyan-400 pl-2">
              <p className="text-[10px] font-bold text-cyan-300">
                Respondiendo a {replyingTo.senderName}
              </p>
              <p className="text-[11px] text-gray-300 truncate">
                {replyingTo.preview}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* ── PREVISUALIZACIÓN DE FOTO DESDE DISPOSITIVO + SWITCH "1 VISTA (10S)" ── */}
        {selectedPhotoPreview && (
          <div className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-[#0b1329]/95 border border-cyan-400/40 animate-fadeIn">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={selectedPhotoPreview}
                  alt="Vista previa"
                  className={`w-11 h-11 rounded-xl object-cover border ${
                    isViewOncePhoto ? 'border-amber-400 blur-[1.5px]' : 'border-cyan-400/50'
                  }`}
                />
                {isViewOncePhoto && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-xl text-amber-300 font-black text-[10px]">
                    1×
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-white truncate">
                  {isViewOncePhoto ? '🔒 Foto Efímera (1 vista • 10s)' : '📷 Foto permanente'}
                </p>
                <p className="text-[10px] text-gray-400 truncate">
                  {isViewOncePhoto
                    ? 'Se autodestruirá de Zodia tras abrirse'
                    : 'Toca el botón derecho para hacerla temporal'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Toggle Foto Efímera de 1 Sola Vista */}
              <button
                type="button"
                onClick={() => setIsViewOncePhoto(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold border flex items-center gap-1 transition cursor-pointer ${
                  isViewOncePhoto
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                    : 'bg-white/5 border-white/15 text-gray-300 hover:text-white'
                }`}
                title="Activar o desactivar foto temporal de una sola vista (10 segundos)"
              >
                <Eye size={12} />
                <span>1 Vista</span>
              </button>

              <button
                type="button"
                onClick={handleClearSelectedPhoto}
                className="p-1.5 rounded-full bg-black/50 text-gray-300 hover:text-rose-300 transition cursor-pointer"
                title="Quitar foto"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* ── BARRA DE ACCIONES RÁPIDAS: ORÁCULO IA + PREGUNTA PARA DOS + SINASTRÍA ── */}
        <div className="flex items-center justify-between gap-1.5 pb-0.5 px-0.5 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowOraculoModal(true)}
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-purple-900/45 via-cyan-900/45 to-blue-900/45 hover:from-purple-900/70 hover:to-cyan-800/70 border border-cyan-400/40 text-[10px] sm:text-[11px] text-cyan-200 hover:text-white transition flex items-center gap-1 shadow-sm font-semibold cursor-pointer"
            >
              <Sparkles size={12} className="text-amber-300" />
              <span>Oráculo Rompehielos</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPromptIdx(Math.floor(Math.random() * COSMIC_COUPLE_PROMPTS.length));
                setShowPromptModal(true);
              }}
              className="px-2.5 py-1 rounded-full bg-purple-950/50 hover:bg-purple-900/60 border border-purple-400/35 text-[10px] sm:text-[11px] text-purple-200 hover:text-white transition flex items-center gap-1 font-semibold cursor-pointer"
            >
              <Compass size={12} className="text-pink-300" />
              <span>Pregunta para Dos</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGameModal(true)}
              className="px-2.5 py-1 rounded-full bg-rose-950/50 hover:bg-rose-900/60 border border-rose-400/35 text-[10px] sm:text-[11px] text-rose-200 hover:text-white transition flex items-center gap-1 font-semibold cursor-pointer"
            >
              <Gamepad2 size={12} className="text-rose-300" />
              <span>Jugar juntos</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSynastryModal(true)}
            className="text-[10px] text-gray-400 hover:text-cyan-300 font-medium hidden sm:inline-flex items-center gap-1 transition cursor-pointer shrink-0"
          >
            <span>Sinastría {profile?.sign || 'Cosmos'} + {activeUser.sign || 'Cosmos'}</span>
          </button>
        </div>

        {/* ── BARRA DE ENVÍO, FOTO Y GRABACIÓN DE VOZ ── */}
        {isRecording ? (
          <div className="flex items-center justify-between p-2 rounded-2xl bg-red-950/45 border border-red-500/40 shadow-lg animate-pulse">
            <div className="flex items-center gap-2 px-3 text-red-300 text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <span>Grabando: {recordingTime}s / 20s</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecording}
                className="p-2 text-gray-300 hover:text-red-400 rounded-full hover:bg-white/5 transition cursor-pointer"
                title="Cancelar grabación"
              >
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                onClick={stopAndSendRecording}
                className="btn-mystic px-4 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Send size={13} /> Enviar Audio
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isProcessingPhoto || sending}
              className="p-3 text-purple-300 hover:text-white bg-purple-500/10 hover:bg-purple-500/25 border border-purple-500/30 rounded-xl transition shadow-md disabled:opacity-40 shrink-0 cursor-pointer"
              title="Adjuntar foto permanente o de 1 sola vista"
            >
              {isProcessingPhoto ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />}
            </button>

            <input
              ref={inputRef}
              type="text"
              placeholder={
                selectedPhotoFile
                  ? (isViewOncePhoto ? 'Comentario para la foto efímera...' : 'Añade un comentario opcional...')
                  : replyingTo
                    ? `Responde a ${replyingTo.senderName}...`
                    : `Escribe a ${(activeUser.name || 'Sintonizador').split(' ')[0]}...`
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="flex-1 min-w-0 bg-black/75 border border-cyan-500/30 rounded-xl px-3.5 py-3 text-xs text-white focus:border-cyan-400 outline-none transition shadow-inner placeholder:text-gray-500"
            />

            <button
              type="button"
              onClick={startRecording}
              disabled={sending}
              className="p-3 text-cyan-400 hover:text-white bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-xl transition shadow-md disabled:opacity-40 shrink-0 cursor-pointer"
              title="Grabar nota de voz (máx 20s)"
            >
              <Mic size={16} />
            </button>

            <button
              type="submit"
              disabled={(!inputText.trim() && !selectedPhotoFile) || sending}
              className="btn-mystic px-4 py-3 rounded-xl text-white flex items-center justify-center disabled:opacity-40 transition-all shadow-lg shrink-0 cursor-pointer"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>
        )}

        {/* ===================================================================== */}
        {/* MODALES FLOTANTES EN VIEWPORT PORTAL (100% VISIBLES SIN HACER SCROLL) */}
        {/* ===================================================================== */}

        {/* 1. VISOR DE FOTO EFÍMERA (1 SOLA VISTA • 10 SEGUNDOS) */}
        {ephemeralViewer && (
          <ViewportPortal>
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-between p-4 select-none animate-fadeIn"
            >
              {/* Barra superior de progreso de autodestrucción */}
              <div className="w-full max-w-lg space-y-2.5 pt-1">
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 via-pink-500 to-purple-500 transition-all duration-1000 ease-linear"
                    style={{ width: `${(ephemeralViewer.secondsLeft / ephemeralViewer.totalSeconds) * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-white">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold text-[11px] flex items-center gap-1.5">
                      <Clock size={12} /> {ephemeralViewer.secondsLeft}s
                    </span>
                    <span className="text-gray-300 text-[11px] truncate max-w-[180px]">
                      Foto efímera de <strong>{ephemeralViewer.senderName}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEphemeralViewer(null)}
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                    title="Cerrar ahora"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Imagen protegida contra descarga directa */}
              <div className="relative flex-1 flex items-center justify-center w-full max-w-lg my-2 overflow-hidden">
                <img
                  src={ephemeralViewer.dataUrl}
                  alt="Foto efímera"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="max-w-full max-h-[72dvh] rounded-2xl object-contain shadow-[0_0_50px_rgba(245,158,11,0.2)] border border-white/15 pointer-events-none select-none"
                />
              </div>

              <div className="w-full max-w-md text-center space-y-1.5 pb-2">
                {ephemeralViewer.caption && (
                  <p className="text-sm text-white font-medium bg-white/10 border border-white/10 rounded-xl px-3.5 py-2">
                    {ephemeralViewer.caption}
                  </p>
                )}
                <p className="text-[10px] text-amber-200/80 uppercase tracking-widest">
                  🔒 Vista única • Eliminada permanentemente del servidor
                </p>
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* 2. VISOR LIGHTBOX PARA FOTOS PERMANENTES */}
        {lightboxImageUrl && (
          <ViewportPortal>
            <div
              onClick={() => setLightboxImageUrl(null)}
              className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4 animate-fadeIn"
            >
              <button
                type="button"
                onClick={() => setLightboxImageUrl(null)}
                className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X size={20} />
              </button>
              <img
                src={lightboxImageUrl}
                alt="Imagen ampliada"
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[85dvh] rounded-2xl object-contain shadow-2xl border border-white/10"
              />
            </div>
          </ViewportPortal>
        )}

        {/* 3. MODAL DE VISITA AL PERFIL COMPLETO DEL INTERLOCUTOR */}
        <AstralPortalModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          maxWidth="max-w-md"
          className="bg-gradient-to-b from-[#0b1124] via-[#070a16] to-[#04050a] border border-cyan-500/35 p-0 overflow-hidden shadow-[0_0_70px_rgba(6,182,212,0.25)]"
        >
          {/* Galería fotográfica superior */}
          <div className="relative w-full h-72 sm:h-80 bg-black overflow-hidden">
            <img
              src={profileSlides[profilePhotoIdx % profileSlides.length]}
              alt={activeUser.name}
              onClick={() => setLightboxImageUrl(profileSlides[profilePhotoIdx % profileSlides.length])}
              className="w-full h-full object-cover object-[center_20%] cursor-pointer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070a16] via-transparent to-black/40 pointer-events-none" />

            {/* Indicadores de galería si tiene varias fotos */}
            {profileSlides.length > 1 && (
              <>
                <div className="absolute top-3 left-3 right-12 flex items-center gap-1">
                  {profileSlides.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setProfilePhotoIdx(i)}
                      className={`h-1 flex-1 rounded-full transition cursor-pointer ${
                        i === (profilePhotoIdx % profileSlides.length) ? 'bg-white' : 'bg-white/35'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setProfilePhotoIdx(prev => (prev - 1 + profileSlides.length) % profileSlides.length)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/80 transition cursor-pointer"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setProfilePhotoIdx(prev => (prev + 1) % profileSlides.length)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/80 transition cursor-pointer"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowProfileModal(false)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xl font-extrabold text-white">
                    {activeUser.name}{activeUser.age ? `, ${activeUser.age}` : ''}
                  </h3>
                  {activeUser.is_verified && (
                    <ShieldCheck size={17} className="text-cyan-400 shrink-0" />
                  )}
                </div>
                {activeUser.location && (
                  <p className="text-xs text-gray-300 flex items-center gap-1 mt-0.5">
                    <MapPin size={12} className="text-cyan-400 shrink-0" />
                    <span>{activeUser.location}</span>
                  </p>
                )}
              </div>

              <span className="px-2.5 py-1 rounded-full bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 font-extrabold text-xs backdrop-blur-md shrink-0">
                {activeUser.affinity || '90%'} Afín
              </span>
            </div>
          </div>

          {/* Detalles Astrales, Bio, Video e Intereses */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <ZodiacBadge sign={activeUser.sign || 'Cosmos'} size="sm" />
              <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-cyan-200 font-semibold">
                Elemento {activeUser.element || 'Éter'}
              </span>
              {activeUser.path && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 font-semibold">
                  Camino {activeUser.path}
                </span>
              )}
              {activeUser.intent && (
                <span className="px-2.5 py-1 rounded-full bg-pink-500/15 border border-pink-400/30 text-[11px] text-pink-200 font-semibold">
                  {activeUser.intent}
                </span>
              )}
            </div>

            {activeUser.archetype && (
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="text-[10px] uppercase tracking-widest text-cyan-400 font-bold block">
                  Arquetipo Astral
                </span>
                <p className="text-xs font-bold text-white">{activeUser.archetype}</p>
                {activeUser.luz && (
                  <p className="text-[11px] text-gray-300 font-light">
                    <strong className="text-amber-300">Luz:</strong> {activeUser.luz}
                  </p>
                )}
              </div>
            )}

            {activeUser.bio ? (
              <div className="space-y-1">
                <h4 className="text-[10px] uppercase tracking-widest text-gray-400 font-bold">
                  Sobre {activeUser.name?.split(' ')[0]}
                </h4>
                <p className="text-xs text-gray-200 leading-relaxed font-light whitespace-pre-wrap">
                  {activeUser.bio}
                </p>
              </div>
            ) : (
              <p className="text-xs text-gray-400 italic">
                {activeUser.name?.split(' ')[0]} aún no ha añadido una biografía extendida.
              </p>
            )}

            {activeUser.video_url && (
              <div className="space-y-1.5">
                <h4 className="text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
                  Mini-Video de Presentación
                </h4>
                <video
                  src={activeUser.video_url}
                  controls
                  playsInline
                  className="w-full max-h-56 rounded-2xl bg-black border border-white/10 object-cover"
                />
              </div>
            )}

            {Array.isArray(activeUser.interests) && activeUser.interests.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-[10px] uppercase tracking-widest text-gray-400 font-bold">
                  Pasiones & Estilo de Vida
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {activeUser.interests.map((tag, i) => {
                    const isShared = myInterestsSet.has(String(tag).toLowerCase());
                    return (
                      <span
                        key={i}
                        className={`px-2.5 py-1 rounded-full text-[11px] border ${
                          isShared
                            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 font-bold'
                            : 'bg-white/5 border-white/10 text-gray-300'
                        }`}
                      >
                        {isShared ? `✨ ${tag}` : tag}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  setShowSynastryModal(true);
                }}
                className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:opacity-95 transition cursor-pointer"
              >
                <Sparkles size={14} />
                Ver Sinastría & Compatibilidad
              </button>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-gray-200 text-xs font-semibold transition cursor-pointer"
              >
                Volver al Chat
              </button>
            </div>
          </div>
        </AstralPortalModal>

        {/* 4. MODAL DE SINASTRÍA Y COMPATIBILIDAD PROFUNDA */}
        <AstralSynastryModal
          isOpen={showSynastryModal}
          onClose={() => setShowSynastryModal(false)}
          profileA={profile}
          candidate={activeUser}
          onSendToChat={(messageText) => {
            handleSendMessage(messageText);
          }}
        />

        {/* 5. MODAL DE PERSONALIZACIÓN DE COLORES Y FONDO DEL CHAT */}
        <AstralPortalModal
          isOpen={showThemeModal}
          onClose={() => setShowThemeModal(false)}
          maxWidth="max-w-sm"
          className="bg-[#0b1022] border border-purple-500/35 p-5 space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette size={18} className="text-purple-400" />
              <h3 className="text-sm font-bold text-white">Personalizar Atmósfera del Chat</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowThemeModal(false)}
              className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <p className="text-xs text-gray-400 font-light">
            Elige los colores de tus burbujas y el fondo estelar para tu conversación con <strong className="text-white">{activeUser.name?.split(' ')[0]}</strong>:
          </p>

          <div className="space-y-2">
            {Object.values(CHAT_THEMES).map(theme => {
              const isSelected = selectedThemeKey === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    handleSelectTheme(theme.id);
                    setShowThemeModal(false);
                  }}
                  className={`w-full p-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-white/10 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]'
                      : 'bg-black/40 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-8 h-8 rounded-full bg-gradient-to-br ${theme.swatch} shrink-0 border border-white/25 shadow-inner`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{theme.name}</p>
                      <p className="text-[10px] text-gray-400 truncate">{theme.desc}</p>
                    </div>
                  </div>
                  {isSelected && <Check size={15} className="text-cyan-300 shrink-0" />}
                </button>
              );
            })}
          </div>
        </AstralPortalModal>

        {/* 6. MODAL DE DINÁMICA "PREGUNTA CÓSMICA PARA DOS" */}
        <AstralPortalModal
          isOpen={showPromptModal}
          onClose={() => setShowPromptModal(false)}
          maxWidth="max-w-sm"
          className="bg-gradient-to-b from-[#160b28] via-[#0c081a] to-[#06050c] border border-purple-400/40 p-5 space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <Sparkles size={13} /> Dinámica para Dos • {currentPrompt.category}
            </span>
            <button
              type="button"
              onClick={() => setShowPromptModal(false)}
              className="p-1 rounded-full text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-white/5 border border-purple-400/25 text-center space-y-2">
            <p className="text-sm text-white font-medium italic leading-relaxed">
              "{currentPrompt.question}"
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPromptIdx(prev => (prev + 1) % COSMIC_COUPLE_PROMPTS.length)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-gray-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw size={13} /> Otra
            </button>
            <button
              type="button"
              onClick={handleSendCosmicPrompt}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:opacity-95 transition cursor-pointer"
            >
              <Send size={13} /> Lanzar Pregunta al Chat
            </button>
          </div>
        </AstralPortalModal>

        {/* 6b. MODAL INVITAR A JUEGO CASUAL DESDE EL CHAT */}
        <AstralPortalModal
          isOpen={showGameModal}
          onClose={() => setShowGameModal(false)}
          maxWidth="max-w-sm"
          className="bg-[#0b1022] border border-rose-400/35 p-5 space-y-3 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Gamepad2 size={16} className="text-rose-300" /> Invitar a {activeUser.name?.split(' ')[0]}
            </h4>
            <button
              type="button"
              onClick={() => setShowGameModal(false)}
              className="p-1 rounded-full text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
          <p className="text-xs text-gray-300">
            Envía una tarjeta interactiva al chat para romper el hielo jugando.
          </p>
          <div className="space-y-2">
            {[
              { id: 'trivia', label: 'Preguntados «Conectar»', desc: '5 preguntas de afinidad y astrología', text: '¿Jugamos una ronda de Preguntados «Conectar» para comparar respuestas?' },
              { id: 'escoba', label: 'La Escoba Zodia', desc: 'Partida rápida de cartas sumando 15', text: '¡Te desafío a una mano rápida de La Escoba Zodia!' },
              { id: 'ludo', label: 'Ludo Astral', desc: 'Carrera elemental de 4 facciones', text: '¿Nos echamos una partida de Ludo Astral?' },
              { id: 'zelios', label: 'Zelios RPG', desc: 'Compañeros en el Mapa Estelar', text: '¿Entras a Zelios? ¡Agreguémonos como compañeros en el Árbol de la Vida!' },
            ].map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => handleSendGameInvite(game.id, game.label, game.text)}
                className="w-full min-h-[52px] rounded-2xl border border-white/10 hover:border-rose-400/50 bg-white/[0.04] hover:bg-rose-500/10 px-3.5 py-2.5 text-left transition cursor-pointer"
              >
                <div className="text-xs font-bold text-white">{game.label}</div>
                <div className="text-[11px] text-gray-400">{game.desc}</div>
              </button>
            ))}
          </div>
        </AstralPortalModal>

        {/* 7. MENÚ DE OPCIONES Y SEGURIDAD DEL CHAT (⋮) */}
        <AstralPortalModal
          isOpen={showOptionsModal}
          onClose={() => {
            setShowOptionsModal(false);
            setConfirmUnmatchMode(null);
          }}
          maxWidth="max-w-xs"
          className="bg-[#0b1022] border border-cyan-500/30 p-4 space-y-2.5 shadow-2xl"
        >
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <span className="text-xs font-bold text-white truncate">
              Opciones con {activeUser.name?.split(' ')[0]}
            </span>
            <button
              type="button"
              onClick={() => setShowOptionsModal(false)}
              className="p-1 rounded-full text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {!confirmUnmatchMode ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  handleOpenInterlocutorProfile();
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <User size={15} className="text-cyan-400" />
                <span>Ver perfil astral completo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  setShowSynastryModal(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <Sparkles size={15} className="text-amber-300" />
                <span>Compatibilidad & Sinastría ({activeUser.affinity || '90%'})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  setShowThemeModal(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <Palette size={15} className="text-purple-300" />
                <span>Personalizar colores y fondo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  setShowChatSearch(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <Search size={15} className="text-cyan-300" />
                <span>Buscar mensajes en el chat</span>
              </button>

              <div className="pt-1.5 border-t border-white/10 space-y-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmUnmatchMode('unmatch')}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-950/30 hover:bg-rose-900/40 text-xs text-rose-200 flex items-center gap-2.5 transition cursor-pointer"
                >
                  <UserX size={15} className="text-rose-400" />
                  <span>Deshacer vínculo y borrar chat</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = activeUser;
                    setShowOptionsModal(false);
                    setReportTarget({
                      targetType: 'user',
                      targetId: target.id,
                      targetUserId: target.id,
                      targetLabel: target.name || 'Usuario'
                    });
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-amber-950/30 hover:bg-amber-900/40 text-xs text-amber-200 flex items-center gap-2.5 transition cursor-pointer"
                >
                  <Flag size={15} className="text-amber-400" />
                  <span>Reportar usuario</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmUnmatchMode('block')}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 text-xs text-rose-300 font-semibold flex items-center gap-2.5 transition cursor-pointer"
                >
                  <Ban size={15} className="text-rose-400" />
                  <span>Bloquear usuario</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <p className="text-xs text-gray-200 leading-relaxed">
                {confirmUnmatchMode === 'block'
                  ? `¿Seguro que deseas bloquear a ${activeUser.name}? Se eliminará la conversación y no volverán a cruzarse en Citas.`
                  : `¿Deseas deshacer el vínculo con ${activeUser.name}? Se eliminará el historial de mensajes para ambos.`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isUnmatching}
                  onClick={() => setConfirmUnmatchMode(null)}
                  className="flex-1 py-2 rounded-xl bg-white/10 text-xs text-gray-200 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isUnmatching}
                  onClick={() => handleUnmatchOrBlock(confirmUnmatchMode === 'block')}
                  className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  {isUnmatching ? <Loader2 size={13} className="animate-spin" /> : 'Confirmar'}
                </button>
              </div>
            </div>
          )}
        </AstralPortalModal>

        {/* 8. MODAL DEL ASISTENTE ORÁCULO IA */}
        <AstralPortalModal
          isOpen={showOraculoModal && Boolean(activeUser)}
          onClose={() => setShowOraculoModal(false)}
          maxWidth="max-w-md"
        >
          <AstralIcebreakerAssistant
            myProfile={profile}
            targetUser={activeUser}
            onSelectIcebreaker={(promptText) => {
              setInputText(promptText);
              setShowOraculoModal(false);
            }}
            onClose={() => setShowOraculoModal(false)}
          />
        </AstralPortalModal>

        {/* 9. MODAL DE REPORTE DE SEGURIDAD */}
        <ReportUserModal
          isOpen={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget?.targetType || 'user'}
          targetId={reportTarget?.targetId}
          targetUserId={reportTarget?.targetUserId}
          targetLabel={reportTarget?.targetLabel}
          onReported={({ blocked }) => {
            if (blocked) {
              handleUnmatchOrBlock(true);
            }
          }}
        />
      </div>
    );
  }

  // ── RENDER 2: LISTA DE MATCHES Y CONVERSACIONES CON FECHAS ─────────────────
  return (
    <div className="space-y-4 animate-fadeIn px-2 sm:px-4">
      {/* Cabecera + Buscador */}
      <div className="glass-panel p-4 sm:p-5 relative overflow-hidden bg-gradient-to-r from-purple-950/40 via-cyan-950/30 to-black/70 border border-cyan-500/20 shadow-md space-y-3">
        <div className="absolute top-0 right-0 w-36 h-36 bg-purple-500/10 rounded-full blur-3xl -z-10" />
        <div>
          <h3 className="mystic-font text-xl text-white mb-1 flex items-center gap-2">
            <Heart className="text-pink-400 fill-current" size={20} /> Vínculos & Conexiones
          </h3>
          <p className="text-xs text-gray-300 font-light leading-relaxed">
            Tus sintonías mutuas y conversaciones activas guiadas por la astrología.
          </p>
        </div>

        {vinculos.length > 0 && (
          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Buscar por nombre, signo o mensaje..."
              className="w-full bg-black/50 border border-white/10 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400 transition"
            />
            {listSearch && (
              <button
                type="button"
                onClick={() => setListSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── CARRUSEL DE HISTORIAS EFÍMERAS (24H) ── */}
      <AstralStoriesRail currentUser={currentUser} profile={profile} compact={true} />

      {/* ── 1. CARRUSEL SUPERIOR: NUEVAS RESONANCIAS / MATCHES RECIENTES ── */}
      {newMatches.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
              <Sparkles size={13} className="text-amber-400 animate-spin" /> Nuevas Resonancias ({newMatches.length})
            </h4>
            <span className="text-[10px] text-gray-400 font-light">Toca para chatear</span>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none px-1">
            {newMatches.map((m) => (
              <div
                key={m.id}
                onClick={() => setActiveUser(m)}
                className="flex flex-col items-center flex-shrink-0 cursor-pointer group space-y-1.5"
              >
                <div className="relative p-0.5 rounded-full bg-gradient-to-tr from-cyan-400 via-pink-500 to-purple-500 shadow-[0_0_15px_rgba(236,72,153,0.5)] group-hover:scale-105 transition-transform duration-300">
                  <div className="w-14 h-14 rounded-full overflow-hidden bg-black border border-black">
                    <img
                      src={resolveAstralImage(m, 'avatar')}
                      alt={m.name}
                      className="w-full h-full object-cover object-[center_18%]"
                    />
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-black/80 border border-cyan-400 rounded-full px-1 py-0.2 text-[9px] text-cyan-300 font-extrabold shadow">
                    {m.affinity || '90%'}
                  </div>
                </div>
                <span className="text-[11px] font-bold text-gray-200 group-hover:text-cyan-300 transition truncate max-w-[65px] text-center block">
                  {(m.name || 'Sintonizador').split(' ')[0]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 2. LISTA INFERIOR: CONVERSACIONES ACTIVAS CON FECHA Y ESTADO ── */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 px-1 flex items-center justify-between">
          <span>Conversaciones</span>
          <span className="text-cyan-400 font-normal">{activeChats.length} Activas</span>
        </h4>

        {loadingList ? (
          <div className="space-y-2">
            <ListRowSkeleton />
            <ListRowSkeleton />
            <ListRowSkeleton />
            <ListRowSkeleton />
          </div>
        ) : activeChats.length === 0 ? (
          <div className="glass-panel p-6 text-center space-y-2 border border-white/5">
            <p className="text-xs text-gray-400">
              {normalizedListSearch
                ? `No hay conversaciones que coincidan con "${listSearch}".`
                : 'Aún no tienes mensajes en curso.'}
            </p>
            {!normalizedListSearch && (
              <p className="text-[11px] text-cyan-400 font-light">
                Inicia una conversación tocando una de tus nuevas resonancias arriba o explorando en Citas.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {activeChats.map((u) => {
              const unread = Number(u.unreadCount || 0);
              const hasUnread = unread > 0 || (!u.lastMessageIsRead && !u.isSelfSender);
              const dateLabel = formatConversationListDate(u.lastMessageDate);

              return (
                <div
                  key={u.id}
                  onClick={() => setActiveUser(u)}
                  className={`glass-panel p-3.5 border transition-all cursor-pointer flex items-center justify-between group ${
                    hasUnread
                      ? 'border-cyan-400/50 bg-cyan-950/20 shadow-[0_0_18px_rgba(6,182,212,0.15)]'
                      : 'border-white/10 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full bg-black border border-cyan-500/30 overflow-hidden flex items-center justify-center shadow-inner">
                        <img
                          src={resolveAstralImage(u, 'avatar')}
                          alt={u.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-[center_18%]"
                        />
                      </div>
                      <div className="absolute -bottom-1 -right-1 bg-cyan-500 rounded-full w-4 h-4 flex items-center justify-center text-[9px] text-white font-bold shadow-md">
                        {getZodiacSymbol(u.sign)}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-white font-bold text-xs group-hover:text-cyan-400 transition-colors flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{u.name}</span>
                          {u.is_verified && (
                            <ShieldCheck size={12} className="text-cyan-400 shrink-0" />
                          )}
                          {hasUnread && (
                            <span
                              className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-pink-500 text-white text-[10px] font-extrabold inline-flex items-center justify-center shadow-[0_0_10px_rgba(236,72,153,0.7)] shrink-0"
                              title="Mensajes sin leer"
                            >
                              {unread > 0 ? (unread > 99 ? '99+' : unread) : '1'}
                            </span>
                          )}
                        </h4>
                        {dateLabel && (
                          <span className={`text-[10px] shrink-0 ${hasUnread ? 'text-cyan-300 font-bold' : 'text-gray-400'}`}>
                            {dateLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={`text-[11px] truncate ${
                          hasUnread ? 'text-white font-medium' : 'text-gray-300 font-light'
                        }`}>
                          {u.isSelfSender ? <span className="text-cyan-400 font-semibold">Tú: </span> : ''}
                          {formatLastMessagePreview(u.lastMessage)}
                        </p>

                        <span className="bg-gradient-to-r from-cyan-500/20 to-purple-500/20 border border-cyan-500/35 px-2 py-0.5 rounded-full text-cyan-300 font-extrabold text-[9px] shrink-0">
                          {u.affinity}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
