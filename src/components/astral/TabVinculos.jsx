"use client";
import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle, Send, ArrowLeft, Sparkles, UserCheck, Heart,
  Mic, Trash2, Check, CheckCheck, Loader2, Volume2, AlertCircle,
  Image as ImageIcon, Search, X
} from 'lucide-react';
import { getZodiacSymbol } from '../../lib/astrology';
import { resolveAstralImage } from '../../lib/astral-avatar';
import { generateAstrologicalIcebreakers } from '../../lib/dating';
import { apiFetch } from '../../lib/api';
import { compressImage } from '../../lib/media-processor';
import { AstralIcebreakerAssistant } from './AstralIcebreakerAssistant';
import { AstralPortalModal } from './AstralPortalModal';
import { ViewportPortal } from '../ui/ViewportPortal';
import { AstralStoriesRail } from './AstralStoriesRail';
import { playMessageSentSound, playIncomingChimeSound } from '../../lib/sound-effects';

/**
 * Reproductor Cósmico de Notas de Voz
 */
function AudioMessagePlayer({ audioUrl, duration = 8, isMine }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef(null);

  const togglePlay = () => {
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
            ? 'bg-black/50 text-cyan-300 hover:bg-black/80 border border-white/20'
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
                isMine ? 'bg-cyan-200' : 'bg-cyan-400'
              } ${isPlaying ? 'animate-pulse' : 'opacity-60'}`}
              style={{
                height: `${isPlaying ? Math.max(25, h * (0.6 + (i % 3) * 0.2)) : h}%`,
                animationDelay: `${i * 60}ms`
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-between text-[9px] opacity-80 font-mono">
          <span>{formatTime(currentTime)}</span>
          <span className="flex items-center gap-0.5">
            <Volume2 size={9} /> {formatTime(totalDuration)}
          </span>
        </div>
      </div>
    </div>
  );
}

function parseAudio(content) {
  if (!content || typeof content !== 'string') return null;
  if (content.startsWith('{"type":"audio"') || content.includes('"audioUrl"')) {
    try {
      const parsed = JSON.parse(content);
      if (parsed?.type === 'audio' && parsed.audioUrl) return parsed;
    } catch {}
  }
  return null;
}

function parseImage(content) {
  if (!content || typeof content !== 'string') return null;
  if (content.startsWith('{"type":"image"') || content.includes('"imageUrl"')) {
    try {
      const parsed = JSON.parse(content);
      if (parsed?.type === 'image' && parsed.imageUrl) return parsed;
    } catch {}
  }
  return null;
}

function formatLastMessagePreview(content) {
  if (!content || typeof content !== 'string') return '';
  const audio = parseAudio(content);
  if (audio) return '🎤 Nota de voz';
  const img = parseImage(content);
  if (img) return img.caption ? `📷 ${img.caption}` : '📷 Foto';
  return content;
}

export const TabVinculos = ({ selectedUserId, onClearSelection, profile, currentUser, onUnreadCountChange }) => {
  const [vinculos, setVinculos]         = useState([]);
  const [loadingList, setLoadingList]   = useState(true);
  const [activeUser, setActiveUser]     = useState(null);
  const [listSearch, setListSearch]     = useState('');

  const [messages, setMessages]         = useState([]);
  const [loadingChat, setLoadingChat]   = useState(false);
  const [inputText, setInputText]       = useState('');
  const [sending, setSending]           = useState(false);
  const [showOraculoModal, setShowOraculoModal] = useState(false);
  const [chatError, setChatError]       = useState('');

  // Búsqueda dentro del chat activo
  const [showChatSearch, setShowChatSearch]   = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');

  // Estados para envío de Foto desde el dispositivo
  const [selectedPhotoFile, setSelectedPhotoFile]       = useState(null);
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState(null);
  const [isProcessingPhoto, setIsProcessingPhoto]       = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl]         = useState(null);
  const photoInputRef = useRef(null);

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
        setVinculos(list);
        syncTotalUnread(list);
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchVinculos();
    const interval = setInterval(fetchVinculos, 8000);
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

  // Carga inicial e incremental de mensajes (?afterId=...)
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

        if (incomingRows.length > 0 || readUpToId > 0) {
          for (const row of incomingRows) {
            if (typeof row.id === 'number' && row.id > lastFetchedMsgIdRef.current) {
              lastFetchedMsgIdRef.current = row.id;
            }
          }

          setMessages(prev => {
            let changed = false;
            const existingIds = new Set(prev.map(m => m.id));

            // Actualizar doble check de lectura en mensajes enviados
            let next = prev.map(m => {
              if (!m.is_read && typeof m.id === 'number' && readUpToId >= m.id) {
                changed = true;
                return { ...m, is_read: 1 };
              }
              return m;
            });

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
        }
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
    setSelectedPhotoFile(null);
    setSelectedPhotoPreview(null);
    setLoadingChat(true);
    fetchMessages(activeUser.id, false);

    // 1. Polling incremental ligero cada 2.5s (se pausa automáticamente si la pestaña está oculta)
    const interval = setInterval(() => {
      fetchMessages(activeUser.id, true);
    }, 2500);

    // 2. Sincronización inmediata al recuperar foco o visibilidad
    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchMessages(activeUser.id, true);
      fetchVinculos();
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    // 3. Sincronización instantánea entre pestañas del mismo navegador (BroadcastChannel)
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

  // Hacer auto-scroll solo cuando llegan mensajes nuevos o se graba audio (sin interrumpir lectura hacia arriba)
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
          const audioPayload = JSON.stringify({
            type: 'audio',
            audioUrl: data.url,
            duration: finalDuration
          });
          await handleSendMessage(audioPayload);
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

  // ── Envío de Mensajes (Texto, Foto desde dispositivo o Nota de Voz) ─────────
  const handleSendMessage = async (payloadOverride = null) => {
    if (!activeUser || sending) return;
    setChatError('');

    // Si hay foto seleccionada desde el dispositivo y no es un envío directo de audio/rompehielos
    if (!payloadOverride && selectedPhotoFile) {
      setSending(true);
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
        handleClearSelectedPhoto();

        const imagePayload = JSON.stringify({
          type: 'image',
          imageUrl: upData.url,
          caption: captionText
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

    const content = (payloadOverride || inputText).trim();
    if (!content) return;
    if (!payloadOverride) setInputText('');
    await transmitMessageContent(content);
  };

  const transmitMessageContent = async (content) => {
    setSending(true);
    playMessageSentSound();

    const tempId = 'temp_' + Date.now();
    const optimisticMsg = {
      id: tempId,
      sender_id: 'me',
      receiver_id: activeUser.id,
      content,
      is_read: 0,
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
        setMessages(prev => prev.map(m => m.id === tempId ? savedMsg : m));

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

    return (
      <div className="space-y-2.5 animate-fadeIn px-2 sm:px-4 flex flex-col h-[76vh]">
        {/* Input oculto para adjuntar foto desde dispositivo */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handleSelectChatPhoto}
          className="hidden"
        />

        {/* Cabecera del Chat */}
        <div className="glass-panel p-3 flex items-center justify-between shadow-lg border border-cyan-500/30 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={handleBack}
              className="p-1.5 text-gray-400 hover:text-cyan-400 transition rounded-full hover:bg-white/5 shrink-0"
              title="Volver a la lista"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="relative shrink-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black border-2 border-cyan-400/50 overflow-hidden flex items-center justify-center shadow-inner">
                <img
                  src={resolveAstralImage(activeUser, 'avatar')}
                  alt={activeUser.name}
                  className="w-full h-full object-cover object-[center_18%]"
                />
              </div>
              <div className="absolute -bottom-1 -right-1 bg-cyan-500 rounded-full w-4 h-4 flex items-center justify-center text-[9px] text-white font-bold shadow-md">
                {zodiacSymbol}
              </div>
            </div>
            <div className="min-w-0">
              <h4 className="text-white font-bold text-xs sm:text-sm truncate">
                {activeUser.name}
              </h4>
              <p className="text-[10px] text-cyan-300 font-semibold flex items-center gap-1.5 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>{activeUser.sign} • Elemento {activeUser.element}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowChatSearch(prev => !prev);
                if (showChatSearch) setChatSearchQuery('');
              }}
              className={`p-1.5 rounded-full border transition ${
                showChatSearch
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                  : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
              }`}
              title="Buscar en esta conversación"
            >
              <Search size={13} />
            </button>
            <div className="bg-gradient-to-r from-cyan-500/20 to-purple-500/20 border border-cyan-500/40 px-2.5 py-1 rounded-full text-cyan-300 font-extrabold text-[11px] flex items-center gap-1">
              <Sparkles size={12} className="text-amber-400" /> {activeUser.affinity || '90%'}
            </div>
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
              className="w-full bg-black/70 border border-cyan-500/30 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
            />
            {chatSearchQuery && (
              <button
                type="button"
                onClick={() => setChatSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* Aviso de error no intrusivo */}
        {chatError && (
          <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2 animate-fadeIn">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="text-rose-400 shrink-0" />
              <span>{chatError}</span>
            </div>
            <button type="button" onClick={() => setChatError('')} className="text-rose-300 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Flujo de Mensajes */}
        <div className="flex-1 overflow-y-auto space-y-3 p-3 rounded-2xl glass-panel bg-black/60 border border-white/5">
          {loadingChat ? (
            <div className="text-center py-12 text-cyan-500 animate-pulse text-xs tracking-widest uppercase">
              Abriendo canal cósmico...
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-8 px-4 space-y-3">
              <div className="w-12 h-12 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto text-cyan-400">
                <Sparkles size={22} />
              </div>
              <div>
                <h5 className="text-sm font-bold text-white">¡Hicieron Resonancia Astral!</h5>
                <p className="text-xs text-gray-400 max-w-xs mx-auto mt-1 font-light">
                  {mySign} y {activeUser.sign} comparten una frecuencia única. Elige un rompehielos para comenzar:
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2 max-w-sm mx-auto">
                {icebreakers.slice(0, 3).map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendMessage(prompt)}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/50 text-left text-gray-200 hover:text-cyan-300 transition text-[11px] flex items-center justify-between group"
                  >
                    <span>"{prompt}"</span>
                    <Send size={12} className="text-cyan-400 opacity-0 group-hover:opacity-100 transition flex-shrink-0 ml-2" />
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
              const audioData = parseAudio(msg.content);
              const imageData = parseImage(msg.content);
              const formattedTime = msg.created_at
                ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '';

              return (
                <div
                  key={msg.id || idx}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 shadow-md ${
                      isMine
                        ? 'btn-mystic text-white rounded-2xl rounded-tr-none'
                        : 'bg-white/10 text-gray-100 rounded-2xl rounded-tl-none border border-white/10 backdrop-blur-md'
                    }`}
                  >
                    {audioData ? (
                      <AudioMessagePlayer
                        audioUrl={audioData.audioUrl}
                        duration={audioData.duration}
                        isMine={isMine}
                      />
                    ) : imageData ? (
                      <div className="space-y-1.5">
                        <img
                          src={imageData.imageUrl}
                          alt={imageData.caption || 'Foto compartida'}
                          onClick={() => setLightboxImageUrl(imageData.imageUrl)}
                          className="rounded-xl max-h-60 w-auto object-cover cursor-pointer border border-white/15 hover:opacity-95 transition"
                          loading="lazy"
                        />
                        {imageData.caption && (
                          <p className="text-xs leading-relaxed whitespace-pre-wrap font-light">
                            {imageData.caption}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed whitespace-pre-wrap font-light">{msg.content}</p>
                    )}

                    <div className={`flex items-center justify-end gap-1 mt-1 ${isMine ? 'text-cyan-200/80' : 'text-gray-400'}`}>
                      {formattedTime && <span className="text-[9px]">{formattedTime}</span>}
                      {isMine && (
                        <span title={msg.is_read ? 'Leído' : 'Entregado'}>
                          {msg.is_read ? (
                            <CheckCheck size={12} className="text-cyan-300 font-bold" />
                          ) : (
                            <Check size={12} className="text-cyan-200/70" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {isUploadingAudio && (
            <div className="flex justify-end">
              <div className="bg-cyan-500/20 text-cyan-300 rounded-2xl rounded-tr-none border border-cyan-400/40 px-3 py-1.5 text-xs flex items-center gap-2 animate-pulse">
                <Loader2 size={13} className="animate-spin" />
                <span>Transmitiendo nota de voz al éter...</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Previsualización de foto seleccionada desde el dispositivo antes de enviar */}
        {selectedPhotoPreview && (
          <div className="flex items-center justify-between gap-3 p-2 rounded-2xl bg-cyan-950/50 border border-cyan-400/40 animate-fadeIn">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={selectedPhotoPreview}
                alt="Vista previa"
                className="w-11 h-11 rounded-xl object-cover border border-cyan-400/50 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-cyan-200 truncate">Foto lista para enviar</p>
                <p className="text-[10px] text-gray-400 truncate">Puedes añadir un mensaje opcional abajo</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearSelectedPhoto}
              className="p-1.5 rounded-full bg-black/50 text-gray-300 hover:text-rose-300 transition shrink-0"
              title="Quitar foto"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Barra de Rompehielos Cósmicos */}
        <div className="flex items-center justify-between pb-0.5 px-1">
          <button
            type="button"
            onClick={() => setShowOraculoModal(true)}
            className="px-3 py-1 rounded-full bg-gradient-to-r from-purple-900/40 via-cyan-900/40 to-blue-900/40 hover:from-purple-900/60 hover:to-cyan-800/60 border border-cyan-400/40 text-[11px] text-cyan-200 hover:text-white transition flex items-center gap-1.5 shadow-[0_0_12px_rgba(6,182,212,0.3)] font-semibold"
          >
            <Sparkles size={13} className="text-amber-300 animate-spin" />
            <span>Oráculo IA: Rompehielos & Sinastría ✨</span>
          </button>
          <span className="text-[10px] text-gray-400 font-light hidden sm:inline">
            Sinastría {profile?.sign || 'Cosmos'} + {activeUser.sign || 'Cosmos'}
          </span>
        </div>

        {/* Barra de Envío, Foto y Grabación */}
        {isRecording ? (
          <div className="flex items-center justify-between p-2 rounded-2xl bg-red-950/40 border border-red-500/40 shadow-lg animate-pulse">
            <div className="flex items-center gap-2 px-3 text-red-400 text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <span>Grabando: {recordingTime}s / 20s máx</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecording}
                className="p-2 text-gray-400 hover:text-red-400 rounded-full hover:bg-white/5 transition"
                title="Cancelar grabación"
              >
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                onClick={stopAndSendRecording}
                className="btn-mystic px-4 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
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
            {/* Botón para adjuntar foto desde dispositivo */}
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isProcessingPhoto || sending}
              className="p-3 text-purple-300 hover:text-white bg-purple-500/10 hover:bg-purple-500/25 border border-purple-500/30 rounded-xl transition shadow-md disabled:opacity-40 shrink-0"
              title="Enviar foto desde tu dispositivo"
            >
              {isProcessingPhoto ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />}
            </button>

            <input
              type="text"
              placeholder={
                selectedPhotoFile
                  ? 'Añade un comentario opcional...'
                  : `Escribe a ${(activeUser.name || 'Sintonizador').split(' ')[0]}...`
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="flex-1 min-w-0 bg-black/70 border border-cyan-500/30 rounded-xl px-3.5 py-3 text-xs text-white focus:border-cyan-400 outline-none transition shadow-inner placeholder:text-gray-500"
            />

            {/* Botón para grabar nota de voz */}
            <button
              type="button"
              onClick={startRecording}
              disabled={sending}
              className="p-3 text-cyan-400 hover:text-white bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-xl transition shadow-md disabled:opacity-40 shrink-0"
              title="Grabar nota de voz (máx 20s)"
            >
              <Mic size={16} />
            </button>

            {/* Botón enviar texto o foto */}
            <button
              type="submit"
              disabled={(!inputText.trim() && !selectedPhotoFile) || sending}
              className="btn-mystic px-4 py-3 rounded-xl text-white flex items-center justify-center disabled:opacity-40 transition-all shadow-lg shrink-0"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>
        )}

        {/* Visor Lightbox a pantalla completa para fotos del chat */}
        {lightboxImageUrl && (
          <ViewportPortal>
          <div
            onClick={() => setLightboxImageUrl(null)}
            className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4 animate-fadeIn"
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X size={20} />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Imagen ampliada"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border border-white/10"
            />
          </div>
          </ViewportPortal>
        )}

        {/* Modal del Asistente Oráculo IA & Rompehielos de Sinastría */}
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
      </div>
    );
  }

  // ── RENDER 2: LISTA DE MATCHES Y MENSAJES ──────────────────────────────────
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

      {/* ── 2. LISTA INFERIOR: CONVERSACIONES ACTIVAS ── */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-widest text-gray-400 px-1 flex items-center justify-between">
          <span>Conversaciones</span>
          <span className="text-cyan-400 font-normal">{activeChats.length} Activas</span>
        </h4>

        {loadingList ? (
          <div className="text-center py-12 text-cyan-500 animate-pulse uppercase text-xs tracking-widest">
            Cargando tus sintonías...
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
                Inicia una conversación tocando una de tus nuevas resonancias arriba o explorando en Sintonía.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {activeChats.map((u) => {
              const unread = Number(u.unreadCount || 0);
              const hasUnread = unread > 0 || (!u.lastMessageIsRead && !u.isSelfSender);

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
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full bg-black border border-cyan-500/30 overflow-hidden flex items-center justify-center shadow-inner">
                        <img
                          src={resolveAstralImage(u, 'avatar')}
                          alt={u.name}
                          className="w-full h-full object-cover object-[center_18%]"
                        />
                      </div>
                      <div className="absolute -bottom-1 -right-1 bg-cyan-500 rounded-full w-4 h-4 flex items-center justify-center text-[9px] text-white font-bold shadow-md">
                        {getZodiacSymbol(u.sign)}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-white font-bold text-xs group-hover:text-cyan-400 transition-colors flex items-center gap-1.5">
                        <span className="truncate">{u.name}</span>
                        {hasUnread && (
                          <span
                            className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-pink-500 text-white text-[10px] font-extrabold inline-flex items-center justify-center shadow-[0_0_10px_rgba(236,72,153,0.7)] shrink-0"
                            title="Mensajes sin leer"
                          >
                            {unread > 0 ? (unread > 99 ? '99+' : unread) : '1'}
                          </span>
                        )}
                      </h4>
                      <p className={`text-[11px] truncate max-w-[180px] sm:max-w-[280px] mt-0.5 ${
                        hasUnread ? 'text-white font-medium' : 'text-gray-300 font-light'
                      }`}>
                        {u.isSelfSender ? <span className="text-cyan-400 font-semibold">Tú: </span> : ''}
                        {formatLastMessagePreview(u.lastMessage)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0 ml-2">
                    <span className="bg-gradient-to-r from-cyan-500/20 to-purple-500/20 border border-cyan-500/40 px-2 py-0.5 rounded-full text-cyan-300 font-extrabold text-[10px]">
                      {u.affinity}
                    </span>
                    <p className="text-[9px] text-gray-400 mt-1 uppercase tracking-wider">{u.sign}</p>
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
