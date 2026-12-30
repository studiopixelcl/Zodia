"use client";
import React, { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { apiFetch } from '../../lib/api';
import { TERMS_VERSION } from '../../lib/site-config';
import { CATEGORIZED_INTERESTS } from '../../lib/dating';
import { calculateAstralProfile } from '../../lib/astrology';
import { compressImage } from '../../lib/media-processor';
import { getAstralAvatarDataUri, isPlaceholderImageUrl, extractRealPhotos } from '../../lib/astral-avatar';
import { ZodiacBadge } from '../../components/astral/ZodiacBadge';
import { MediaCropperModal } from '../../components/ui/MediaCropperModal';
import {
  Sparkles, Camera, MapPin, Heart, ArrowRight, ArrowLeft,
  Check, Calendar, User, Compass, MessageCircle, AlertCircle, Loader2
} from 'lucide-react';

const STEPS = [
  { id: 'intro', label: 'Bienvenida' },
  { id: 'essence', label: 'Esencia' },
  { id: 'photo', label: 'Foto' },
  { id: 'identity', label: 'Sintonía' },
  { id: 'interests', label: 'Pasiones' }
];

export default function WelcomePage() {
  const { data: session, status } = useSession();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Control del flujo por turnos
  const [stepIndex, setStepIndex] = useState(0);
  const [stepError, setStepError] = useState('');

  // Campos de configuración
  const [dob, setDob] = useState('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [intent, setIntent] = useState('Citas y Pareja');
  const [gender, setGender] = useState('');
  const [seeking, setSeeking] = useState('todos');
  const [bio, setBio] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState(null);
  const [cropFile, setCropFile] = useState(null);
  const [selectedInterests, setSelectedInterests] = useState([]);

  // Cargar perfil al iniciar
  useEffect(() => {
    let activeUser = session?.user;
    if (!activeUser && typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('zodia_session');
        if (stored) activeUser = JSON.parse(stored);
      } catch {}
    }

    if (status === 'unauthenticated' && !activeUser) {
      window.location.href = '/zodia';
      return;
    }

    if (!activeUser && status !== 'authenticated') return;

    const loadProfile = async () => {
      try {
        const res = await apiFetch('/api/profile');
        const data = await res.json();
        if (data.exists && data.profile) {
          setProfile(data.profile);
          if (data.profile.birth_date && data.profile.birth_date.length >= 8) {
            setDob(data.profile.birth_date);
          }
          setName(data.profile.user_name || activeUser?.name || '');
          if (data.profile.location) setLocation(data.profile.location);
          if (data.profile.intent) setIntent(data.profile.intent);
          if (data.profile.gender) setGender(data.profile.gender);
          if (data.profile.seeking) setSeeking(data.profile.seeking);
          if (data.profile.bio) setBio(data.profile.bio);
          if (data.profile.accepted_terms_at) setAcceptedTerms(true);

          const realPhotos = extractRealPhotos(data.profile.photos, data.profile.user_image || activeUser?.image);
          if (realPhotos.length > 0) {
            setAvatarSrc(realPhotos[0]);
          }

          if (data.profile.interests) {
            try {
              const parsed = typeof data.profile.interests === 'string'
                ? JSON.parse(data.profile.interests)
                : data.profile.interests;
              if (Array.isArray(parsed) && parsed.length > 0) setSelectedInterests(parsed);
            } catch {}
          }
        } else if (activeUser) {
          if (activeUser.dob && activeUser.dob.length >= 8 && activeUser.dob !== 'registered') {
            setDob(activeUser.dob);
          }
          setName(activeUser.name || '');
          if (activeUser.image && !isPlaceholderImageUrl(activeUser.image)) {
            setAvatarSrc(activeUser.image);
          }
        }
      } catch (err) {
        console.error('Error cargando perfil:', err);
        if (activeUser) {
          setName(activeUser.name || '');
          if (activeUser.image && !isPlaceholderImageUrl(activeUser.image)) {
            setAvatarSrc(activeUser.image);
          }
        }
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [status, session]);

  // Abrir recortador centrado en pantalla al elegir foto desde el dispositivo
  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setStepError('');

    if (!file.type.startsWith('image/')) {
      setStepError('Por favor selecciona una imagen válida desde tu dispositivo.');
      return;
    }

    setCropFile(file);
  };

  // Subir foto recortada a Cloudflare R2 y persistirla de inmediato en D1
  const handleAvatarCropped = async (croppedFile) => {
    setCropFile(null);
    setIsUploadingPhoto(true);
    setStepError('');
    try {
      const formData = new FormData();
      formData.append('file', croppedFile);
      formData.append('type', 'photo');

      const uploadRes = await apiFetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (uploadRes.ok && uploadData?.url) {
        const uploadedUrl = uploadData.url;
        setAvatarSrc(uploadedUrl);

        // Guardar inmediatamente en el perfil D1 y en caché local para que nunca se pierda
        await apiFetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: uploadedUrl })
        }).catch(() => {});

        if (typeof window !== 'undefined') {
          try {
            const rawStored = localStorage.getItem('zodia_session') || sessionStorage.getItem('zodia_session');
            const parsed = rawStored ? JSON.parse(rawStored) : { ...(session?.user || {}) };
            parsed.image = uploadedUrl;
            localStorage.setItem('zodia_session', JSON.stringify(parsed));
            sessionStorage.setItem('zodia_session', JSON.stringify(parsed));
          } catch {}
        }
      } else {
        setStepError(uploadData?.error || 'No se pudo subir tu foto, pero puedes intentarlo más tarde desde tu Perfil.');
      }
    } catch {
      setStepError('No pudimos procesar la imagen. Puedes configurarla más tarde desde tu Perfil.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Alternar etiqueta de interés
  const toggleInterest = (tag) => {
    setStepError('');
    setSelectedInterests(prev => {
      if (prev.includes(tag)) {
        return prev.filter(t => t !== tag);
      }
      if (prev.length >= 12) {
        setStepError('Puedes elegir hasta 12 intereses para mantener tu perfil enfocado.');
        return prev;
      }
      return [...prev, tag];
    });
  };

  // Guardar y entrar a Zodia
  const handleFinish = async (skipOptionalFields = false) => {
    if (!dob || !name.trim()) {
      setStepIndex(1);
      setStepError('Tu nombre y fecha de nacimiento son necesarios para calcular tu carta astral.');
      return;
    }
    if (!acceptedTerms) {
      setStepError('Debes aceptar los Términos de Uso, Política de Privacidad y Normas de Comunidad para entrar.');
      return;
    }

    setIsSaving(true);
    setStepError('');

    try {
      const safeImage = (avatarSrc && !avatarSrc.startsWith('blob:') && !isPlaceholderImageUrl(avatarSrc))
        ? avatarSrc
        : null;

      const profileRes = await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dob,
          name: name.trim() || session?.user?.name || 'Sintonizador',
          location: skipOptionalFields ? location.trim() : location.trim(),
          city: location.split(',')[0].trim(),
          gender,
          seeking,
          intent,
          bio: bio.trim(),
          acceptedTerms: true,
          termsVersion: TERMS_VERSION,
          image: safeImage,
          photos: safeImage ? [safeImage] : undefined,
          interests: selectedInterests
        })
      });
      const savedData = await profileRes.json().catch(() => null);

      if (typeof window !== 'undefined') {
        try {
          const rawStored = localStorage.getItem('zodia_session') || sessionStorage.getItem('zodia_session');
          const parsed = rawStored ? JSON.parse(rawStored) : { ...(session?.user || {}) };
          parsed.id = savedData?.profile?.user_id || parsed.id;
          parsed.name = name.trim() || parsed.name || 'Sintonizador';
          parsed.dob = dob;
          if (safeImage) {
            parsed.image = safeImage;
          } else if (savedData?.profile?.user_image) {
            parsed.image = savedData.profile.user_image;
          }
          localStorage.setItem('zodia_session', JSON.stringify(parsed));
          sessionStorage.setItem('zodia_session', JSON.stringify(parsed));
          localStorage.removeItem('zodia_onboarding');
        } catch {}
      }

      window.location.href = '/zodia/dashboard';
    } catch (err) {
      console.error('Error al guardar el perfil:', err);
      if (typeof window !== 'undefined') {
        try { localStorage.removeItem('zodia_onboarding'); } catch {}
      }
      window.location.href = '/zodia/dashboard';
    } finally {
      setIsSaving(false);
    }
  };

  // Avanzar al siguiente paso con validación solo en los campos obligatorios
  const handleNext = () => {
    setStepError('');

    if (stepIndex === 1) {
      if (!name.trim()) {
        setStepError('Escribe tu nombre o alias para presentarte en Zodia.');
        return;
      }
      if (!dob) {
        setStepError('Selecciona tu fecha de nacimiento para calcular tu Signo Solar y Camino de Vida.');
        return;
      }
    }

    if (stepIndex < STEPS.length - 1) {
      setStepIndex(prev => prev + 1);
    } else {
      handleFinish();
    }
  };

  const handlePrev = () => {
    setStepError('');
    if (stepIndex > 0) {
      setStepIndex(prev => prev - 1);
    }
  };

  const handleSkipStep = () => {
    setStepError('');
    if (stepIndex < STEPS.length - 1) {
      setStepIndex(prev => prev + 1);
    } else {
      handleFinish(true);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#050505] flex flex-col items-center justify-center p-6 text-white text-center">
        <div className="w-12 h-12 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mb-4" />
        <h2 className="mystic-font text-xl text-cyan-300">Sincronizando con el Cosmos...</h2>
        <p className="text-xs text-gray-400 mt-2">Preparando tu bienvenida</p>
      </div>
    );
  }

  // Cálculo en vivo del perfil astral según la fecha de nacimiento ingresada
  let dynamicAstral = null;
  if (dob) {
    try {
      dynamicAstral = calculateAstralProfile(dob);
    } catch {}
  }

  const userSign = dynamicAstral?.sign || profile?.sign || 'Cosmos';
  const userElement = dynamicAstral?.element || profile?.element || 'Éter';
  const lifePath = dynamicAstral?.lifePath || profile?.life_path_number || null;
  const archetype = dynamicAstral?.archetype || profile?.archetype || null;

  const nativeAvatarFallback = getAstralAvatarDataUri({
    name: name || 'Zodia',
    sign: userSign,
    element: userElement,
    variant: 'avatar'
  });

  const currentStep = STEPS[stepIndex];
  const isOptionalStep = stepIndex >= 2;
  const progressPct = Math.round(((stepIndex + 1) / STEPS.length) * 100);

  return (
    <div className="min-h-[100dvh] w-full bg-[#050505] text-white flex flex-col justify-between relative overflow-x-hidden selection:bg-cyan-500 selection:text-black">
      {/* Luces ambientales cósmicas */}
      <div className="fixed top-0 left-1/4 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="fixed bottom-10 right-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* ── BARRA SUPERIOR DE PROGRESO SUTIL ── */}
      <header className="w-full max-w-xl mx-auto px-4 pt-5 pb-2 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-gray-400 mb-2">
          <span className="font-mono uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
            <Sparkles size={12} className="text-amber-400" /> Zodia
          </span>
          <span className="font-mono">
            Paso {stepIndex + 1} de {STEPS.length} • {currentStep.label}
          </span>
        </div>
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-500 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* ── CONTENIDO DEL PASO ACTUAL (CENTRADO Y DIGERIBLE) ── */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-4 flex flex-col justify-center">
        <div key={currentStep.id} className="animate-fadeIn space-y-5">

          {/* ══ PASO 0: BIENVENIDA E INTRODUCCIÓN ══ */}
          {stepIndex === 0 && (
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-[#0b1022] to-black/95 space-y-6 text-center shadow-[0_0_40px_rgba(6,182,212,0.12)]">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold uppercase tracking-widest">
                <Sparkles size={13} className="text-amber-400" /> Bienvenido/a a Zodia
              </div>

              <div className="space-y-2.5">
                <h1 className="text-2xl sm:text-4xl font-extrabold mystic-font text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-100 to-purple-200 leading-tight">
                  Conexiones reales guiadas por tu energía astral
                </h1>
                <p className="text-xs sm:text-sm text-gray-300 leading-relaxed font-light max-w-md mx-auto">
                  En menos de un minuto crearemos tu perfil cósmico. Solo te pediremos lo esencial y podrás completar el resto cuando quieras.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-left pt-1">
                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 shrink-0">
                    <Compass size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">1. Tu Espejo Astral</h3>
                    <p className="text-[11px] text-gray-400 font-light mt-0.5">
                      Calculamos tu Signo Solar, Elemento y Camino de Vida con tu fecha de nacimiento.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="p-2 rounded-xl bg-pink-500/15 text-pink-300 shrink-0">
                    <Heart size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">2. Citas & Sinastría Real</h3>
                    <p className="text-[11px] text-gray-400 font-light mt-0.5">
                      Descubre personas reales ordenadas por compatibilidad astral y gustos compartidos.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="p-2 rounded-xl bg-purple-500/15 text-purple-300 shrink-0">
                    <MessageCircle size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">3. Muro, Historias & Vínculos</h3>
                    <p className="text-[11px] text-gray-400 font-light mt-0.5">
                      Comparte momentos, consulta el Oráculo y conversa con tus matches en privado.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══ PASO 1: ESENCIA CÓSMICA (OBLIGATORIO: NOMBRE + FECHA) ══ */}
          {stepIndex === 1 && (
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-sky-400/35 bg-gradient-to-b from-[#0b1220] to-black/95 space-y-5 shadow-[0_0_40px_rgba(56,189,248,0.12)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="mystic-font text-xl sm:text-2xl text-white">Tu Esencia Cósmica</h2>
                  <p className="text-xs text-gray-400 mt-0.5 font-light">
                    Solo estos dos datos son obligatorios para activar tu carta natal.
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/40 shrink-0">
                  Obligatorio
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <User size={13} /> ¿Cómo quieres que te llamen?
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setStepError(''); }}
                    placeholder="Tu nombre o alias"
                    className="w-full bg-black/70 border border-white/15 focus:border-cyan-400 rounded-2xl px-4 py-3.5 text-sm text-white placeholder:text-gray-500 outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-sky-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Calendar size={13} /> Fecha de nacimiento
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => { setDob(e.target.value); setStepError(''); }}
                    max={new Date().toISOString().split('T')[0]}
                    className="w-full bg-black/70 border border-sky-500/40 focus:border-sky-400 rounded-2xl px-4 py-3.5 text-sm text-white outline-none transition cursor-pointer"
                  />
                </div>
              </div>

              {/* Revelación en vivo al elegir fecha */}
              {dynamicAstral ? (
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 animate-fadeIn">
                  <div className="flex items-center gap-2.5">
                    <ZodiacBadge sign={userSign} size="sm" />
                    <div>
                      <span className="text-[10px] text-cyan-400 uppercase font-bold block">Signo Solar</span>
                      <span className="text-sm font-bold text-white">{userSign}</span>
                      <span className="text-[11px] text-gray-400 block">{userElement}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 border-l border-white/10 pl-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <span className="mystic-font text-lg text-amber-300 font-extrabold">{lifePath}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] text-amber-400 uppercase font-bold block">Camino</span>
                      <span className="text-sm font-bold text-white block">#{lifePath}</span>
                      <span className="text-[10px] text-gray-400 block truncate">{archetype}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 text-[11px] text-gray-400 text-center">
                  Al ingresar tu fecha, revelaremos tu Signo y Camino de Vida aquí.
                </div>
              )}
            </div>
          )}

          {/* ══ PASO 2: FOTO DE PRESENTACIÓN (OPCIONAL) ══ */}
          {stepIndex === 2 && (
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-white/15 bg-gradient-to-b from-[#0a0d18] to-black/95 space-y-6 text-center">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-white/10 text-gray-300 border border-white/15">
                  Opcional
                </span>
                <h2 className="mystic-font text-xl sm:text-2xl text-white pt-1">Tu Foto de Presentación</h2>
                <p className="text-xs text-gray-400 font-light max-w-xs mx-auto">
                  Subir una foto real ayuda a conectar más rápido en Citas. Si prefieres, puedes hacerlo luego desde tu Perfil.
                </p>
              </div>

              <div className="flex flex-col items-center justify-center py-2">
                <label className="relative block cursor-pointer group">
                  <input type="file" accept="image/*" hidden onChange={handleAvatarChange} disabled={isUploadingPhoto} />

                  <div className="p-1 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-amber-300 shadow-[0_0_30px_rgba(6,182,212,0.3)] group-hover:scale-105 transition-transform duration-300">
                    <img
                      src={avatarSrc || nativeAvatarFallback}
                      alt="Tu foto"
                      className="w-32 h-32 sm:w-36 sm:h-36 rounded-full border-4 border-black object-cover bg-black"
                    />
                    <div className="absolute bottom-1 right-1 p-2.5 rounded-full bg-black/90 border border-cyan-400/60 text-cyan-300 shadow-lg group-hover:bg-cyan-500 group-hover:text-black transition-colors">
                      {isUploadingPhoto ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                    </div>
                  </div>
                </label>

                <span className="text-xs text-cyan-300 font-semibold mt-4">
                  {isUploadingPhoto
                    ? 'Optimizando y guardando tu imagen...'
                    : avatarSrc
                      ? '✓ Foto lista • Toca para cambiarla'
                      : 'Toca el círculo para elegir una foto de tu dispositivo'}
                </span>
              </div>
            </div>
          )}

          {/* ══ PASO 3: INTENCIÓN, CIUDAD Y BIO (OPCIONAL) ══ */}
          {stepIndex === 3 && (
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-white/15 bg-gradient-to-b from-[#0a0d18] to-black/95 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="mystic-font text-xl sm:text-2xl text-white">¿Qué buscas en Zodia?</h2>
                  <p className="text-xs text-gray-400 mt-0.5 font-light">
                    Personaliza tu sintonía. Todo en este paso es opcional.
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-white/10 text-gray-300 border border-white/15 shrink-0">
                  Opcional
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Citas y Pareja', desc: 'Romance y conexión' },
                  { label: 'Conexión Casual', desc: 'Conocer y fluir' },
                  { label: 'Amistad Cósmica', desc: 'Charlas y complicidad' }
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setIntent(opt.label)}
                    className={`p-3 rounded-2xl text-left transition-all border ${
                      intent === opt.label
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_15px_rgba(6,182,212,0.2)]'
                        : 'bg-black/40 border-white/10 text-gray-400 hover:text-white hover:border-white/20'
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5">
                    Me identifico como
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
                        onClick={() => setGender(gender === opt.id ? '' : opt.id)}
                        className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition ${
                          gender === opt.id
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
                  <label className="block text-[10px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5">
                    Quiero ver en Citas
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
                        onClick={() => setSeeking(opt.id)}
                        className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition ${
                          seeking === opt.id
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
                <label className="block text-[11px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <MapPin size={12} /> Ciudad o ubicación
                </label>
                <input
                  type="text"
                  list="welcome-cities-list"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej: Santiago, Buenos Aires, Madrid..."
                  className="w-full bg-black/60 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-cyan-400 outline-none transition"
                />
                <datalist id="welcome-cities-list">
                  <option value="Santiago, Chile" />
                  <option value="Valparaíso, Chile" />
                  <option value="Viña del Mar, Chile" />
                  <option value="Concepción, Chile" />
                  <option value="La Serena, Chile" />
                  <option value="Antofagasta, Chile" />
                  <option value="Buenos Aires, Argentina" />
                  <option value="Ciudad de México, México" />
                  <option value="Madrid, España" />
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5">
                  Sobre ti (breve presentación)
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Cuéntanos qué te apasiona o qué plan disfrutas en una primera cita..."
                  className="w-full bg-black/60 border border-white/10 rounded-2xl p-3.5 text-sm text-white placeholder:text-gray-500 focus:border-cyan-400 outline-none transition resize-none leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* ══ PASO 4: PASIONES E INTERESES (OPCIONAL) ══ */}
          {stepIndex === 4 && (
            <div className="glass-panel p-5 sm:p-7 rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-[#0c0d1c] to-black/95 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="mystic-font text-xl text-white flex items-center gap-2">
                    <Sparkles className="text-amber-400" size={18} /> Tus Pasiones
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5 font-light">
                    Elige algunas etiquetas para mejorar tu % de afinidad (opcional).
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[11px] font-bold shrink-0">
                  {selectedInterests.length}/12
                </span>
              </div>

              <div className="space-y-4 max-h-[46vh] overflow-y-auto pr-1">
                {CATEGORIZED_INTERESTS.map((catGroup) => (
                  <div key={catGroup.category} className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      <span>{catGroup.icon}</span>
                      <span>{catGroup.category}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {catGroup.tags.map((tag) => {
                        const isSelected = selectedInterests.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleInterest(tag)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-1 border ${
                              isSelected
                                ? 'bg-gradient-to-r from-cyan-500/30 to-purple-500/30 border-cyan-400 text-white shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                                : 'bg-black/50 border-white/10 text-gray-400 hover:text-white hover:border-white/20'
                            }`}
                          >
                            {isSelected && <Check size={11} className="text-cyan-300" />}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mensaje de error integrado */}
          {stepError && (
            <div className="p-3 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2 animate-fadeIn">
              <AlertCircle size={15} className="text-rose-400 shrink-0" />
              <span>{stepError}</span>
            </div>
          )}
        </div>
      </main>

      {/* ── BARRA INFERIOR FIJA DE NAVEGACIÓN (THUMBS-FRIENDLY EN MÓVIL) ── */}
      <footer className="sticky bottom-0 w-full bg-[#050505]/95 backdrop-blur-xl border-t border-white/10 px-4 py-3.5 shrink-0">
        <div className="max-w-xl mx-auto space-y-2">
          {stepIndex === STEPS.length - 1 && (
            <label className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 text-[11px] text-gray-300 leading-snug cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (e.target.checked) setStepError('');
                }}
                className="mt-0.5 w-4 h-4 accent-cyan-400 shrink-0"
              />
              <span>
                Confirmo ser mayor de 18 años y acepto los{' '}
                <a href="/zodia/terminos" target="_blank" rel="noreferrer" className="text-cyan-300 underline">Términos de Uso</a>,{' '}
                <a href="/zodia/privacidad" target="_blank" rel="noreferrer" className="text-cyan-300 underline">Privacidad</a> y{' '}
                <a href="/zodia/normas" target="_blank" rel="noreferrer" className="text-cyan-300 underline">Normas de Comunidad</a>.
              </span>
            </label>
          )}
          <div className="flex items-center gap-2.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                disabled={isSaving || isUploadingPhoto}
                className="px-4 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
              >
                <ArrowLeft size={15} /> Atrás
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              disabled={isSaving || isUploadingPhoto}
              className="btn-mystic flex-1 py-3.5 px-5 rounded-2xl text-white font-extrabold tracking-wider text-xs sm:text-sm uppercase flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(6,182,212,0.35)] disabled:opacity-50 transition"
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Activando tu Perfil...</span>
                </>
              ) : stepIndex === 0 ? (
                <>
                  <span>Comenzar</span>
                  <ArrowRight size={16} />
                </>
              ) : stepIndex === STEPS.length - 1 ? (
                <>
                  <span>Activar y Entrar a Zodia</span>
                  <ArrowRight size={16} />
                </>
              ) : (
                <>
                  <span>Siguiente</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>

          {isOptionalStep && (
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleSkipStep}
                disabled={isSaving || isUploadingPhoto}
                className="text-[11px] text-gray-400 hover:text-cyan-300 transition py-1 px-3"
              >
                {stepIndex === STEPS.length - 1
                  ? 'Configurar más tarde y entrar a Zodia →'
                  : 'Dejar para más tarde'}
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Recortador flotante centrado en el viewport del dispositivo */}
      <MediaCropperModal
        isOpen={Boolean(cropFile)}
        imageFile={cropFile}
        initialAspect="1:1"
        isAvatar={true}
        onCropComplete={handleAvatarCropped}
        onClose={() => setCropFile(null)}
      />
    </div>
  );
}
