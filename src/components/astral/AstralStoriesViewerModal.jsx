"use client";
import React, { useState, useEffect, useRef } from 'react';
import {
  X, ChevronLeft, ChevronRight, Send, Heart, Sparkles,
  Clock, Check, Loader2, Trash2, Plus, ShieldCheck
} from 'lucide-react';
import { ViewportPortal } from '../ui/ViewportPortal';
import { apiFetch } from '../../lib/api';
import { getAstralAvatarDataUri, resolveAstralImage } from '../../lib/astral-avatar';
import { playMessageSentSound, playSwipeLikeSound } from '../../lib/sound-effects';

export const STORY_BG_THEMES = {
  nebula: {
    id: 'nebula',
    label: 'Nebulosa',
    gradient: 'from-indigo-950 via-purple-900 to-slate-950',
    swatch: 'from-indigo-500 via-purple-500 to-pink-500'
  },
  solar: {
    id: 'solar',
    label: 'Llama Solar',
    gradient: 'from-rose-950 via-amber-900/90 to-zinc-950',
    swatch: 'from-amber-400 via-orange-500 to-rose-600'
  },
  ocean: {
    id: 'ocean',
    label: 'Océano Lunar',
    gradient: 'from-cyan-950 via-blue-950 to-slate-950',
    swatch: 'from-cyan-400 via-sky-500 to-blue-700'
  },
  emerald: {
    id: 'emerald',
    label: 'Bosque Astral',
    gradient: 'from-emerald-950 via-teal-900 to-zinc-950',
    swatch: 'from-emerald-400 to-teal-700'
  },
  midnight: {
    id: 'midnight',
    label: 'Obsidiana',
    gradient: 'from-slate-900 via-zinc-950 to-black',
    swatch: 'from-slate-500 to-zinc-900'
  }
};

function parseUtcDate(raw) {
  if (!raw) return null;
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

function formatStoryTimeAgo(dateStr) {
  const d = parseUtcDate(dateStr);
  if (!d) return 'Reciente';
  const diffMs = Math.max(0, Date.now() - d.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Ahora';
  if (mins < 60) return `hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs}h`;
  return '24h';
}

export function AstralStoriesViewerModal({
  isOpen,
  storyGroups = [],
  initialGroupIndex = 0,
  currentUserId = null,
  onClose,
  onStoryViewed,
  onStoryDeleted,
  onRequestCreateNew,
  onInspectUser
}) {
  const [currentGroupIdx, setCurrentGroupIdx] = useState(initialGroupIndex);
  const [currentStoryIdx, setCurrentStoryIdx] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isTypingReply, setIsTypingReply] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [feedbackBadge, setFeedbackBadge] = useState('');

  const timerRef = useRef(null);
  const STORY_DURATION_MS = 6000;
  const PROGRESS_INTERVAL_MS = 50;

  useEffect(() => {
    if (isOpen) {
      const safeIdx = Math.min(Math.max(0, initialGroupIndex), Math.max(0, storyGroups.length - 1));
      setCurrentGroupIdx(safeIdx);
      setCurrentStoryIdx(0);
      setProgress(0);
      setConfirmDelete(false);
      setFeedbackBadge('');
      setReplyText('');
    }
  }, [initialGroupIndex, isOpen]);

  const currentGroup = storyGroups[currentGroupIdx] || storyGroups[0] || null;
  const stories = currentGroup?.stories || [];
  const currentStory = stories[currentStoryIdx] || stories[0] || null;

  const isOwnStory = Boolean(
    currentGroup?.isMine ||
    (currentUserId && currentGroup?.userId === currentUserId)
  );

  const isPaused = isHolding || isTypingReply || confirmDelete || isDeleting || isSendingReply;

  useEffect(() => {
    if (isOpen && currentStory && onStoryViewed) {
      onStoryViewed(currentStory.id);
    }
  }, [isOpen, currentStory?.id]);

  const handleNextStory = () => {
    setProgress(0);
    setConfirmDelete(false);
    setFeedbackBadge('');

    if (currentStoryIdx < stories.length - 1) {
      setCurrentStoryIdx(prev => prev + 1);
    } else if (currentGroupIdx < storyGroups.length - 1) {
      setCurrentGroupIdx(prev => prev + 1);
      setCurrentStoryIdx(0);
    } else {
      onClose();
    }
  };

  const handlePrevStory = () => {
    setProgress(0);
    setConfirmDelete(false);
    setFeedbackBadge('');

    if (currentStoryIdx > 0) {
      setCurrentStoryIdx(prev => prev - 1);
    } else if (currentGroupIdx > 0) {
      const prevGroup = storyGroups[currentGroupIdx - 1];
      setCurrentGroupIdx(prev => prev - 1);
      setCurrentStoryIdx(Math.max(0, (prevGroup?.stories?.length || 1) - 1));
    }
  };

  useEffect(() => {
    if (!isOpen || !currentStory || isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const step = (PROGRESS_INTERVAL_MS / STORY_DURATION_MS) * 100;
    timerRef.current = setInterval(() => {
      setProgress(prev => {
        if (prev + step >= 100) {
          return 100;
        }
        return prev + step;
      });
    }, PROGRESS_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen, currentStory?.id, isPaused]);

  useEffect(() => {
    if (progress >= 100 && isOpen && !isPaused) {
      handleNextStory();
    }
  }, [progress, isOpen, isPaused]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen || isTypingReply) return;
      if (e.key === 'ArrowRight') handleNextStory();
      if (e.key === 'ArrowLeft') handlePrevStory();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isTypingReply, currentStoryIdx, currentGroupIdx, stories.length]);

  const transmitStoryMessage = async (textToSend) => {
    if (!currentGroup || isOwnStory) return;
    const storyPreview = currentStory?.caption
      ? currentStory.caption.slice(0, 70)
      : `${currentStory?.vibeTag || '📸 Historia 24h'}`;

    const structuredReply = JSON.stringify({
      type: 'reply',
      text: textToSend,
      replyTo: {
        id: currentStory?.id || 'story',
        senderName: `Historia de ${currentGroup.authorName?.split(' ')[0] || 'Usuario'}`,
        preview: storyPreview
      }
    });

    const res = await apiFetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        receiverId: currentGroup.userId,
        content: structuredReply
      })
    });
    return res.ok;
  };

  const handleSendReply = async (e) => {
    e?.preventDefault();
    const clean = replyText.trim();
    if (!clean || isSendingReply || !currentGroup || isOwnStory) return;

    setIsSendingReply(true);
    try {
      const ok = await transmitStoryMessage(clean);
      if (ok) {
        playMessageSentSound();
        setReplyText('');
        setIsTypingReply(false);
        setFeedbackBadge('Enviado a su chat ✨');
        setTimeout(() => setFeedbackBadge(''), 2500);
      }
    } catch (err) {
      console.error('Error respondiendo historia:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleQuickReaction = async (emoji) => {
    if (!currentGroup || isOwnStory || isSendingReply) return;
    playSwipeLikeSound();
    setFeedbackBadge(`Reaccionaste ${emoji}`);
    setTimeout(() => setFeedbackBadge(''), 2200);
    try {
      await transmitStoryMessage(`${emoji} Reaccionó a tu historia`);
    } catch {}
  };

  const handleDeleteCurrentStory = async () => {
    if (!currentStory?.id || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await apiFetch(`/api/stories?storyId=${encodeURIComponent(currentStory.id)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setConfirmDelete(false);
        const deletedId = currentStory.id;
        const remainingInGroup = stories.length - 1;
        if (onStoryDeleted) onStoryDeleted(deletedId);
        if (remainingInGroup <= 0 && storyGroups.length <= 1) {
          onClose();
        } else if (currentStoryIdx >= remainingInGroup && remainingInGroup > 0) {
          setCurrentStoryIdx(remainingInGroup - 1);
          setProgress(0);
        } else {
          setProgress(0);
        }
      }
    } catch (err) {
      console.error('Error eliminando historia:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen || !currentGroup || !currentStory) return null;

  const themeObj = STORY_BG_THEMES[currentStory.bgTheme] || STORY_BG_THEMES.nebula;

  return (
    <ViewportPortal>
      <div
        className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/95 backdrop-blur-2xl flex items-center justify-center animate-fadeIn select-none"
        onClick={onClose}
      >
        <div
          className="relative w-full h-[100dvh] sm:w-[410px] sm:h-[90dvh] sm:max-h-[820px] bg-black sm:rounded-3xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.95)] sm:border sm:border-white/15 flex flex-col justify-between"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── 1. FONDO VISUAL (FOTO O TARJETA DE TEXTO A COLOR) ── */}
          <div className="absolute inset-0 z-0 bg-black flex items-center justify-center overflow-hidden">
            {currentStory.mediaUrl ? (
              <img
                src={currentStory.mediaUrl}
                alt="Historia"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = getAstralAvatarDataUri({
                    name: currentGroup.authorName,
                    sign: currentGroup.authorSign,
                    variant: 'card'
                  });
                }}
              />
            ) : (
              <div className={`w-full h-full flex flex-col items-center justify-center px-7 text-center bg-gradient-to-br ${themeObj.gradient}`}>
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-4 shadow-lg">
                  <Sparkles size={24} className="text-cyan-300" />
                </div>
                <p className="text-lg sm:text-xl text-white font-semibold leading-relaxed whitespace-pre-wrap break-words max-w-xs drop-shadow">
                  {currentStory.caption}
                </p>
              </div>
            )}

            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/85 via-black/40 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/95 via-black/75 to-transparent pointer-events-none" />
          </div>

          {/* ── 2. ZONAS TÁCTILES DE NAVEGACIÓN / PAUSA AL MANTENER ── */}
          <div
            className="absolute inset-0 z-10 flex"
            onMouseDown={() => setIsHolding(true)}
            onMouseUp={() => setIsHolding(false)}
            onMouseLeave={() => setIsHolding(false)}
            onTouchStart={() => setIsHolding(true)}
            onTouchEnd={() => setIsHolding(false)}
          >
            <div
              className="w-1/3 h-full cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handlePrevStory();
              }}
            />
            <div
              className="w-2/3 h-full cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handleNextStory();
              }}
            />
          </div>

          {/* ── 3. CABECERA: PROGRESO + AUTOR + CERRAR ── */}
          <div className="relative z-30 p-3.5 pt-4 space-y-3 pointer-events-none">
            <div className="flex gap-1.5 w-full">
              {stories.map((s, idx) => {
                let width = '0%';
                if (idx < currentStoryIdx) width = '100%';
                else if (idx === currentStoryIdx) width = `${progress}%`;
                return (
                  <div key={s.id || idx} className="flex-1 h-1 bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full transition-all duration-75 ease-linear"
                      style={{ width }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pointer-events-auto">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isOwnStory && onInspectUser) {
                    onClose();
                    onInspectUser(currentGroup.userId);
                  }
                }}
                className={`flex items-center gap-2.5 min-w-0 text-left ${!isOwnStory && onInspectUser ? 'cursor-pointer group' : 'cursor-default'}`}
              >
                <img
                  src={resolveAstralImage(currentGroup, 'avatar')}
                  alt={currentGroup.authorName}
                  className="w-9 h-9 rounded-full object-cover border-2 border-cyan-400/70 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-white text-xs sm:text-sm font-bold truncate group-hover:text-cyan-300 transition">
                      {isOwnStory ? 'Tu historia' : currentGroup.authorName}
                    </span>
                    {currentGroup.isVerified && (
                      <ShieldCheck size={13} className="text-cyan-400 shrink-0" />
                    )}
                    {currentGroup.authorSign && (
                      <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[9px] font-semibold text-cyan-200">
                        {currentGroup.authorSign}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-300">
                    <Clock size={10} className="text-cyan-400" />
                    <span>{formatStoryTimeAgo(currentStory.createdAt)}</span>
                    {currentStory.vibeTag && (
                      <>
                        <span>•</span>
                        <span className="text-cyan-200">{currentStory.vibeTag}</span>
                      </>
                    )}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="p-2 rounded-full bg-black/55 text-white hover:bg-black/85 transition cursor-pointer shrink-0"
                title="Cerrar"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* ── 4. PIE DE HISTORIA: CONTROLES PROPIOS O RESPUESTA AL AUTOR ── */}
          <div
            className="relative z-30 p-4 pb-6 sm:pb-4 space-y-2.5 pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Leyenda si es historia con foto */}
            {currentStory.mediaUrl && currentStory.caption && (
              <div className="p-3 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15">
                <p className="text-xs sm:text-sm text-white leading-relaxed">
                  {currentStory.caption}
                </p>
              </div>
            )}

            {feedbackBadge && (
              <div className="flex justify-center animate-fadeIn">
                <span className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md">
                  <Check size={13} /> {feedbackBadge}
                </span>
              </div>
            )}

            {isOwnStory ? (
              /* CONTROLES CUANDO ES TU PROPIA HISTORIA */
              <div className="pt-1">
                {confirmDelete ? (
                  <div className="p-3 rounded-2xl bg-black/85 border border-rose-500/40 flex items-center justify-between gap-2 animate-fadeIn">
                    <span className="text-xs text-gray-200">¿Eliminar esta historia?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 text-xs text-gray-200 font-semibold cursor-pointer"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={handleDeleteCurrentStory}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {isDeleting ? <Loader2 size={13} className="animate-spin" /> : 'Sí, borrar'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onRequestCreateNew) onRequestCreateNew();
                      }}
                      className="flex-1 py-2.5 px-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-md transition cursor-pointer"
                    >
                      <Plus size={15} /> Subir otra historia
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="py-2.5 px-3.5 rounded-2xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md transition cursor-pointer"
                    >
                      <Trash2 size={14} /> Eliminar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* RESPONDER O REACCIONAR A LA HISTORIA DE OTRA PERSONA */
              <div className="space-y-2.5">
                <div className="flex items-center justify-center gap-2">
                  {['❤️', '🔥', '✨', '😍', '🌙'].map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleQuickReaction(emoji)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/25 active:scale-110 transition flex items-center justify-center text-base backdrop-blur-md border border-white/10 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onFocus={() => setIsTypingReply(true)}
                    onBlur={() => setIsTypingReply(false)}
                    placeholder={`Enviar mensaje a ${currentGroup.authorName?.split(' ')[0] || 'autor'}...`}
                    className="flex-1 bg-black/70 border border-white/20 rounded-full py-2.5 px-4 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-cyan-400 backdrop-blur-md"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || isSendingReply}
                    className="p-2.5 rounded-full bg-cyan-500 hover:bg-cyan-400 disabled:bg-white/10 disabled:text-gray-500 text-black transition flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {isSendingReply ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Flechas en escritorio */}
        {(currentGroupIdx > 0 || currentStoryIdx > 0) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrevStory();
            }}
            className="hidden md:flex absolute left-8 p-3 rounded-full bg-black/65 hover:bg-black text-white transition border border-white/15 cursor-pointer"
          >
            <ChevronLeft size={26} />
          </button>
        )}

        {(currentGroupIdx < storyGroups.length - 1 || currentStoryIdx < stories.length - 1) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNextStory();
            }}
            className="hidden md:flex absolute right-8 p-3 rounded-full bg-black/65 hover:bg-black text-white transition border border-white/15 cursor-pointer"
          >
            <ChevronRight size={26} />
          </button>
        )}
      </div>
    </ViewportPortal>
  );
}
