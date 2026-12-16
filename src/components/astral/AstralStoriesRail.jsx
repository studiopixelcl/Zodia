"use client";
import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, Plus, Camera, Image as ImageIcon, X, Loader2,
  RefreshCw, Trash2, ArrowLeft, AlertCircle, Type
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { resolveAstralImage, getAstralAvatarDataUri } from '../../lib/astral-avatar';
import { playSwipeLikeSound } from '../../lib/sound-effects';
import { AstralStoriesViewerModal, STORY_BG_THEMES } from './AstralStoriesViewerModal';
import { AstralPortalModal } from './AstralPortalModal';
import { compressImage } from '../../lib/media-processor';

const STORY_VIBES = [
  '✨ Momento',
  '💭 Pensamiento',
  '💖 Vibra',
  '🎵 Música',
  '🔮 Astrología'
];

export function AstralStoriesRail({
  currentUser,
  profile,
  compact = false,
  headerRight = null,
  onInspectUser = null
}) {
  const [storyGroups, setStoryGroups] = useState([]);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState(0);

  // Creación de historia: modo 'photo' (Cámara/Galería) o 'text' (Tarjeta a color)
  const [isCreateStoryOpen, setIsCreateStoryOpen] = useState(false);
  const [storyMode, setStoryMode] = useState('photo'); // 'photo' | 'text'
  const [storyBgTheme, setStoryBgTheme] = useState('nebula');
  const [newStoryCaption, setNewStoryCaption] = useState('');
  const [newStoryVibe, setNewStoryVibe] = useState(STORY_VIBES[0]);
  const [isPublishingStory, setIsPublishingStory] = useState(false);
  const [publishStatusText, setPublishStatusText] = useState('');
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [storyFilePreview, setStoryFilePreview] = useState(null);
  const [storyFile, setStoryFile] = useState(null);
  const [storyError, setStoryError] = useState('');

  // Cámara en vivo (con enlace reactivo cuando <video> se monta)
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('environment');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [seenStoryIds, setSeenStoryIds] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem('zodia_seen_stories') || '[]');
    } catch {
      return [];
    }
  });

  const myUserId = profile?.user_id || currentUser?.id || null;

  const fetchStories = async () => {
    try {
      const res = await apiFetch('/api/stories');
      if (res.ok) {
        const data = await res.json();
        const loaded = data.stories || data.userStories || [];
        setStoryGroups(Array.isArray(loaded) ? loaded : []);
      }
    } catch (err) {
      console.error("Error al sincronizar historias efímeras:", err);
    }
  };

  useEffect(() => {
    fetchStories();
    return () => {
      stopLiveCamera();
    };
  }, []);

  // Vincular stream de cámara al elemento <video> apenas se monta en el DOM
  useEffect(() => {
    if (isCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraActive, cameraFacing]);

  const handleStoryViewed = (storyId) => {
    setSeenStoryIds(prev => {
      if (prev.includes(storyId)) return prev;
      const next = [...prev, storyId];
      try {
        localStorage.setItem('zodia_seen_stories', JSON.stringify(next.slice(-150)));
      } catch {}
      return next;
    });
  };

  const handleStoryDeletedLocal = (deletedStoryId) => {
    setStoryGroups(prev =>
      prev
        .map(g => ({
          ...g,
          stories: (g.stories || []).filter(s => s.id !== deletedStoryId)
        }))
        .filter(g => g.stories.length > 0)
    );
    fetchStories();
  };

  const startLiveCamera = async (facing = 'environment') => {
    try {
      stopLiveCamera();
      if (!navigator?.mediaDevices?.getUserMedia) {
        cameraInputRef.current?.click();
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1080 },
          height: { ideal: 1920 }
        },
        audio: false
      });

      streamRef.current = stream;
      setCameraFacing(facing);
      setIsCameraActive(true);
    } catch (err) {
      console.warn('Cámara en vivo no disponible, abriendo cámara nativa:', err);
      setIsCameraActive(false);
      cameraInputRef.current?.click();
    }
  };

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  const flipCamera = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    startLiveCamera(nextFacing);
  };

  const captureLivePhoto = () => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      const w = video.videoWidth || 720;
      const h = video.videoHeight || 1280;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      if (cameraFacing === 'user') {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      setStoryFilePreview(dataUrl);

      canvas.toBlob(blob => {
        if (blob) {
          const file = new File([blob], `historia_${Date.now()}.jpg`, { type: 'image/jpeg' });
          setStoryFile(file);
        }
      }, 'image/jpeg', 0.88);

      stopLiveCamera();
    } catch (err) {
      console.error('Error capturando foto:', err);
    }
  };

  const handleStoryFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopLiveCamera();
    setStoryMode('photo');
    setStoryError('');

    try {
      setIsOptimizingImage(true);
      const compressed = await compressImage(file, 1440, 0.86);
      setStoryFilePreview(compressed.previewUrl);
      setStoryFile(compressed.file);
    } catch {
      setStoryFile(file);
      const reader = new FileReader();
      reader.onload = ev => setStoryFilePreview(ev.target.result);
      reader.readAsDataURL(file);
    } finally {
      setIsOptimizingImage(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleCloseCreateStory = () => {
    stopLiveCamera();
    setIsCreateStoryOpen(false);
    setStoryFilePreview(null);
    setStoryFile(null);
    setNewStoryCaption('');
    setStoryError('');
    setStoryMode('photo');
  };

  const handleCreateStorySubmit = async (e) => {
    e.preventDefault();
    const isTextMode = storyMode === 'text';
    if (isTextMode && !newStoryCaption.trim()) {
      setStoryError('Escribe un mensaje o estado para tu historia.');
      return;
    }
    if (!isTextMode && !storyFile && !newStoryCaption.trim()) {
      setStoryError('Elige una foto o cambia a Estado de Texto.');
      return;
    }

    try {
      setIsPublishingStory(true);
      setStoryError('');
      let finalMediaUrl = '';

      if (!isTextMode && storyFile) {
        setPublishStatusText('Subiendo foto...');
        const formData = new FormData();
        formData.append('file', storyFile);
        formData.append('type', 'photo');

        const uploadRes = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData?.url) {
          setStoryError(uploadData?.error || 'No se pudo subir la foto.');
          return;
        }
        finalMediaUrl = uploadData.url;
      }

      setPublishStatusText('Publicando historia...');
      const res = await apiFetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUrl: finalMediaUrl,
          caption: newStoryCaption.trim(),
          vibeTag: newStoryVibe,
          bgTheme: storyBgTheme,
          authorName: profile?.nombre_actual || profile?.user_name || currentUser?.name || 'Sintonizador',
          authorImage: resolveAstralImage({ ...profile, image: profile?.user_image || currentUser?.image, name: currentUser?.name }, 'avatar'),
          authorSign: profile?.sign || 'Cosmos'
        })
      });

      if (res.ok) {
        playSwipeLikeSound();
        handleCloseCreateStory();
        await fetchStories();
      } else {
        const errData = await res.json().catch(() => ({}));
        setStoryError(errData?.error || 'No se pudo publicar tu historia.');
      }
    } catch (err) {
      console.error('Error publicando historia:', err);
      setStoryError('Error de conexión al publicar tu historia.');
    } finally {
      setIsPublishingStory(false);
      setPublishStatusText('');
    }
  };

  const myStoryGroupIdx = storyGroups.findIndex(g =>
    g.isMine ||
    (myUserId && g.userId === myUserId) ||
    (currentUser?.id && g.userId === currentUser.id) ||
    (currentUser?.raw_id && g.userId === currentUser.raw_id)
  );
  const myStoryGroup = myStoryGroupIdx >= 0 ? storyGroups[myStoryGroupIdx] : null;
  const hasMyStories = Boolean(myStoryGroup && myStoryGroup.stories?.length > 0);
  const otherStoryGroups = storyGroups.filter((_, idx) => idx !== myStoryGroupIdx);

  const selectedThemeObj = STORY_BG_THEMES[storyBgTheme] || STORY_BG_THEMES.nebula;
  const canPublish = storyMode === 'text'
    ? Boolean(newStoryCaption.trim())
    : Boolean(storyFile);

  return (
    <div className={`glass-panel rounded-3xl border border-white/10 bg-[#070914]/90 shadow-md ${
      compact ? 'p-2.5 sm:p-3' : 'p-3 sm:p-3.5'
    }`}>
      <div className="flex items-center justify-between mb-2 px-1 gap-2">
        <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles size={13} className="text-cyan-400" /> Historias 24h
        </span>
        {headerRight ? (
          headerRight
        ) : (
          <button
            type="button"
            onClick={() => setIsCreateStoryOpen(true)}
            className="text-[10px] text-cyan-300 hover:text-white font-semibold flex items-center gap-1 cursor-pointer transition"
          >
            <Plus size={12} /> Subir historia
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-0.5 px-1">
        {/* Item 1: Tu Historia */}
        <div className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group">
          <div
            onClick={() => {
              if (hasMyStories) {
                setActiveStoryGroupIdx(myStoryGroupIdx);
                setIsViewerOpen(true);
              } else {
                setIsCreateStoryOpen(true);
              }
            }}
            className={`relative p-0.5 rounded-full transition-transform group-hover:scale-105 ${
              hasMyStories
                ? 'bg-gradient-to-tr from-cyan-400 via-purple-500 to-pink-500 shadow-[0_0_14px_rgba(6,182,212,0.45)]'
                : 'bg-white/20 hover:bg-cyan-400/40'
            }`}
          >
            <img
              src={resolveAstralImage({ ...profile, image: profile?.user_image || currentUser?.image, name: currentUser?.name }, 'avatar')}
              alt="Tu historia"
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-black"
              style={{ width: compact ? '50px' : '54px', height: compact ? '50px' : '54px' }}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = getAstralAvatarDataUri({ name: currentUser?.name, sign: profile?.sign, element: profile?.element, variant: 'avatar' });
              }}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsCreateStoryOpen(true);
              }}
              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-cyan-500 text-black border-2 border-black flex items-center justify-center shadow-lg hover:scale-110 transition-transform cursor-pointer"
              title="Crear nueva historia"
            >
              <Plus size={12} strokeWidth={3} />
            </button>
          </div>
          <span className="text-[10px] font-medium text-gray-200 max-w-[64px] truncate text-center">
            {hasMyStories ? `Tu historia (${myStoryGroup.stories.length})` : 'Tu historia'}
          </span>
        </div>

        {/* Historias de la comunidad */}
        {otherStoryGroups.map(group => {
          const originalIdx = storyGroups.findIndex(g => g.userId === group.userId);
          const hasUnseen = (group.stories || []).some(s => !seenStoryIds.includes(s.id));
          return (
            <div
              key={group.userId}
              onClick={() => {
                setActiveStoryGroupIdx(originalIdx >= 0 ? originalIdx : 0);
                setIsViewerOpen(true);
              }}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
            >
              <div
                className={`p-0.5 rounded-full transition-transform group-hover:scale-105 ${
                  hasUnseen
                    ? 'bg-gradient-to-tr from-cyan-400 via-fuchsia-500 to-amber-400 shadow-[0_0_14px_rgba(6,182,212,0.35)]'
                    : 'bg-white/20'
                }`}
              >
                <img
                  src={resolveAstralImage(group, 'avatar')}
                  alt={group.authorName}
                  style={{ width: compact ? '50px' : '54px', height: compact ? '50px' : '54px' }}
                  className="rounded-full object-cover border-2 border-black"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = getAstralAvatarDataUri({ name: group.authorName, sign: group.authorSign, variant: 'avatar' });
                  }}
                />
              </div>
              <span className={`text-[10px] max-w-[64px] truncate text-center ${
                hasUnseen ? 'text-white font-bold' : 'text-gray-400 font-medium'
              }`}>
                {(group.authorName || 'Usuario').split(' ')[0]}
              </span>
            </div>
          );
        })}

        {otherStoryGroups.length === 0 && !hasMyStories && (
          <button
            type="button"
            onClick={() => setIsCreateStoryOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-gray-300 text-[11px] font-light shrink-0 transition cursor-pointer"
          >
            <Sparkles size={12} className="text-cyan-400" />
            <span>Comparte una foto o pensamiento de 24h</span>
          </button>
        )}
      </div>

      {/* Visor de Historias a Pantalla Completa */}
      <AstralStoriesViewerModal
        isOpen={isViewerOpen}
        storyGroups={storyGroups}
        initialGroupIndex={activeStoryGroupIdx}
        currentUserId={myUserId}
        onClose={() => setIsViewerOpen(false)}
        onStoryViewed={handleStoryViewed}
        onStoryDeleted={handleStoryDeletedLocal}
        onRequestCreateNew={() => setIsCreateStoryOpen(true)}
        onInspectUser={onInspectUser}
      />

      {/* Modal para Crear Historia (Foto o Estado de Texto) */}
      <AstralPortalModal
        isOpen={isCreateStoryOpen}
        onClose={handleCloseCreateStory}
        maxWidth="max-w-md"
        className="bg-gradient-to-b from-[#0e1326] via-[#080a16] to-black border border-cyan-500/30 p-4 sm:p-5"
      >
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleStoryFileSelect}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleStoryFileSelect}
        />

        {/* Cabecera */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-bold text-white">Nueva Historia (24h)</h3>
            <p className="text-[11px] text-gray-400">Comparte un momento en foto o un estado escrito</p>
          </div>
          <button
            type="button"
            onClick={handleCloseCreateStory}
            className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>

        {/* Selector de Modo: Foto vs Estado de Texto */}
        {!isCameraActive && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/60 border border-white/10 mb-3.5">
            <button
              type="button"
              onClick={() => setStoryMode('photo')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                storyMode === 'photo'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Camera size={14} /> Foto
            </button>
            <button
              type="button"
              onClick={() => setStoryMode('text')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                storyMode === 'text'
                  ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Type size={14} /> Estado de Texto
            </button>
          </div>
        )}

        {/* MODO CÁMARA EN VIVO */}
        {isCameraActive ? (
          <div className="space-y-3">
            <div className="relative aspect-[3/4] max-h-[340px] w-full rounded-2xl overflow-hidden border border-cyan-500/40 bg-black flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
              />

              <button
                type="button"
                onClick={flipCamera}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white border border-white/20 hover:bg-cyan-500 hover:text-black transition cursor-pointer"
                title="Girar cámara"
              >
                <RefreshCw size={16} />
              </button>

              <div className="absolute bottom-3.5 inset-x-0 flex items-center justify-center gap-6">
                <button
                  type="button"
                  onClick={stopLiveCamera}
                  className="p-2.5 rounded-full bg-black/65 text-gray-200 hover:text-white border border-white/20 transition cursor-pointer"
                >
                  <ArrowLeft size={17} />
                </button>
                <button
                  type="button"
                  onClick={captureLivePhoto}
                  className="w-15 h-15 p-1 rounded-full bg-white border-4 border-cyan-400 shadow-lg hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full border-2 border-black bg-white" />
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="p-2.5 rounded-full bg-black/65 text-cyan-300 border border-cyan-500/30 transition cursor-pointer"
                  title="Cámara nativa"
                >
                  <Camera size={17} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateStorySubmit} className="space-y-3.5">
            {storyMode === 'photo' ? (
              /* MODO 1: HISTORIA CON FOTO */
              storyFilePreview ? (
                <div className="space-y-2">
                  <div className="relative aspect-[3/4] max-h-[260px] mx-auto w-full max-w-[220px] rounded-2xl overflow-hidden border border-cyan-400/50 bg-black">
                    <img src={storyFilePreview} alt="Vista previa" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setStoryFilePreview(null);
                        setStoryFile(null);
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 hover:bg-rose-600 text-white transition cursor-pointer"
                      title="Quitar foto"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => startLiveCamera('environment')}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300 text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Camera size={12} /> Tomar otra
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-purple-300 text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon size={12} /> Otra de galería
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={140}
                    value={newStoryCaption}
                    onChange={(e) => setNewStoryCaption(e.target.value)}
                    placeholder="Añade un texto opcional sobre la foto..."
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => startLiveCamera('environment')}
                    className="p-4 rounded-2xl bg-cyan-950/30 hover:bg-cyan-900/35 border border-cyan-500/35 flex flex-col items-center text-center gap-2 transition cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-cyan-500/20 flex items-center justify-center text-cyan-300">
                      <Camera size={22} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">Tomar Foto</span>
                      <span className="text-[10px] text-gray-400">Usar cámara ahora</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="p-4 rounded-2xl bg-purple-950/30 hover:bg-purple-900/35 border border-purple-500/35 flex flex-col items-center text-center gap-2 transition cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-purple-500/20 flex items-center justify-center text-purple-300">
                      <ImageIcon size={22} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">Elegir de Galería</span>
                      <span className="text-[10px] text-gray-400">Desde tu dispositivo</span>
                    </div>
                  </button>
                </div>
              )
            ) : (
              /* MODO 2: TARJETA DE ESTADO / TEXTO CON FONDO PERSONALIZABLE */
              <div className="space-y-2.5">
                <div className={`relative rounded-2xl p-5 min-h-[175px] flex flex-col items-center justify-center text-center border border-white/15 bg-gradient-to-br ${selectedThemeObj.gradient} shadow-inner`}>
                  <textarea
                    rows={3}
                    maxLength={180}
                    value={newStoryCaption}
                    onChange={(e) => setNewStoryCaption(e.target.value)}
                    placeholder="Escribe aquí tu pensamiento, pregunta o estado de hoy..."
                    className="w-full bg-transparent text-center text-sm sm:text-base font-semibold text-white placeholder:text-white/45 outline-none resize-none leading-relaxed"
                  />
                  <span className="absolute bottom-2 right-3 text-[10px] text-white/50">
                    {newStoryCaption.length}/180
                  </span>
                </div>

                {/* Selector de color de fondo */}
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] text-gray-400">Fondo:</span>
                  <div className="flex items-center gap-2">
                    {Object.values(STORY_BG_THEMES).map(th => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setStoryBgTheme(th.id)}
                        title={th.label}
                        className={`w-6 h-6 rounded-full bg-gradient-to-br ${th.swatch} transition cursor-pointer ${
                          storyBgTheme === th.id ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {storyError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0 text-rose-400" />
                <span>{storyError}</span>
              </div>
            )}

            {/* Etiqueta rápida */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {STORY_VIBES.map(vibe => (
                <button
                  key={vibe}
                  type="button"
                  onClick={() => setNewStoryVibe(vibe)}
                  className={`text-[10px] px-2.5 py-1 rounded-full border whitespace-nowrap transition cursor-pointer ${
                    newStoryVibe === vibe
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                      : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                  }`}
                >
                  {vibe}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!canPublish || isPublishingStory || isOptimizingImage}
              className="w-full py-3 rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 hover:opacity-95 text-white shadow-lg"
            >
              {isOptimizingImage ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Optimizando foto...
                </>
              ) : isPublishingStory ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> {publishStatusText || 'Publicando...'}
                </>
              ) : (
                <>
                  <Sparkles size={15} /> Publicar Historia (24h)
                </>
              )}
            </button>
          </form>
        )}
      </AstralPortalModal>
    </div>
  );
}
