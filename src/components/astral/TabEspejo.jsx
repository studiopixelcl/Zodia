"use client";
import React, { useState, useEffect } from 'react';
import { zodiacData, archetypes, getZodiacSymbol, ZODIAC_DETAILS, LIFE_PATH_DETAILS, ELEMENT_DETAILS, calculateFullNumerology, NUMEROLOGY_DAILY_ADVICE } from '../../lib/astrology';
import { CATEGORIZED_INTERESTS, ASTRAL_PROMPTS_CATALOG, parseAstralPrompts } from '../../lib/dating';
import { ZodiacBadge } from './ZodiacBadge';
import { apiFetch } from '../../lib/api';
import {
  Flame, Mountain, Wind, Droplets, Shield, Compass, Star, Edit3,
  MapPin, Heart, Plus, Trash2, X, Check, Camera, Image as ImageIcon,
  Sparkles, Info, BookOpen, UserCheck, Zap, Eye, Maximize2, Sun, Moon,
  Video, Play, Film, UploadCloud, Loader2, Calendar, AlertTriangle, ChevronRight, LogOut,
  CheckCircle2, EyeOff, ShieldCheck, ArrowLeft, LifeBuoy, Sliders, Volume2, VolumeX, Award
} from 'lucide-react';
import { ElementIcon } from '../ui/ElementIcon';
import {
  ZodiaMediaIcon,
  ZodiaAstrolabeIcon,
  ZodiaPassportIcon,
  ZodiaShieldAstralIcon,
  ZodiaNumerologyIcon,
  ZodiaSparkStarIcon,
  ZodiaBioIcon
} from '../ui/ZodiaIcons';
import { compressImage, trimAndOptimizeVideo } from '../../lib/media-processor';
import { resolveAstralImage, isPlaceholderImageUrl } from '../../lib/astral-avatar';
import { AstralPortalModal } from './AstralPortalModal';
import { ViewportPortal } from '../ui/ViewportPortal';
import { SupportTicketModal } from '../ui/SupportTicketModal';
import { showAppToast } from '../ui/ToastProvider';
import { toggle432HzDrone, is432HzDronePlaying } from '../../lib/sound-effects';
import { getGamificationStats } from '../../lib/gamification';
import { MediaCropperModal } from '../ui/MediaCropperModal';
import { VideoCropperModal } from '../ui/VideoCropperModal';
import { MandalaAstral } from './MandalaAstral';
import { DailyCosmicCapsule } from './DailyCosmicCapsule';
import { CosmicPassportModal } from './CosmicPassportModal';
import { playMatchCelebrationSound, playSwipeLikeSound, playSwipePassSound } from '../../lib/sound-effects';

export const TabEspejo = ({ profile, user, avatarSrc, onAvatarChange, onNavigateTab, onSignOut, onProfileUpdated }) => {
  const userSign = profile?.sign ?? 'Capricornio';
  const signInfo = zodiacData.find(s => s.sign === userSign) ?? zodiacData[0];
  const zodiacSymbol = getZodiacSymbol(userSign);
  const lifePath = profile?.life_path_number ?? profile?.lifePath ?? 9;
  const archetype = profile?.archetype ?? archetypes[lifePath] ?? 'El Ermitaño';
  const userElement = profile?.element ?? 'Tierra';

  // Detalles extendidos de astrofísica y numerología
  const zodiacDetail = ZODIAC_DETAILS[userSign] || ZODIAC_DETAILS['Capricornio'];
  const lifePathDetail = LIFE_PATH_DETAILS[lifePath] || LIFE_PATH_DETAILS[9];

  // Configuración visual de Elementos
  const elementIcons = {
    Fuego: { icon: <Flame className="text-amber-400" size={20} />, color: 'from-amber-500/20 via-red-950/30 to-black', border: 'border-amber-500/30', glow: 'shadow-[0_0_30px_rgba(251,191,36,0.15)]' },
    Tierra: { icon: <Mountain className="text-emerald-400" size={20} />, color: 'from-emerald-500/20 via-teal-950/30 to-black', border: 'border-emerald-500/30', glow: 'shadow-[0_0_30px_rgba(16,185,129,0.15)]' },
    Aire: { icon: <Wind className="text-cyan-400" size={20} />, color: 'from-cyan-500/20 via-blue-950/30 to-black', border: 'border-cyan-500/30', glow: 'shadow-[0_0_30px_rgba(6,182,212,0.15)]' },
    Agua: { icon: <Droplets className="text-indigo-400" size={20} />, color: 'from-indigo-500/20 via-purple-950/30 to-black', border: 'border-indigo-500/30', glow: 'shadow-[0_0_30px_rgba(99,102,241,0.15)]' },
  };

  const currentElementUI = elementIcons[userElement] || elementIcons.Tierra;

  // Estados de Modales Explicativos y Previsualización
  const activeKnowledgeModalState = useState(null);
  const [activeKnowledgeModal, setActiveKnowledgeModal] = activeKnowledgeModalState;
  const [isPublicPreviewOpen, setIsPublicPreviewOpen] = useState(false);
  const [activeLightboxImg, setActiveLightboxImg] = useState(null);
  const [isMandalaOpen, setIsMandalaOpen] = useState(false);

  // Estados de edición del perfil social
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen]     = useState(false);
  const [ambientEnabled, setAmbientEnabled]   = useState(false);
  const [regionPref, setRegionPref]           = useState('es-CL');
  const [streakDays, setStreakDays]           = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setAmbientEnabled(is432HzDronePlaying() || localStorage.getItem('zodia_ambient_audio_enabled') === '1');
      const savedRegion = localStorage.getItem('zodia_region_pref');
      if (savedRegion) setRegionPref(savedRegion);
      const stats = getGamificationStats();
      setStreakDays(Number(stats?.streak || 1));
    } catch {}
  }, []);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);

  // Campos editables
  const [editName, setEditName] = useState(profile?.user_name ?? user?.name ?? '');
  const [editBio, setEditBio] = useState(profile?.bio ?? 'Amante de la astrología, la música y las conversaciones profundas bajo las estrellas ✨');
  const [editIntent, setEditIntent] = useState(profile?.intent ?? 'Citas y Pareja');
  const [editLocation, setEditLocation] = useState(profile?.location ?? 'Santiago, Chile');
  const [editGender, setEditGender] = useState(profile?.gender ?? '');
  const [editSeeking, setEditSeeking] = useState(profile?.seeking ?? 'todos');
  const [editPrompts, setEditPrompts] = useState(() => parseAstralPrompts(profile?.prompts));
  const [editBlindOptIn, setEditBlindOptIn] = useState(Boolean(profile?.blind_date_opt_in));

  // Intereses y pasiones
  const initialInterests = () => {
    if (!profile?.interests) return ['Música indie', 'Café de especialidad', 'Astrología', 'Festivales en vivo'];
    if (Array.isArray(profile.interests)) return profile.interests;
    try {
      const parsed = JSON.parse(profile.interests);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['Música indie', 'Café de especialidad', 'Astrología'];
    } catch {
      return ['Música indie', 'Café de especialidad', 'Astrología'];
    }
  };
  const [editInterests, setEditInterests] = useState(initialInterests());

  // Fotos y Video de presentación (Galería)
  const initialPhotos = () => {
    if (!profile?.photos) return [];
    if (Array.isArray(profile.photos)) return profile.photos.slice(0, 5);
    try {
      const parsed = JSON.parse(profile.photos);
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  };
  const [editPhotos, setEditPhotos] = useState(initialPhotos());
  const [editVideoUrl, setEditVideoUrl] = useState(profile?.video_url ?? null);
  const [editDob, setEditDob] = useState(profile?.birth_date ?? profile?.dob ?? '');

  // Estados de progreso de compresión y subida
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [mediaProgressMsg, setMediaProgressMsg] = useState('');
  const [mediaProgressPercent, setMediaProgressPercent] = useState(0);

  // Estados para Modales de Recorte Interactivo
  const [cropperState, setCropperState] = useState({
    isOpen: false,
    file: null,
    mode: 'gallery', // 'gallery' | 'avatar'
    initialAspect: '3:4',
    isAvatar: false
  });
  const [videoCropperState, setVideoCropperState] = useState({
    isOpen: false,
    file: null
  });

  // Estados para Verificación Cósmica y Modo Fantasma
  const [isVerified, setIsVerified] = useState(Boolean(profile?.is_verified));
  const [isGhostMode, setIsGhostMode] = useState(Boolean(profile?.is_ghost_mode));
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  const [isTogglingGhost, setIsTogglingGhost] = useState(false);
  const [selfieFile, setSelfieFile] = useState(null);
  const [selfiePreview, setSelfiePreview] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationStep, setVerificationStep] = useState(0);
  const [verificationSuccess, setVerificationSuccess] = useState(false);
  const [isPassportModalOpen, setIsPassportModalOpen] = useState(false);

  // Navegación ordenada por Menú → Submenús para evitar sobrecarga visual
  const [profileSection, setProfileSection] = useState(null); // null | 'media' | 'astral' | 'extras' | 'seguridad'
  const [mediaSubTab, setMediaSubTab] = useState('bio'); // 'bio' | 'galeria'
  const [astralSubTab, setAstralSubTab] = useState('esencia'); // 'esencia' | 'numerologia' | 'elementos'

  const openSection = (sectionId, sub = null) => {
    setProfileSection(sectionId);
    if (sectionId === 'media' && sub) setMediaSubTab(sub);
    if (sectionId === 'astral' && sub) setAstralSubTab(sub);
  };

  useEffect(() => {
    if (profile) {
      setEditName(profile.user_name ?? user?.name ?? '');
      setEditBio(profile.bio ?? 'Amante de la astrología, la música y las conversaciones profundas bajo las estrellas ✨');
      setEditIntent(profile.intent ?? 'Citas y Pareja');
      setEditLocation(profile.location ?? 'Santiago, Chile');
      setEditGender(profile.gender ?? '');
      setEditSeeking(profile.seeking ?? 'todos');
      setEditPrompts(parseAstralPrompts(profile.prompts));
      setEditBlindOptIn(Boolean(profile.blind_date_opt_in));
      setEditPhotos(initialPhotos());
      setEditVideoUrl(profile.video_url ?? null);
      setEditDob(profile.birth_date ?? profile.dob ?? '');
      setEditInterests(initialInterests());
      setIsVerified(Boolean(profile.is_verified));
      setIsGhostMode(Boolean(profile.is_ghost_mode));
    }
  }, [profile, user]);

  const handleToggleGhostMode = async () => {
    try {
      setIsTogglingGhost(true);
      const nextGhost = !isGhostMode;
      const res = await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_ghost_mode: nextGhost })
      });
      if (res && !res.error) {
        setIsGhostMode(nextGhost);
        if (nextGhost) {
          playSwipePassSound();
        } else {
          playSwipeLikeSound();
        }
        onProfileUpdated?.();
      }
    } catch (err) {
      console.error('Error toggling ghost mode:', err);
    } finally {
      setIsTogglingGhost(false);
    }
  };

  const handleSelfieSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelfieFile(file);
    const url = URL.createObjectURL(file);
    setSelfiePreview(url);
    setVerificationStep(0);
    setVerificationSuccess(false);
  };

  const handleStartVerification = async () => {
    if (!selfiePreview) return;
    setIsVerifying(true);
    setVerificationStep(1); // "Analizando geometría facial..."

    await new Promise(r => setTimeout(r, 1100));
    setVerificationStep(2); // "Sintonizando con tu signatura solar..."

    await new Promise(r => setTimeout(r, 1300));
    setVerificationStep(3); // "Generando certificado cósmico..."

    try {
      const res = await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_verified: true })
      });

      await new Promise(r => setTimeout(r, 800));
      setIsVerifying(false);
      setVerificationSuccess(true);
      setIsVerified(true);
      playMatchCelebrationSound();
      onProfileUpdated?.();
    } catch (err) {
      console.error('Error verifying profile:', err);
      setIsVerifying(false);
      showAppToast('Hubo un problema al validar tu perfil estelar. Intenta de nuevo.', 'error');
    }
  };

  // Cálculo de mapa de numerología completo
  const numerologyData = calculateFullNumerology(
    profile?.birth_date ?? profile?.dob ?? '1995-02-01',
    editName || user?.name || 'Maverick'
  );

  // ── Selección de Foto de Galería (Abre el Recortador 3:4) ────────────────────
  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (editPhotos.length >= 5) {
      showAppToast('Has alcanzado el límite máximo de 5 fotografías.', 'warning');
      return;
    }
    setCropperState({
      isOpen: true,
      file,
      mode: 'gallery',
      initialAspect: '3:4',
      isAvatar: false
    });
    e.target.value = '';
  };

  // ── Selección de Avatar (Abre el Recortador 1:1 con guía circular) ───────────
  const handleAvatarSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropperState({
      isOpen: true,
      file,
      mode: 'avatar',
      initialAspect: '1:1',
      isAvatar: true
    });
    e.target.value = '';
  };

  // ── Selección de Video (Abre el Selector de 5.0s y Encuadre) ─────────────────
  const handleVideoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoCropperState({
      isOpen: true,
      file
    });
    e.target.value = '';
  };

  // ── Confirmación de Recorte de Imagen y Subida a Cloudflare R2 ─────────────
  const handleCropComplete = async (croppedFile) => {
    setIsProcessingMedia(true);
    setMediaProgressMsg('Subiendo fotografía optimizada a Cloudflare R2...');
    setMediaProgressPercent(60);

    try {
      const formData = new FormData();
      formData.append('file', croppedFile);
      formData.append('type', 'photo');

      const res = await apiFetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Error al subir la fotografía a Cloudflare R2');

      const finalUrl = data.url;

      if (cropperState.mode === 'avatar') {
        if (onAvatarChange) {
          onAvatarChange(finalUrl);
        }
        await apiFetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: finalUrl })
        });
        if (typeof window !== 'undefined') {
          try {
            const rawStored = localStorage.getItem('zodia_session') || sessionStorage.getItem('zodia_session');
            if (rawStored) {
              const parsed = JSON.parse(rawStored);
              parsed.image = finalUrl;
              localStorage.setItem('zodia_session', JSON.stringify(parsed));
              sessionStorage.setItem('zodia_session', JSON.stringify(parsed));
            }
          } catch { }
        }
        setSaveSuccessMsg('Foto de perfil actualizada en Cloudflare R2 ✨');
      } else {
        const updatedPhotos = [...editPhotos.slice(0, 4), finalUrl];
        setEditPhotos(updatedPhotos);

        await apiFetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photos: updatedPhotos })
        });
        setSaveSuccessMsg('Fotografía 3:4 añadida y guardada en Cloudflare R2 ✨');
      }

      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Error subiendo foto a R2:', err);
      showAppToast(err.message || 'Ocurrió un error al subir la fotografía a Cloudflare R2.', 'error');
    } finally {
      setIsProcessingMedia(false);
      setMediaProgressMsg('');
      setMediaProgressPercent(0);
      setCropperState({ isOpen: false, file: null, mode: 'gallery', initialAspect: '3:4', isAvatar: false });
    }
  };

  // Eliminar foto de la galería
  const handleRemovePhoto = async (index) => {
    const updatedPhotos = editPhotos.filter((_, i) => i !== index);
    setEditPhotos(updatedPhotos);
    try {
      await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photos: updatedPhotos })
      });
    } catch { }
  };

  // ── Confirmación de Recorte de Video y Subida a Cloudflare R2 ──────────────
  const handleVideoCropComplete = async (trimmedFile) => {
    setIsProcessingMedia(true);
    setMediaProgressMsg('Subiendo mini video optimizado a Cloudflare R2...');
    setMediaProgressPercent(70);

    try {
      const formData = new FormData();
      formData.append('file', trimmedFile);
      formData.append('type', 'video');

      const res = await apiFetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Error al subir el video a Cloudflare R2');

      setEditVideoUrl(data.url);

      await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_url: data.url })
      });

      setSaveSuccessMsg('Mini video de 5s guardado con éxito en Cloudflare R2 ✨');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Error subiendo video a R2:', err);
      showAppToast(err.message || 'Error al subir el video a Cloudflare R2.', 'error');
    } finally {
      setIsProcessingMedia(false);
      setMediaProgressMsg('');
      setMediaProgressPercent(0);
      setVideoCropperState({ isOpen: false, file: null });
    }
  };

  // Eliminar mini video
  const handleRemoveVideo = async () => {
    setEditVideoUrl(null);
    try {
      await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_url: null })
      });
    } catch { }
  };

  // Guardar cambios del perfil
  const handleSaveProfile = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setIsSaving(true);
    setSaveSuccessMsg(null);

    try {
      const res = await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dob: editDob,
          name: editName,
          bio: editBio,
          intent: editIntent,
          location: editLocation,
          city: editLocation.split(',')[0].trim(),
          gender: editGender,
          seeking: editSeeking,
          prompts: editPrompts.filter((p) => p.answer && p.answer.trim()),
          blind_date_opt_in: editBlindOptIn,
          photos: editPhotos,
          video_url: editVideoUrl,
          interests: editInterests
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        // 1. Sincronizar zodia_session en localStorage y cookie para persistencia inmediata
        try {
          const stored = localStorage.getItem('zodia_session');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (editName) parsed.name = editName;
            if (editDob) parsed.dob = editDob;
            localStorage.setItem('zodia_session', JSON.stringify(parsed));

            // Sync directo e incondicional con Cloudflare D1
            const syncUrl = `/api/check-user?action=sync&email=${encodeURIComponent(parsed.email || `${parsed.id}@zodia.eter`)}&name=${encodeURIComponent(editName || parsed.name || 'Sintonizador')}&image=${encodeURIComponent(parsed.image || '')}&dob=${encodeURIComponent(editDob || parsed.dob || '1998-07-15')}&id=${encodeURIComponent(parsed.id || '')}`;
            apiFetch(syncUrl).catch(() => { });
          }
        } catch (storageErr) {
          console.warn('Storage sync error:', storageErr);
        }

        // 2. Notificar al Dashboard del nuevo perfil astral calculado
        if (data.profile && onProfileUpdated) {
          onProfileUpdated(data.profile);
        }

        setSaveSuccessMsg('Perfil actualizado con éxito');

        setTimeout(() => {
          setIsEditModalOpen(false);
          setSaveSuccessMsg(null);
          // Recargar para que todas las vistas (signo, oráculo, citas) recalculen tránsitos
          window.location.reload();
        }, 700);
      } else {
        showAppToast(data?.error || 'No se pudieron guardar los cambios. Intenta nuevamente.', 'error');
      }
    } catch (err) {
      console.error('Error guardando perfil:', err);
      showAppToast('Ocurrió un error al guardar los cambios.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn px-3 sm:px-4 pb-24 max-w-xl mx-auto">

      {/* ── VISTA PRINCIPAL: HERO AIREADO + MENÚ EDITORIAL POR GRUPOS ── */}
      {!profileSection && (
        <div className="space-y-6 animate-fadeIn">
          {/* 1. Portada Hero serena y espaciosa */}
          <div className="glass-panel text-center relative overflow-hidden rounded-3xl">
            <div className="h-28 sm:h-32 w-full relative bg-gradient-to-br from-cyan-950/45 via-indigo-950/35 to-violet-950/45">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.2),transparent_72%)]" />
              <div className="absolute top-3.5 right-3.5 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => setIsPublicPreviewOpen(true)}
                  className="min-h-[36px] px-3.5 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-slate-100 text-xs font-medium flex items-center gap-1.5 hover:border-cyan-400/50 transition"
                  title="Ver cómo ven otros tu perfil"
                >
                  <Eye size={14} className="text-cyan-300" />
                  <span className="hidden sm:inline">Vista Pública</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="min-h-[36px] px-4 rounded-full bg-cyan-400/20 backdrop-blur-md border border-cyan-300/45 text-cyan-100 text-xs font-bold flex items-center gap-1.5 hover:bg-cyan-400/30 transition"
                >
                  <Edit3 size={13} /> Editar
                </button>
              </div>
            </div>

            <div className="relative px-5 sm:px-8 pb-7 -mt-14 z-10 flex flex-col items-center">
              <label className="relative block cursor-pointer group/avatar mb-3.5">
                <input type="file" accept="image/*" hidden onChange={handleAvatarSelect} />
                <div className="p-1 rounded-full bg-gradient-to-tr from-cyan-400/80 via-sky-200/70 to-violet-400/80 shadow-[0_0_32px_rgba(56,189,248,0.25)]">
                  <img
                    src={resolveAstralImage({
                      ...profile,
                      user_image: !isPlaceholderImageUrl(avatarSrc) ? avatarSrc : profile?.user_image,
                      name: editName || user?.name || 'Sintonizador'
                    }, 'avatar')}
                    alt="Avatar"
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-[#060913] object-cover bg-black"
                  />
                  <div className="absolute bottom-0.5 right-0.5 p-2 rounded-full bg-[#070b18] border border-cyan-300/60 text-cyan-200 shadow-lg group-hover/avatar:scale-110 transition-transform">
                    <Camera size={14} />
                  </div>
                </div>
              </label>

              <div className="flex items-center justify-center gap-2 flex-wrap">
                <h3 className="text-2xl sm:text-3xl font-extrabold mystic-font text-white tracking-wide">
                  {editName || user?.name || 'Sintonizador'}
                </h3>
                {isVerified && (
                  <CheckCircle2 size={20} className="fill-cyan-500 text-black" title="Perfil Cósmico Verificado" />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs mt-2">
                {editLocation && (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <MapPin size={12} className="text-cyan-400" /> {editLocation}
                  </span>
                )}
                {editLocation && <span className="text-white/20">·</span>}
                <span className="inline-flex items-center gap-1 text-cyan-200 font-medium">
                  <Heart size={11} className="text-pink-400 fill-pink-400/50" /> {editIntent}
                </span>
                {isGhostMode && (
                  <>
                    <span className="text-white/20">·</span>
                    <span className="inline-flex items-center gap-1 text-purple-300 font-semibold">
                      <EyeOff size={11} /> Fantasma
                    </span>
                  </>
                )}
              </div>

              {/* Trilogía Astral limpia con separadores sutiles (sin cajas pesadas) */}
              <div className="w-full max-w-md mt-6 pt-5 border-t border-white/[0.08] grid grid-cols-3 divide-x divide-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setActiveKnowledgeModal('sign')}
                  className="px-2 py-1 flex flex-col items-center text-center group"
                >
                  <ZodiacBadge sign={userSign} size="xs" zoom={1.1} className="w-9 h-9 mb-1.5 group-hover:scale-105 transition-transform" />
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Signo</span>
                  <span className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate max-w-full">{userSign}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveKnowledgeModal('lifepath')}
                  className="px-2 py-1 flex flex-col items-center text-center group"
                >
                  <div className="w-9 h-9 rounded-full bg-amber-500/12 border border-amber-400/35 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                    <span className="mystic-font text-lg text-amber-300 font-extrabold">{lifePath}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Camino</span>
                  <span className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate max-w-full">Nº {lifePath}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveKnowledgeModal('element')}
                  className="px-2 py-1 flex flex-col items-center text-center group"
                >
                  <div className="w-9 h-9 mb-1.5 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ElementIcon element={userElement} size={34} className="border border-white/15" />
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Elemento</span>
                  <span className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate max-w-full">{userElement}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Grupo: TU PERFIL */}
          <div className="space-y-2">
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              Tu Perfil
            </span>
            <div className="glass-panel rounded-3xl overflow-hidden divide-y divide-white/[0.07]">
              <button
                type="button"
                onClick={() => openSection('media', 'bio')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-cyan-500/12 border border-cyan-400/25 flex items-center justify-center text-cyan-200 shrink-0 group-hover:scale-105 transition-transform">
                  <ZodiaBioIcon size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Sobre Mí & Gustos</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Biografía, intereses y lo que buscas en Zodia
                  </p>
                </div>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSection('media', 'galeria')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center text-sky-200 shrink-0 group-hover:scale-105 transition-transform">
                  <ZodiaMediaIcon size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Galería & Video</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Administra tus fotos de presentación y mini video de 5s
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-sky-300 bg-sky-500/10 border border-sky-400/25 px-2.5 py-0.5 rounded-full shrink-0">
                  {editPhotos.length}/5
                </span>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-sky-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>
            </div>
          </div>

          {/* 3. Grupo: ASTROLOGÍA */}
          <div className="space-y-2">
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              Astrología
            </span>
            <div className="glass-panel rounded-3xl overflow-hidden divide-y divide-white/[0.07]">
              <button
                type="button"
                onClick={() => openSection('astral', 'esencia')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-violet-500/12 border border-violet-400/25 flex items-center justify-center text-violet-200 shrink-0 group-hover:scale-105 transition-transform">
                  <ZodiaAstrolabeIcon size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Carta & Numerología</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Esencia, luz y sombra, números natales y mandala
                  </p>
                </div>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-violet-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSection('extras')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-amber-500/12 border border-amber-400/25 flex items-center justify-center text-amber-200 shrink-0 group-hover:scale-105 transition-transform">
                  <ZodiaPassportIcon size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Pasaporte Cósmico & Hoy</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Tarjeta 9:16 para Stories y tu cápsula astral diaria
                  </p>
                </div>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>
            </div>
          </div>

          {/* 4. Grupo: CUENTA & PRIVACIDAD */}
          <div className="space-y-2">
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              Cuenta
            </span>
            <div className="glass-panel rounded-3xl overflow-hidden divide-y divide-white/[0.07]">
              <button
                type="button"
                onClick={() => openSection('seguridad')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 border border-emerald-400/25 flex items-center justify-center text-emerald-200 shrink-0 group-hover:scale-105 transition-transform">
                  <ZodiaShieldAstralIcon size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Privacidad & Verificación</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Estrella azul por selfie y modo fantasma reversible
                  </p>
                </div>
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${isVerified
                  ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                  : isGhostMode
                    ? 'bg-purple-500/15 border-purple-400/35 text-purple-200'
                    : 'bg-white/[0.06] border-white/10 text-slate-300'
                  }`}>
                  {isVerified ? 'Verificado' : isGhostMode ? 'Fantasma' : 'Visible'}
                </span>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-emerald-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSection('ajustes')}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-violet-500/12 border border-violet-400/25 flex items-center justify-center text-violet-200 shrink-0 group-hover:scale-105 transition-transform">
                  <Sliders size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Ajustes & Trofeos</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Audio ambiental, región, insignias y documentos legales
                  </p>
                </div>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-violet-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setIsSupportOpen(true)}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-cyan-500/12 border border-cyan-400/25 flex items-center justify-center text-cyan-200 shrink-0 group-hover:scale-105 transition-transform">
                  <LifeBuoy size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-white">Soporte & Ayuda</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Envía una consulta o revisa el estado de tus tickets
                  </p>
                </div>
                <ChevronRight size={18} className="text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-rose-500/[0.08] active:bg-rose-500/[0.12] transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-400/25 flex items-center justify-center text-rose-300 shrink-0">
                  <LogOut size={19} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm sm:text-base font-semibold text-rose-300">Cerrar Sesión</h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    Salir de tu cuenta en este dispositivo
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CABECERA LIMPIA Y AIREADA AL ENTRAR A UNA SUB-SECCIÓN ── */}
      {profileSection && (
        <div className="glass-panel p-4 rounded-3xl space-y-3.5 animate-fadeIn">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setProfileSection(null)}
              className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition"
            >
              <ArrowLeft size={15} /> Mi Perfil
            </button>
            <div className="text-right min-w-0">
              <span className="text-sm font-bold text-white block truncate">
                {profileSection === 'media' && (mediaSubTab === 'galeria' ? 'Galería & Video' : 'Sobre Mí & Gustos')}
                {profileSection === 'astral' && 'Carta & Numerología'}
                {profileSection === 'extras' && 'Pasaporte & Hoy'}
                {profileSection === 'seguridad' && 'Privacidad & Verificación'}
                {profileSection === 'ajustes' && 'Ajustes & Trofeos'}
              </span>
              <span className="text-[11px] text-slate-400">
                {editName || user?.name} · {userSign}
              </span>
            </div>
          </div>

          {profileSection === 'media' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMediaSubTab('bio')}
                className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${mediaSubTab === 'bio'
                  ? 'bg-cyan-400 text-[#05070e] border-cyan-300 shadow-sm'
                  : 'bg-black/35 text-slate-300 border-white/10 hover:bg-white/[0.06]'
                  }`}
              >
                <ZodiaBioIcon size={16} /> Bio & Gustos
              </button>
              <button
                type="button"
                onClick={() => setMediaSubTab('galeria')}
                className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${mediaSubTab === 'galeria'
                  ? 'bg-cyan-400 text-[#05070e] border-cyan-300'
                  : 'bg-black/35 text-slate-300 border-white/10 hover:bg-white/[0.06]'
                  }`}
              >
                <ZodiaMediaIcon size={15} /> Galería ({editPhotos.length}/5)
              </button>
            </div>
          )}

          {profileSection === 'astral' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'esencia', label: 'Esencia' },
                { id: 'numerologia', label: 'Números' },
                { id: 'elementos', label: 'Elementos' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAstralSubTab(t.id)}
                  className={`min-h-[38px] rounded-xl text-xs font-bold border transition ${astralSubTab === t.id
                    ? 'bg-violet-400 text-[#05070e] border-violet-300'
                    : 'bg-black/35 text-slate-300 border-white/10 hover:bg-white/[0.06]'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SECCIÓN: PASAPORTE CÓSMICO & CÁPSULA DEL DÍA ── */}
      {profileSection === 'extras' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="glass-panel p-5 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-400/35 flex items-center justify-center text-purple-200 shrink-0">
                <ZodiaPassportIcon size={26} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Pasaporte Cósmico (Stories 9:16)</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Genera tu tarjeta holográfica lista para Instagram & WhatsApp.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPassportModalOpen(true)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-400 to-cyan-400 text-[#05070e] text-xs font-black uppercase tracking-wider shrink-0"
            >
              Generar
            </button>
          </div>

          <DailyCosmicCapsule
            profile={profile}
            currentUser={user}
            onNavigateTab={onNavigateTab}
          />
        </div>
      )}

      {/* ── 2. SECCIÓN: SOBRE MÍ & INTERESES ── */}
      {profileSection === 'media' && mediaSubTab === 'bio' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="glass-panel p-5 sm:p-6 relative">
            <div className="flex justify-between items-center mb-3">
              <h4 className="mystic-font text-base sm:text-lg text-white flex items-center gap-2">
                <ZodiaSparkStarIcon size={18} className="text-cyan-400" /> Sobre Mí
              </h4>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-xs text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1"
              >
                <Edit3 size={12} /> Editar
              </button>
            </div>
            <div className="relative bg-black/40 p-4 rounded-2xl border border-white/10">
              <p className="text-sm text-gray-200 leading-relaxed font-light italic">
                “{editBio}”
              </p>
            </div>
          </div>

          <div className="glass-panel p-5 sm:p-6">
            <div className="flex justify-between items-center mb-2">
              <h4 className="mystic-font text-base sm:text-lg text-white flex items-center gap-2">
                <ZodiaSparkStarIcon size={18} className="text-amber-400" /> Mis Pasiones
              </h4>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-xs text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1"
              >
                <Edit3 size={12} /> Editar
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Potencian tu afinidad con personas que comparten tus gustos.
            </p>
            <div className="flex flex-wrap gap-2">
              {editInterests && editInterests.length > 0 ? (
                editInterests.map((interest, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/35 text-cyan-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles size={11} className="text-amber-300" />
                    {interest}
                  </span>
                ))
              ) : (
                <p className="text-xs text-gray-500 italic">No has seleccionado pasiones aún.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 3. MULTIMEDIA DE PRESENTACIÓN (1 MINI VIDEO 5S + 5 FOTOS WEBP) ── */}
      {profileSection === 'media' && mediaSubTab === 'galeria' && (
        <div className="glass-panel p-5 sm:p-6 space-y-5 animate-fadeIn">

          {/* Cabecera del módulo multimedia */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div>
              <h4 className="mystic-font text-lg text-white flex items-center gap-2">
                <Film className="text-sky-400" size={19} /> Multimedia de Presentación
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                1 mini video de 5s (reproducción prioritaria en Citas) + hasta 5 fotografías optimizadas en R2.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${editVideoUrl ? 'bg-sky-500/10 border-sky-400/40 text-sky-300' : 'bg-white/[0.03] border-white/10 text-slate-400'
                }`}>
                Video: {editVideoUrl ? '1 / 1' : '0 / 1'}
              </span>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${editPhotos.length > 0 ? 'bg-purple-500/10 border-purple-400/40 text-purple-300' : 'bg-white/[0.03] border-white/10 text-slate-400'
                }`}>
                Fotos: {editPhotos.length} / 5
              </span>
            </div>
          </div>

          {/* Feedback visual en vivo durante compresión y recorte */}
          {isProcessingMedia && (
            <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-400/30 flex items-center gap-3 animate-pulse">
              <Loader2 className="animate-spin text-sky-400 shrink-0" size={20} />
              <div className="flex-1">
                <span className="text-xs font-bold text-white block">{mediaProgressMsg}</span>
                {mediaProgressPercent > 0 && (
                  <div className="w-full bg-black/40 h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-sky-400 to-indigo-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${mediaProgressPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── BLOQUE A: MINI VIDEO DE PRESENTACIÓN (MÁX 5 SEGUNDOS) ── */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                <Video size={14} /> Mini Video de Presentación (5s máx)
              </span>
              <span className="text-[10px] text-slate-400">Se reproduce primero en el carrusel de Citas</span>
            </div>

            {editVideoUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-sky-500/40 bg-black group shadow-xl max-w-sm mx-auto">
                <video
                  src={editVideoUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-56 sm:h-64 object-cover"
                />

                {/* Badge superior */}
                <div className="absolute top-2.5 left-2.5 bg-black/75 backdrop-blur-md border border-sky-400/40 text-sky-300 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase flex items-center gap-1 shadow-md">
                  <Play size={10} className="fill-sky-300" /> Mini Video 5s
                </div>

                {/* Botón de eliminación y reemplazo en hover */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                  <label className="p-2.5 bg-sky-500 hover:bg-sky-400 rounded-full text-black transition cursor-pointer shadow-lg" title="Cambiar video">
                    <input type="file" accept="video/*" hidden onChange={handleVideoSelect} />
                    <UploadCloud size={16} />
                  </label>
                  <button
                    type="button"
                    onClick={handleRemoveVideo}
                    className="p-2.5 bg-rose-500 hover:bg-rose-600 rounded-full text-white transition shadow-lg"
                    title="Eliminar video"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <label className="p-6 rounded-2xl border-2 border-dashed border-sky-500/30 hover:border-sky-400 bg-sky-500/[0.03] hover:bg-sky-500/[0.07] transition flex flex-col items-center justify-center cursor-pointer text-center group">
                <input type="file" accept="video/*" hidden onChange={handleVideoSelect} />
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 group-hover:scale-110 transition-transform mb-2">
                  <Video size={24} />
                </div>
                <span className="text-xs font-bold text-white uppercase tracking-wider block">
                  Subir Mini Video (5s máx)
                </span>
                <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                  Selecciona cualquier video: podrás elegir interactivamente el encuadre 3:4 y el mejor segmento de 5.0 segundos antes de subir a Cloudflare R2.
                </p>
              </label>
            )}
          </div>

          {/* ── BLOQUE B: GALERÍA DE 5 FOTOGRAFÍAS (WEBP) ── */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon size={14} /> Fotografías ({editPhotos.length}/5)
              </span>
              <span className="text-[10px] text-slate-400">Compresión WebP automática</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {editPhotos.map((photoUrl, idx) => (
                <div
                  key={idx}
                  onClick={() => setActiveLightboxImg(photoUrl)}
                  className="relative aspect-square rounded-2xl overflow-hidden border border-white/10 group shadow-lg bg-black cursor-pointer hover:border-purple-400 transition-all hover:scale-[1.02]"
                >
                  <img src={photoUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />

                  {/* Overlay en hover */}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <Maximize2 size={18} className="text-white" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePhoto(idx);
                      }}
                      className="p-1.5 bg-rose-500/80 hover:bg-rose-600 rounded-full text-white transition"
                      title="Eliminar foto"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {idx === 0 && (
                    <span className="absolute top-2 left-2 bg-sky-500 text-black text-[9px] font-extrabold px-2.5 py-0.5 rounded-full uppercase shadow-md">
                      Principal
                    </span>
                  )}
                </div>
              ))}

              {editPhotos.length < 5 && (
                <label className="aspect-square rounded-2xl border-2 border-dashed border-purple-500/30 hover:border-purple-400 bg-purple-500/5 hover:bg-purple-500/10 transition flex flex-col items-center justify-center cursor-pointer text-purple-300 gap-1.5 group">
                  <input type="file" accept="image/*" hidden onChange={handlePhotoSelect} />
                  <div className="p-3 rounded-full bg-purple-500/10 group-hover:scale-110 transition-transform">
                    <Plus size={22} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Añadir Foto</span>
                  <span className="text-[9px] text-slate-500">({editPhotos.length}/5)</span>
                </label>
              )}
            </div>
          </div>

        </div>
      )}

      {/* ── 4. MAPA DE NUMEROLOGÍA COMPLETO ── */}
      {profileSection === 'astral' && astralSubTab === 'numerologia' && (
        <div className="glass-panel p-5 sm:p-6 border border-purple-500/25 space-y-5 rounded-3xl animate-fadeIn">

          {/* Header del Mapa Numerológico */}
          <div className="flex justify-between items-center border-b border-white/10 pb-4">
            <div>
              <h4 className="mystic-font text-xl text-white flex items-center gap-2">
                <Sparkles className="text-purple-400" size={22} /> Mapa de Numerología Personal
              </h4>
              <p className="text-[11px] text-gray-400">Tus códigos numéricos celestiales desglosados con precisión</p>
            </div>
            <span className="px-3 py-1 bg-purple-500/10 border border-purple-500/30 rounded-full text-purple-300 text-xs font-bold">
              {editName || user?.name}
            </span>
          </div>

          {/* Bloque 1: Números de Fecha de Nacimiento */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-purple-300 uppercase tracking-wider block px-1">
              Números de Fecha de Nacimiento
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Camino de Vida principal */}
              <div
                onClick={() => setActiveKnowledgeModal('lifepath')}
                className="bg-gradient-to-br from-purple-900/40 to-black p-4 rounded-2xl border border-purple-500/40 flex flex-col items-center justify-center text-center shadow-md cursor-pointer hover:border-purple-400 transition"
              >
                <div className="p-3 rounded-full bg-purple-500/20 border border-purple-500/40 mb-2">
                  <Star size={24} className="text-amber-400" />
                </div>
                <span className="text-[10px] text-purple-300 uppercase font-bold tracking-widest">Camino de Vida</span>
                <span className="mystic-font text-4xl text-amber-400 font-extrabold my-1">{numerologyData.lifePath}</span>
                <span className="text-xs text-gray-300 italic">{archetype}</span>
              </div>

              {/* Filas de valores de fecha */}
              <div className="sm:col-span-2 space-y-2">
                <div className="flex justify-between items-center bg-black/60 p-3.5 rounded-xl border border-white/10">
                  <span className="text-xs text-gray-300 font-semibold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-400" /> Número de Actitud (Día + Mes)
                  </span>
                  <span className="mystic-font text-xl text-cyan-400 font-bold">{numerologyData.attitude}</span>
                </div>
                <div className="flex justify-between items-center bg-black/60 p-3.5 rounded-xl border border-white/10">
                  <span className="text-xs text-gray-300 font-semibold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-400" /> Número de Generación (Año)
                  </span>
                  <span className="mystic-font text-xl text-purple-400 font-bold">{numerologyData.generation}</span>
                </div>
                <div className="flex justify-between items-center bg-black/60 p-3.5 rounded-xl border border-white/10">
                  <span className="text-xs text-gray-300 font-semibold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400" /> Día de Nacimiento
                  </span>
                  <span className="mystic-font text-xl text-amber-400 font-bold">{numerologyData.birthDay}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bloque 2: Los Números del Nombre */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider block px-1">
              Los Números del Nombre
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="bg-black/60 p-4 rounded-2xl border border-cyan-500/30 text-center">
                <span className="text-[10px] text-gray-400 uppercase tracking-widest block mb-1">Expresión (Destino)</span>
                <span className="mystic-font text-3xl text-cyan-400 font-bold">{numerologyData.expression}</span>
              </div>
              <div className="bg-black/60 p-4 rounded-2xl border border-purple-500/30 text-center">
                <span className="text-[10px] text-gray-400 uppercase tracking-widest block mb-1">Alma (Deseo Interior)</span>
                <span className="mystic-font text-3xl text-purple-400 font-bold">{numerologyData.soul}</span>
              </div>
              <div className="bg-black/60 p-4 rounded-2xl border border-amber-500/30 text-center">
                <span className="text-[10px] text-gray-400 uppercase tracking-widest block mb-1">Personalidad Externa</span>
                <span className="mystic-font text-3xl text-amber-400 font-bold">{numerologyData.personality}</span>
              </div>
            </div>
          </div>

          {/* Bloque 3: Ciclos de Predicción Personales */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider block px-1">
              Ciclos de Predicción Personales
            </span>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-emerald-500/10 p-3.5 rounded-2xl border border-emerald-500/30 shadow-md">
                <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-widest block">Día Personal</span>
                <span className="mystic-font text-3xl text-emerald-300 font-extrabold">{numerologyData.personalDay}</span>
              </div>
              <div className="bg-cyan-500/10 p-3.5 rounded-2xl border border-cyan-500/30 shadow-md">
                <span className="text-[10px] text-cyan-400 uppercase font-bold tracking-widest block">Mes Personal</span>
                <span className="mystic-font text-3xl text-cyan-300 font-extrabold">{numerologyData.personalMonth}</span>
              </div>
              <div className="bg-amber-500/10 p-3.5 rounded-2xl border border-amber-500/30 shadow-md">
                <span className="text-[10px] text-amber-400 uppercase font-bold tracking-widest block">Año Personal</span>
                <span className="mystic-font text-3xl text-amber-300 font-extrabold">{numerologyData.personalYear}</span>
              </div>
            </div>

            {/* Afirmación / Vibración del Día */}
            <div className="bg-black/50 p-4 rounded-2xl border border-emerald-500/20 text-xs italic text-emerald-200 mt-2 font-light">
              💡 <strong>Vibración del Día Personal #{numerologyData.personalDay}:</strong> {NUMEROLOGY_DAILY_ADVICE[numerologyData.personalDay] || NUMEROLOGY_DAILY_ADVICE[1]}
            </div>
          </div>

          {/* Bloque 4: Número de Madurez */}
          <div className="flex justify-between items-center bg-gradient-to-r from-purple-950/40 to-black p-4 rounded-2xl border border-purple-500/30">
            <span className="text-xs text-purple-200 font-bold uppercase tracking-wider flex items-center gap-2">
              <Shield size={16} className="text-purple-400" /> Número de Madurez
            </span>
            <span className="mystic-font text-2xl text-amber-400 font-bold">{numerologyData.maturity}</span>
          </div>

        </div>
      )}

      {/* ── 5. ESENCIA ASTRAL (SIGNO, CAMINO, MANDALA & DUALIDAD) ── */}
      {profileSection === 'astral' && astralSubTab === 'esencia' && (
        <div className="space-y-4 animate-fadeIn">
          <button
            type="button"
            onClick={() => setIsMandalaOpen(true)}
            className="w-full p-4 rounded-2xl glass-panel border border-cyan-400/30 hover:border-cyan-300/60 transition flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-200 shrink-0">
                <ZodiaAstrolabeIcon size={22} />
              </div>
              <div>
                <h5 className="text-xs sm:text-sm font-bold text-white">Ver mi Mandala Astral & Casas</h5>
                <p className="text-[11px] text-slate-400">Rueda natal interactiva con planetas y aspectos</p>
              </div>
            </div>
            <ChevronRight size={16} className="text-cyan-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <div className="flex items-center justify-between px-1">
            <h4 className="mystic-font text-base text-white flex items-center gap-2">
              <BookOpen className="text-amber-400" size={16} /> Tu Identidad Astral
            </h4>
            <span className="text-[10px] text-cyan-300 font-semibold uppercase tracking-wider flex items-center gap-1">
              <Info size={12} /> Toca para leer
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Tarjeta Clickeable: Signo Solar */}
            <div
              onClick={() => setActiveKnowledgeModal('sign')}
              className={`glass-panel p-6 bg-gradient-to-br ${currentElementUI.color} border ${currentElementUI.border} ${currentElementUI.glow} cursor-pointer hover:scale-[1.02] transition-all group relative overflow-hidden`}
            >
              <div className="flex justify-between items-start mb-2">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold flex items-center gap-1">
                  Signo Solar <Info size={12} className="text-cyan-400 group-hover:scale-125 transition-transform" />
                </p>
                {currentElementUI.icon}
              </div>
              <div className="flex items-center gap-3 my-2">
                <span className="mystic-font text-3xl sm:text-4xl text-white font-bold group-hover:text-cyan-300 transition-colors">
                  {userSign}
                </span>
                <ZodiacBadge sign={userSign} size="md" zoom={1.35} />
              </div>
              <div className="flex items-center justify-between mt-3 border-t border-white/10 pt-2 text-[11px]">
                <span className="font-bold uppercase text-amber-400">Elemento {userElement}</span>
                <span className="text-cyan-300 font-bold flex items-center gap-1 group-hover:underline">
                  Saber más <BookOpen size={12} />
                </span>
              </div>
            </div>

            {/* Tarjeta Clickeable: Camino de Vida */}
            <div
              onClick={() => setActiveKnowledgeModal('lifepath')}
              className="glass-panel p-6 bg-gradient-to-br from-purple-950/30 via-amber-950/20 to-black border border-purple-500/40 shadow-[0_0_30px_rgba(168,85,247,0.15)] cursor-pointer hover:scale-[1.02] transition-all group relative overflow-hidden"
            >
              <div className="flex justify-between items-start mb-2">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold flex items-center gap-1">
                  Camino de Vida <Info size={12} className="text-purple-400 group-hover:scale-125 transition-transform" />
                </p>
                <Star className="text-purple-400" size={20} />
              </div>
              <div className="flex items-baseline gap-3 my-2">
                <span className="mystic-font text-4xl sm:text-5xl text-amber-400 font-bold">{lifePath}</span>
                <span className="text-base text-gray-200 italic font-mystic group-hover:text-purple-300 transition-colors">
                  {archetype}
                </span>
              </div>
              <div className="flex items-center justify-between mt-3 border-t border-white/10 pt-2 text-[11px]">
                <span className="text-purple-300 uppercase font-semibold">Numerología Natal</span>
                <span className="text-amber-300 font-bold flex items-center gap-1 group-hover:underline">
                  Saber más <BookOpen size={12} />
                </span>
              </div>
            </div>
          </div>

          {/* ── 6. DUALIDAD INTERIOR (FORTALEZAS & DESAFÍOS) ── */}
          <div className="glass-panel p-6 border border-white/10">
            <h4 className="mystic-font text-lg text-white mb-4 flex items-center gap-2">
              <Shield className="text-purple-400" size={18} /> Fortalezas y Desafíos
            </h4>
            <div className="space-y-4">
              <div className="bg-black/50 p-4 rounded-2xl border border-cyan-500/20 shadow-inner">
                <p className="text-xs text-cyan-400 uppercase tracking-wider font-bold mb-1 flex items-center gap-2">
                  <Sun className="text-cyan-400" size={16} /> Luz (Fortalezas Principales)
                </p>
                <p className="text-sm text-gray-200 pl-6 italic font-light">{signInfo.luz}</p>
              </div>
              <div className="bg-black/50 p-4 rounded-2xl border border-purple-500/20 shadow-inner">
                <p className="text-xs text-purple-400 uppercase tracking-wider font-bold mb-1 flex items-center gap-2">
                  <Moon className="text-purple-400" size={16} /> Sombra (Desafíos de Crecimiento)
                </p>
                <p className="text-sm text-gray-200 pl-6 italic font-light">{signInfo.sombra}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. RUEDA ELEMENTAL INTERACTIVA ── */}
      {profileSection === 'astral' && astralSubTab === 'elementos' && (
        <div className="glass-panel p-5 sm:p-6 text-center animate-fadeIn">
          <h4 className="mystic-font text-lg text-white mb-1 flex items-center justify-center gap-2">
            <ZodiaAstrolabeIcon size={20} className="text-cyan-300" /> Rueda de los 4 Elementos
          </h4>
          <p className="text-[11px] text-slate-400 mb-5">Toca cualquier elemento para conocer su influencia en tu personalidad</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { name: 'Fuego', bg: 'bg-amber-500/10 border-amber-400/40' },
              { name: 'Tierra', bg: 'bg-emerald-500/10 border-emerald-400/40' },
              { name: 'Aire', bg: 'bg-cyan-500/10 border-cyan-400/40' },
              { name: 'Agua', bg: 'bg-blue-500/10 border-blue-400/40' },
            ].map((elem) => {
              const isUserElem = elem.name === userElement;
              return (
                <div
                  key={elem.name}
                  onClick={() => setActiveKnowledgeModal('element')}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer text-center flex flex-col items-center justify-center gap-2 group ${isUserElem
                    ? `${elem.bg} border-2 shadow-[0_0_20px_rgba(56,189,248,0.2)]`
                    : 'bg-black/35 border-white/10 opacity-75 hover:opacity-100'
                    }`}
                >
                  <div className="group-hover:scale-110 transition-transform">
                    <ElementIcon element={elem.name} size={42} className="border border-white/15" />
                  </div>
                  <span className="text-xs font-bold text-white uppercase tracking-wider">{elem.name}</span>
                  {isUserElem ? (
                    <span className="text-[9px] bg-cyan-400 text-black font-extrabold px-2 py-0.5 rounded-full uppercase">
                      Natal
                    </span>
                  ) : (
                    <span className="text-[9px] text-slate-400">Ver detalles</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 8. SECCIÓN DE SEGURIDAD & PRIVACIDAD ASTRAL (VERIFICACIÓN & MODO FANTASMA) ── */}
      {profileSection === 'seguridad' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="glass-panel p-5 sm:p-6 space-y-4 rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h4 className="mystic-font text-base sm:text-lg text-white font-bold">
                    Seguridad & Privacidad Astral
                  </h4>
                  <p className="text-[11px] text-gray-400">
                    Control de visibilidad en el radar y autenticidad cósmica
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {/* Card 1: Verificación de Perfil Cósmico (Estrella Azul) */}
              <div className={`p-4 rounded-2xl border transition-all ${isVerified
                ? 'bg-cyan-950/30 border-cyan-400/40 shadow-[0_0_25px_rgba(6,182,212,0.15)]'
                : 'bg-black/50 border-white/10 hover:border-purple-500/40'
                }`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        {isVerified ? (
                          <>
                            <CheckCircle2 size={16} className="fill-cyan-500 text-black" />
                            Perfil Verificado
                          </>
                        ) : (
                          <>
                            <Sparkles size={16} className="text-cyan-400" />
                            Verificación Cósmica
                          </>
                        )}
                      </span>
                      {isVerified && (
                        <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-500 text-black uppercase tracking-wider">
                          Oficial
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-300 leading-relaxed font-light">
                      {isVerified
                        ? 'Tu identidad estelar ha sido validada biométricamente. Cuentas con la Estrella Azul y prioridad cósmica en el radar.'
                        : 'Valida tu identidad con una selfie rápida. Obtén la Estrella Azul para generar máxima confianza y 3x más resonancias.'}
                    </p>
                  </div>
                </div>

                {!isVerified ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelfiePreview(null);
                      setSelfieFile(null);
                      setVerificationSuccess(false);
                      setIsVerificationModalOpen(true);
                    }}
                    className="mt-3.5 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(6,182,212,0.3)] transition active:scale-98 cursor-pointer"
                  >
                    <Camera size={15} />
                    Verificar Perfil con Selfie
                  </button>
                ) : (
                  <div className="mt-3 pt-2.5 border-t border-cyan-500/20 flex items-center justify-between text-[11px] text-cyan-300">
                    <span className="flex items-center gap-1 font-medium">
                      <Sparkles size={13} className="text-cyan-400" /> Insignia Estrella Azul Activa
                    </span>
                    <span className="text-[10px] text-gray-400 font-mono">ID: {user?.id?.slice(0, 8) || 'ZODIA-VERIFIED'}</span>
                  </div>
                )}
              </div>

              {/* Card 2: Modo Fantasma (Pausa Astral) */}
              <div className={`p-4 rounded-2xl border transition-all ${isGhostMode
                ? 'bg-purple-950/40 border-purple-500/50 shadow-[0_0_25px_rgba(168,85,247,0.2)]'
                : 'bg-black/50 border-white/10 hover:border-cyan-500/30'
                }`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <EyeOff size={16} className={isGhostMode ? 'text-purple-400' : 'text-gray-400'} />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Modo Fantasma (Pausa)
                      </span>
                    </div>
                    <p className="text-xs text-gray-300 leading-relaxed font-light">
                      {isGhostMode
                        ? 'Tu carta está oculta en el Radar de Citas y en Resonancias. Tus matches actuales pueden seguir conversando contigo.'
                        : 'Oculta temporalmente tu carta de personas nuevas en el radar sin perder tus conexiones y chats existentes.'}
                    </p>
                  </div>

                  {/* Switch Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleGhostMode}
                    disabled={isTogglingGhost}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isGhostMode ? 'bg-purple-600 shadow-[0_0_12px_rgba(168,85,247,0.5)]' : 'bg-white/20'
                      } ${isTogglingGhost ? 'opacity-50 cursor-wait' : ''}`}
                    role="switch"
                    aria-checked={isGhostMode}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${isGhostMode ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                  <span className={`font-semibold ${isGhostMode ? 'text-purple-300' : 'text-gray-400'}`}>
                    {isGhostMode ? '● Oculto del radar cósmico' : '○ Visible para nuevas resonancias'}
                  </span>
                  <span className="text-[10px] text-gray-500">Pausa reversible</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── 5. SECCIÓN DE CIERRE DE SESIÓN AL FINAL DEL PERFIL ── */}
          <div className="pt-3 pb-8 text-center">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full max-w-sm mx-auto py-3 px-6 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-400/60 text-rose-400 hover:text-rose-300 transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-widest font-bold shadow-md group cursor-pointer active:scale-98"
            >
              <LogOut size={16} className="group-hover:-translate-x-0.5 transition-transform" />
              Cerrar Sesión Cósmica
            </button>
            <p className="text-[10px] text-slate-500 font-light mt-2">
              Podrás volver a sintonizar tu cuenta con tus credenciales en cualquier momento.
            </p>
          </div>
        </div>
      )}

      {/* ── 9. SECCIÓN DE AJUSTES GLOBALES, AUDIO AMBIENTAL Y TROFEOS ── */}
      {profileSection === 'ajustes' && (
        <div className="space-y-4 animate-fadeIn pb-8">
          {/* Trofeos y Títulos */}
          <div className="glass-panel p-5 rounded-3xl space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Award size={17} className="text-amber-300" /> Trofeos & Títulos
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {[
                { id: 'founder', title: 'Fundador', desc: 'Marcha Blanca', unlocked: true },
                { id: 'verified', title: 'Verificado', desc: 'Identidad estelar', unlocked: isVerified },
                { id: 'streak3', title: 'Constancia', desc: 'Racha ≥ 3 días', unlocked: streakDays >= 3 },
                { id: 'streak7', title: 'Llama Astral', desc: 'Racha ≥ 7 días', unlocked: streakDays >= 7 },
                { id: 'plus', title: 'Zodia+', desc: 'Pase opcional', unlocked: profile?.plan_tier === 'plus' },
                { id: 'prompts', title: 'Autenticidad', desc: 'Prompts activos', unlocked: editPrompts.length > 0 }
              ].map((t) => (
                <div
                  key={t.id}
                  className={`p-3 rounded-2xl border space-y-0.5 ${
                    t.unlocked
                      ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                      : 'bg-white/[0.02] border-white/[0.06] text-slate-500 opacity-70'
                  }`}
                >
                  <span className="font-bold block text-[11px]">{t.unlocked ? '★ ' : '○ '}{t.title}</span>
                  <span className="text-[10px] block">{t.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Audio ambiental persistente & Región */}
          <div className="glass-panel p-5 rounded-3xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  {ambientEnabled ? <Volume2 size={16} className="text-cyan-300" /> : <VolumeX size={16} className="text-slate-400" />}
                  <span>Audio Ambiental 432Hz</span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Guarda tu preferencia de sonido relajante al navegar en Zodia.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !ambientEnabled;
                  setAmbientEnabled(next);
                  try { localStorage.setItem('zodia_ambient_audio_enabled', next ? '1' : '0'); } catch {}
                  if (is432HzDronePlaying() !== next) {
                    toggle432HzDrone();
                  }
                  showAppToast(next ? 'Audio 432Hz activado y guardado' : 'Audio ambiental silenciado', 'info', 2500);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shrink-0 ${
                  ambientEnabled
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-white/[0.05] border-white/10 text-slate-300'
                }`}
              >
                {ambientEnabled ? 'Activo' : 'Silencio'}
              </button>
            </div>

            <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-white">Región / Idioma</h4>
                <p className="text-[10px] text-slate-400">Formato de fechas y voz de lectura</p>
              </div>
              <select
                value={regionPref}
                onChange={(e) => {
                  const val = e.target.value;
                  setRegionPref(val);
                  try { localStorage.setItem('zodia_region_pref', val); } catch {}
                  showAppToast('Preferencia regional guardada', 'success', 2000);
                }}
                className="rounded-xl bg-black/60 border border-white/10 px-3 py-2 text-xs text-white focus:border-cyan-400 outline-none"
              >
                <option value="es-CL">Chile (es-CL)</option>
                <option value="es-AR">Argentina (es-AR)</option>
                <option value="es-MX">México (es-MX)</option>
                <option value="es-ES">España (es-ES)</option>
              </select>
            </div>

            <div className="pt-3 border-t border-white/[0.07] flex flex-wrap gap-2 text-[11px]">
              <a href="/zodia/terminos" className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-300 hover:text-cyan-200">Términos</a>
              <a href="/zodia/privacidad" className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-300 hover:text-cyan-200">Privacidad</a>
              <a href="/zodia/normas" className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-300 hover:text-cyan-200">Normas</a>
            </div>
          </div>

          {/* Pausa / Privacidad de cuenta */}
          <div className="glass-panel p-5 rounded-3xl flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-white">Pausar visibilidad en Conectar</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isGhostMode ? 'Tu cuenta está en pausa (reversible).' : 'Oculta tu tarjeta sin perder tus chats.'}
              </p>
            </div>
            <button
              type="button"
              disabled={isTogglingGhost}
              onClick={handleToggleGhostMode}
              className="px-3.5 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 text-xs font-bold text-purple-200 shrink-0 cursor-pointer"
            >
              {isGhostMode ? 'Reactivar' : 'Pausar'}
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL DE PREVISUALIZACIÓN PÚBLICA (PORTAL CENTRADO AISLADO) ── */}
      <AstralPortalModal
        isOpen={isPublicPreviewOpen}
        onClose={() => setIsPublicPreviewOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
              <Eye size={14} /> Vista Previa de tu Perfil Público
            </span>
            <button onClick={() => setIsPublicPreviewOpen(false)} className="text-gray-400 hover:text-white transition p-1 rounded-full hover:bg-white/5">
              <X size={18} />
            </button>
          </div>

          <div className="text-center">
            <div className="relative inline-block mb-3">
              <img
                src={resolveAstralImage({
                  ...profile,
                  user_image: !isPlaceholderImageUrl(avatarSrc) ? avatarSrc : profile?.user_image,
                  name: editName || user?.name || 'Sintonizador'
                }, 'avatar')}
                alt={editName}
                className="w-24 h-24 rounded-full border-2 border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.4)] object-cover bg-black mx-auto"
              />
              <ZodiacBadge sign={userSign} size="md" zoom={1.35} className="absolute -bottom-1 -right-1 border-2 border-black" />
            </div>

            <h3 className="text-2xl font-bold mystic-font text-white">{editName || user?.name}</h3>
            <p className="text-xs text-cyan-400 font-semibold mt-1">
              {userSign} • Elemento {userElement}
            </p>

            <div className="flex justify-center items-center gap-2 mt-3 text-xs">
              {editLocation && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black/50 border border-white/10 text-gray-300">
                  <MapPin size={12} className="text-cyan-400" /> {editLocation}
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold">
                <Heart size={12} /> {editIntent}
              </span>
            </div>
          </div>

          <div className="bg-black/50 p-4 rounded-2xl border border-white/10 space-y-1">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Sobre Mí</span>
            <p className="text-xs text-gray-200 leading-relaxed italic font-light">
              "{editBio}"
            </p>
          </div>

          {editPhotos.length > 0 && (
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-purple-400 uppercase tracking-widest">Fotos de Presentación</span>
              <div className="grid grid-cols-3 gap-2">
                {editPhotos.map((photo, i) => (
                  <img key={i} src={photo} alt={`Foto ${i + 1}`} className="w-full aspect-square object-cover rounded-xl border border-white/10 bg-black" />
                ))}
              </div>
            </div>
          )}

          <button
            onClick={() => setIsPublicPreviewOpen(false)}
            className="btn-mystic w-full py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider"
          >
            VOLVER A MI PERFIL
          </button>
        </div>
      </AstralPortalModal>

      {/* ── LIGHTBOX DE FOTOS (PORTAL CENTRADO AISLADO) ── */}
      <AstralPortalModal
        isOpen={Boolean(activeLightboxImg)}
        onClose={() => setActiveLightboxImg(null)}
        maxWidth="max-w-2xl"
        className="p-2 sm:p-4 bg-transparent border-none shadow-none text-center"
      >
        <div className="relative text-center">
          <button className="absolute -top-8 right-0 text-white hover:text-cyan-400 transition" onClick={() => setActiveLightboxImg(null)}>
            <X size={24} />
          </button>
          <img src={activeLightboxImg} alt="Visualización" className="max-h-[80vh] w-auto mx-auto rounded-3xl border-2 border-cyan-400 shadow-[0_0_50px_rgba(6,182,212,0.4)] object-contain" />
        </div>
      </AstralPortalModal>

      {/* ── MODAL DE CONOCIMIENTO 1: DETALLES DEL SIGNO SOLAR ── */}
      <AstralPortalModal
        isOpen={activeKnowledgeModal === 'sign'}
        onClose={() => setActiveKnowledgeModal(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <ZodiacBadge sign={userSign} size="md" zoom={1.35} />
              <div>
                <h3 className="mystic-font text-xl text-white">Signo Solar: {userSign}</h3>
                <p className="text-[10px] text-gray-400 uppercase tracking-widest">
                  Regente: <span className="text-amber-400 font-bold">{zodiacDetail.ruler}</span> • Modalidad: {zodiacDetail.modality}
                </p>
              </div>
            </div>
            <button onClick={() => setActiveKnowledgeModal(null)} className="text-gray-400 hover:text-white transition">
              <X size={20} />
            </button>
          </div>

          <div className="bg-cyan-500/10 border border-cyan-500/30 p-3.5 rounded-2xl text-center">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block mb-1">Mantra Astral</span>
            <p className="text-sm text-cyan-200 italic font-mystic">"{zodiacDetail.mantra}"</p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
              <Heart size={14} className="fill-purple-400/30" /> En las Citas y las Relaciones
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {zodiacDetail.loveDescription}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
              <Zap size={14} /> Personalidad & Frecuencia
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {zodiacDetail.personality}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck size={14} /> Parejas & Signos Compatibles
            </h4>
            <div className="flex flex-wrap gap-2">
              {zodiacDetail.idealMatches.map(match => (
                <span key={match} className="px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full text-amber-300 text-xs font-bold flex items-center gap-1">
                  <ZodiacBadge sign={match} size="xs" zoom={1.3} /> {match}
                </span>
              ))}
            </div>
          </div>

          <button
            onClick={() => setActiveKnowledgeModal(null)}
            className="btn-mystic w-full py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider mt-2"
          >
            ENTENDIDO
          </button>
        </div>
      </AstralPortalModal>

      {/* ── MODAL DE CONOCIMIENTO 2: DETALLES DEL CAMINO DE VIDA ── */}
      <AstralPortalModal
        isOpen={activeKnowledgeModal === 'lifepath'}
        onClose={() => setActiveKnowledgeModal(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <span className="mystic-font text-4xl text-amber-400 font-bold">{lifePath}</span>
              <div>
                <h3 className="mystic-font text-xl text-white">Camino {lifePath}: {lifePathDetail.title}</h3>
                <p className="text-[10px] text-purple-300 uppercase tracking-widest font-semibold">
                  Arcano Asociado: {lifePathDetail.archetype}
                </p>
              </div>
            </div>
            <button onClick={() => setActiveKnowledgeModal(null)} className="text-gray-400 hover:text-white transition">
              <X size={20} />
            </button>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Star size={14} /> Misión de Vida & Propósito
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {lifePathDetail.mission}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
              <Heart size={14} className="fill-purple-400/30" /> Tu Frecuencia en las Citas & el Amor
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {lifePathDetail.loveStyle}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
              <Shield size={14} /> Desafío de Crecimiento Kármico
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {lifePathDetail.challenge}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck size={14} /> Números de Vida Compatibles
            </h4>
            <div className="flex flex-wrap gap-2">
              {lifePathDetail.compatiblePaths.map(num => (
                <span key={num} className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full text-emerald-300 text-xs font-bold">
                  Camino {num}
                </span>
              ))}
            </div>
          </div>

          <button
            onClick={() => setActiveKnowledgeModal(null)}
            className="btn-mystic w-full py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider mt-2"
          >
            ENTENDIDO
          </button>
        </div>
      </AstralPortalModal>

      {/* ── MODAL DE CONOCIMIENTO 3: DETALLES DEL ELEMENTO ── */}
      <AstralPortalModal
        isOpen={activeKnowledgeModal === 'element'}
        onClose={() => setActiveKnowledgeModal(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/20 rounded-full border border-emerald-500/40">
                <Mountain className="text-emerald-400" size={24} />
              </div>
              <div>
                <h3 className="mystic-font text-xl text-white">Elemento Natal: {userElement}</h3>
                <p className="text-[10px] text-emerald-300 uppercase tracking-widest font-semibold">
                  {ELEMENT_DETAILS[userElement]?.title}
                </p>
              </div>
            </div>
            <button onClick={() => setActiveKnowledgeModal(null)} className="text-gray-400 hover:text-white transition">
              <X size={20} />
            </button>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Vibración & Esencia</h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {ELEMENT_DETAILS[userElement]?.traits}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Heart size={14} className="fill-amber-400/30" /> Comportamiento en Citas y Pareja
            </h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {ELEMENT_DETAILS[userElement]?.loveStyle}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Complementos Elementales</h4>
            <p className="text-xs text-gray-300 leading-relaxed bg-black/50 p-3.5 rounded-2xl border border-white/10 font-light">
              {ELEMENT_DETAILS[userElement]?.complement}
            </p>
          </div>

          <button
            onClick={() => setActiveKnowledgeModal(null)}
            className="btn-mystic w-full py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider mt-2"
          >
            ENTENDIDO
          </button>
        </div>
      </AstralPortalModal>

      {/* ── MODAL INTERACTIVO DE EDICIÓN DE PERFIL (PORTAL CENTRADO AISLADO) ── */}
      <AstralPortalModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        maxWidth="max-w-lg"
        closeOnBackdropClick={false}
      >
        <div className="space-y-5">
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <h3 className="mystic-font text-xl text-white flex items-center gap-2">
              <Edit3 className="text-cyan-400" size={20} /> Editar Perfil Social
            </h3>
            <button
              onClick={() => setIsEditModalOpen(false)}
              className="text-gray-400 hover:text-white transition p-1 rounded-full hover:bg-white/5"
            >
              <X size={20} />
            </button>
          </div>

          {saveSuccessMsg && (
            <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs p-3 rounded-xl flex items-center justify-center gap-2 animate-bounce">
              <Check size={16} /> {saveSuccessMsg}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            {/* Campo para cambiar Fecha de Nacimiento con Advertencia */}
            <div className="space-y-2 p-4 rounded-2xl bg-amber-500/[0.07] border border-amber-500/30">
              <div className="flex items-center justify-between">
                <label className="block text-[10px] font-bold text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
                  <Calendar size={13} className="text-amber-400" /> Fecha de Nacimiento
                </label>
                <span className="text-[9px] text-amber-300 font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40">
                  Identidad Cósmica
                </span>
              </div>

              <input
                type="date"
                required
                value={editDob}
                onChange={(e) => setEditDob(e.target.value)}
                max={new Date().toISOString().split('T')[0]}
                className="w-full bg-black/70 border border-amber-500/30 focus:border-amber-400 focus:ring-1 focus:ring-amber-400 rounded-xl px-4 py-2.5 text-white outline-none text-sm cursor-pointer"
              />

              {/* Advertencia destacada */}
              <div className="flex items-start gap-2 pt-1 text-[11px] text-amber-200/90 leading-relaxed">
                <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-amber-300">Aviso importante:</strong> Zodia utiliza tu fecha de nacimiento para calcular tu Signo Solar, Elemento, Arquetipo y la compatibilidad cósmica en Citas. Modificarla recalculará toda tu carta y tus afinidades astrales.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1 tracking-widest">
                Nombre o Alias
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-cyan-400 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1 tracking-widest">
                Ubicación (Ciudad, País)
              </label>
              <input
                type="text"
                list="zodia-cities-list"
                placeholder="Ej: Santiago, Chile"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-cyan-400 outline-none text-sm"
              />
              <datalist id="zodia-cities-list">
                <option value="Santiago, Chile" />
                <option value="Valparaíso, Chile" />
                <option value="Viña del Mar, Chile" />
                <option value="Concepción, Chile" />
                <option value="La Serena, Chile" />
                <option value="Antofagasta, Chile" />
                <option value="Temuco, Chile" />
                <option value="Puerto Montt, Chile" />
                <option value="Rancagua, Chile" />
                <option value="Talca, Chile" />
                <option value="Iquique, Chile" />
                <option value="Buenos Aires, Argentina" />
                <option value="Ciudad de México, México" />
                <option value="Madrid, España" />
                <option value="Bogotá, Colombia" />
                <option value="Lima, Perú" />
              </datalist>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1.5 tracking-widest">
                  Me identifico como (privado)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'mujer', label: 'Mujer' },
                    { id: 'hombre', label: 'Hombre' },
                    { id: 'no_binario', label: 'No binario' },
                    { id: 'fluido', label: 'Fluido' },
                    { id: 'otro', label: 'Otro' },
                    { id: 'prefiero_no', label: 'Omitir' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditGender(editGender === opt.id ? '' : opt.id)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${editGender === opt.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1.5 tracking-widest">
                  En Citas quiero ver
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'mujeres', label: 'Mujeres' },
                    { id: 'hombres', label: 'Hombres' },
                    { id: 'todos', label: 'Todos' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditSeeking(opt.id)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${editSeeking === opt.id
                        ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                        : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1 tracking-widest">
                ¿Qué buscas en Zodia?
              </label>
              <select
                value={editIntent}
                onChange={(e) => setEditIntent(e.target.value)}
                className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white focus:border-cyan-400 outline-none text-sm"
              >
                <option value="Citas y Pareja">💖 Citas y Pareja</option>
                <option value="Amistad & Conexiones">🤝 Amistad & Conexiones</option>
                <option value="Conexiones Astrales">🔮 Lecturas y Espiritualidad</option>
                <option value="Explorando el Universo">🌟 Explorando el Universo</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-cyan-400 uppercase mb-1 tracking-widest">
                Sobre Mí (Descripción)
              </label>
              <textarea
                rows={4}
                placeholder="Escribe sobre tus gustos, pasiones y lo que esperas encontrar..."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full bg-black/60 border border-white/10 rounded-xl p-3 text-white focus:border-cyan-400 outline-none text-sm placeholder:text-gray-600 resize-none"
              />
            </div>

            {/* Prompts Astrales (hasta 3 respuestas tipo Hinge) */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[10px] font-bold text-cyan-400 uppercase tracking-widest">
                  Prompts Astrales ({editPrompts.length}/3)
                </label>
                {editPrompts.length < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      const usedIds = new Set(editPrompts.map((p) => p.id));
                      const nextPrompt = ASTRAL_PROMPTS_CATALOG.find((p) => !usedIds.has(p.id)) || ASTRAL_PROMPTS_CATALOG[0];
                      setEditPrompts((prev) => [...prev, { id: nextPrompt.id, question: nextPrompt.question, answer: '' }]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 transition cursor-pointer"
                  >
                    <Plus size={12} /> Añadir
                  </button>
                )}
              </div>

              {editPrompts.length === 0 ? (
                <p className="text-[11px] text-gray-400 leading-relaxed">
                  Agrega hasta 3 frases cortas para que tus matches tengan un pretexto divertido para escribirte.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {editPrompts.map((item, idx) => (
                    <div key={`${item.id}_${idx}`} className="p-3 rounded-2xl bg-black/45 border border-white/10 space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={item.id}
                          onChange={(e) => {
                            const chosen = ASTRAL_PROMPTS_CATALOG.find((p) => p.id === e.target.value);
                            if (!chosen) return;
                            setEditPrompts((prev) => prev.map((p, i) => i === idx ? { ...p, id: chosen.id, question: chosen.question } : p));
                          }}
                          className="flex-1 bg-[#0b1020] border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px] text-cyan-200 outline-none focus:border-cyan-400"
                        >
                          {ASTRAL_PROMPTS_CATALOG.map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.question}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setEditPrompts((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Quitar prompt"
                          className="w-8 h-8 rounded-lg bg-white/5 hover:bg-rose-500/20 text-gray-400 hover:text-rose-300 flex items-center justify-center shrink-0 transition cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={180}
                        value={item.answer}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditPrompts((prev) => prev.map((p, i) => i === idx ? { ...p, answer: val } : p));
                        }}
                        placeholder="Tu respuesta breve y auténtica..."
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-gray-600 outline-none focus:border-cyan-400"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Disponibilidad para Cita a Ciegas v2 (opt-in explícito) */}
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-purple-950/25 border border-purple-400/25 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={editBlindOptIn}
                onChange={(e) => setEditBlindOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-purple-500 shrink-0"
              />
              <span className="text-xs leading-snug">
                <strong className="block text-purple-100">Disponible para Cita a Ciegas Astral</strong>
                <span className="text-[11px] text-gray-400">Tu nombre y foto permanecen ocultos hasta que ambos pulsen Revelar.</span>
              </span>
            </label>

            {/* Selector de Pasiones e Intereses */}
            <div className="space-y-3 pt-1">
              <label className="block text-[10px] font-bold text-purple-400 uppercase tracking-widest">
                Tus Pasiones e Intereses ({editInterests.length} seleccionados)
              </label>
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {CATEGORIZED_INTERESTS.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <span className="text-[10px] text-cyan-300 font-semibold uppercase tracking-wider block">
                      {cat.icon} {cat.category}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.tags.map((tag) => {
                        const isSelected = editInterests.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              setEditInterests(prev =>
                                isSelected ? prev.filter(t => t !== tag) : [...prev, tag]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${isSelected
                              ? 'bg-cyan-500/25 border-cyan-400 text-white'
                              : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                              }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="flex-1 py-3 rounded-xl border border-white/15 text-xs text-gray-300 font-bold uppercase tracking-wider hover:bg-white/5 transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn-mystic flex-1 py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg"
              >
                {isSaving ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}
              </button>
            </div>
          </form>
        </div>
      </AstralPortalModal>

      {/* Modal de Recorte Interactivo de Fotos (Estándar 3:4 / 1:1) */}
      <MediaCropperModal
        isOpen={cropperState.isOpen}
        imageFile={cropperState.file}
        initialAspect={cropperState.initialAspect}
        isAvatar={cropperState.isAvatar}
        onCropComplete={handleCropComplete}
        onClose={() => setCropperState(prev => ({ ...prev, isOpen: false, file: null }))}
      />

      {/* Modal de Recorte y Selección de Rango de Video (5s) */}
      <VideoCropperModal
        isOpen={videoCropperState.isOpen}
        videoFile={videoCropperState.file}
        onVideoComplete={handleVideoCropComplete}
        onClose={() => setVideoCropperState({ isOpen: false, file: null })}
      />

      {/* Modal de Mandala Astral & Carta Natal en Pantalla Completa */}
      {isMandalaOpen && (
        <ViewportPortal>
          <div className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/90 backdrop-blur-2xl flex flex-col p-3 sm:p-6 overflow-y-auto animate-fadeIn">
            <div className="max-w-2xl w-full mx-auto flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
                  <Compass size={16} />
                </div>
                <div>
                  <h3 className="mystic-font text-sm sm:text-base font-bold text-white">
                    Mandala Astral Natal
                  </h3>
                  <p className="text-[10px] text-slate-400 font-light">
                    Rueda cósmica personalizada • {userSign}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMandalaOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-w-2xl w-full mx-auto py-4 my-auto">
              <MandalaAstral profile={profile} />
            </div>
          </div>
        </ViewportPortal>
      )}
      {/* Modal de Verificación Cósmica con Selfie */}
      {isVerificationModalOpen && (
        <ViewportPortal>
          <div className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/85 backdrop-blur-2xl flex items-center justify-center p-4 animate-fadeIn">
            <div className="w-full max-w-md bg-gradient-to-b from-slate-900 via-black to-[#0b0816] border border-cyan-500/40 rounded-3xl p-6 shadow-[0_0_50px_rgba(6,182,212,0.25)] relative overflow-hidden">

              {/* Botón Cerrar */}
              <button
                type="button"
                onClick={() => {
                  if (!isVerifying) setIsVerificationModalOpen(false);
                }}
                disabled={isVerifying}
                className="absolute top-4 right-4 p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={20} />
              </button>

              {/* Encabezado */}
              <div className="text-center mb-5">
                <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-black shadow-[0_0_20px_rgba(6,182,212,0.4)]">
                  <CheckCircle2 size={26} />
                </div>
                <h3 className="mystic-font text-xl font-bold text-white">
                  Verificación Estelar de Identidad
                </h3>
                <p className="text-xs text-gray-300 font-light mt-1 max-w-xs mx-auto">
                  Tómate una selfie mirando de frente para validar tu identidad astral y obtener la insignia oficial de Estrella Azul.
                </p>
              </div>

              {/* Vista previa o captura de selfie */}
              <div className="relative aspect-[3/4] max-h-72 mx-auto rounded-2xl overflow-hidden border-2 border-dashed border-cyan-500/40 bg-black/60 flex items-center justify-center mb-5 group">
                {selfiePreview ? (
                  <>
                    <img
                      src={selfiePreview}
                      alt="Selfie de verificación"
                      className="w-full h-full object-cover"
                    />
                    {/* Animación de escaneo biométrico láser */}
                    {isVerifying && (
                      <div className="absolute inset-0 bg-cyan-500/10 pointer-events-none">
                        <div className="w-full h-1 bg-cyan-400 shadow-[0_0_15px_#22d3ee] animate-[bounce_2s_infinite]" />
                        <div className="absolute inset-0 border-2 border-cyan-400/50 animate-pulse" />
                      </div>
                    )}
                    {!isVerifying && !verificationSuccess && (
                      <label className="absolute bottom-3 right-3 py-1.5 px-3 rounded-xl bg-black/80 hover:bg-black text-cyan-300 text-xs font-bold border border-cyan-400/40 flex items-center gap-1.5 cursor-pointer shadow-lg backdrop-blur-md">
                        <Camera size={13} />
                        <span>Cambiar</span>
                        <input type="file" accept="image/*" capture="user" hidden onChange={handleSelfieSelect} />
                      </label>
                    )}
                  </>
                ) : (
                  <label className="flex flex-col items-center justify-center cursor-pointer p-6 text-center text-cyan-300 gap-2 hover:opacity-90 transition">
                    <div className="p-4 rounded-full bg-cyan-500/10 border border-cyan-500/30 group-hover:scale-110 transition-transform">
                      <Camera size={30} className="text-cyan-400" />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-wider text-white">
                      Tomar o Elegir Selfie
                    </span>
                    <span className="text-[10px] text-gray-400 font-light">
                      Asegúrate de tener buena luz y el rostro despejado
                    </span>
                    <input type="file" accept="image/*" capture="user" hidden onChange={handleSelfieSelect} />
                  </label>
                )}
              </div>

              {/* Mensajes de progreso de verificación */}
              {isVerifying && (
                <div className="space-y-2 mb-5 p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-cyan-300">
                    <Loader2 size={16} className="animate-spin text-cyan-400" />
                    {verificationStep === 1 && 'Escaneando geometría facial...'}
                    {verificationStep === 2 && `Sintonizando con tu carta (${userSign})...`}
                    {verificationStep === 3 && 'Validando certificado estelar de autenticidad...'}
                  </div>
                  <div className="w-full bg-black/60 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-cyan-400 h-full transition-all duration-700"
                      style={{ width: `${(verificationStep / 3) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Éxito de verificación */}
              {verificationSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-center space-y-2 mb-5">
                  <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
                    <Check size={22} />
                  </div>
                  <h4 className="mystic-font text-base font-bold text-white">
                    ¡Identidad Cósmica Verificada!
                  </h4>
                  <p className="text-xs text-gray-300">
                    Ahora luces la insignia oficial de Estrella Azul en tu perfil y resonancias.
                  </p>
                </div>
              )}

              {/* Botones de acción */}
              <div className="flex items-center gap-3">
                {verificationSuccess ? (
                  <button
                    type="button"
                    onClick={() => setIsVerificationModalOpen(false)}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black font-bold text-xs uppercase tracking-wider shadow-lg cursor-pointer"
                  >
                    Continuar
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsVerificationModalOpen(false)}
                      disabled={isVerifying}
                      className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 font-semibold text-xs transition"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleStartVerification}
                      disabled={!selfiePreview || isVerifying}
                      className={`flex-1 py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer ${!selfiePreview || isVerifying
                        ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                        : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black shadow-[0_0_20px_rgba(6,182,212,0.4)] active:scale-98'
                        }`}
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Validando...
                        </>
                      ) : (
                        <>
                          <Sparkles size={16} />
                          Validar Perfil
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>

            </div>
          </div>
        </ViewportPortal>
      )}

      {/* ── MODAL PASAPORTE CÓSMICO (STORIES 9:16) ── */}
      <CosmicPassportModal
        isOpen={isPassportModalOpen}
        onClose={() => setIsPassportModalOpen(false)}
        profile={profile}
        user={user}
      />

      {/* ── MODAL DE SOPORTE & TICKETS ── */}
      <SupportTicketModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
      />
    </div>
  );
};
