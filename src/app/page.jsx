"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { 
  Sparkles, User, ArrowRight, MessageCircle, 
  Flame, CheckCircle, AlertCircle, X, Compass, ChevronRight, ChevronDown,
  Eye, EyeOff, Heart, Zap, Download, Smartphone, Share2, PlusSquare,
  Gamepad2, Headphones, Camera, Swords, Shield, BookOpen, Laugh
} from 'lucide-react';
import { calculateAstralProfile, getZodiacSymbol } from '../lib/astrology';
import { ZodiacBadge } from '../components/astral/ZodiacBadge';
import ZodiaLogo from '../components/ui/ZodiaLogo';
import { ViewportPortal } from '../components/ui/ViewportPortal';
import { ElementIcon } from '../components/ui/ElementIcon';
import { SpaceHeroBackground } from '../components/landing/SpaceHeroBackground';
import { ScrollReveal } from '../components/landing/ScrollReveal';
import { TurnstileWidget } from '../components/ui/TurnstileWidget';
import { SITE_SLOGAN, TERMS_VERSION, SUPPORT_EMAIL } from '../lib/site-config';
import { apiFetch } from '../lib/api';

const ELEMENT_SHOWCASE = [
  {
    name: 'Fuego',
    signs: 'Aries · Leo · Sagitario',
    vibe: 'Pasión, iniciativa y chispa espontánea',
    match: 'Mejor química: Fuego & Aire',
    border: 'border-orange-400/35 hover:border-orange-300/70',
    glow: 'from-orange-500/15 via-rose-500/5 to-transparent',
    accent: 'text-orange-300',
  },
  {
    name: 'Tierra',
    signs: 'Tauro · Virgo · Capricornio',
    vibe: 'Lealtad, calma y proyectos con raíz',
    match: 'Mejor química: Tierra & Agua',
    border: 'border-emerald-400/35 hover:border-emerald-300/70',
    glow: 'from-emerald-500/15 via-teal-500/5 to-transparent',
    accent: 'text-emerald-300',
  },
  {
    name: 'Aire',
    signs: 'Géminis · Libra · Acuario',
    vibe: 'Ingenioso, curioso y mente en órbita',
    match: 'Mejor química: Aire & Fuego',
    border: 'border-cyan-400/35 hover:border-cyan-300/70',
    glow: 'from-cyan-500/15 via-sky-500/5 to-transparent',
    accent: 'text-cyan-300',
  },
  {
    name: 'Agua',
    signs: 'Cáncer · Escorpio · Piscis',
    vibe: 'Intuición profunda y empatía auténtica',
    match: 'Mejor química: Agua & Tierra',
    border: 'border-blue-400/35 hover:border-blue-300/70',
    glow: 'from-blue-500/15 via-indigo-500/5 to-transparent',
    accent: 'text-blue-300',
  },
];

// Ejemplos interactivos para la tarjeta de previsualización en el Hero
const HERO_MATCH_EXAMPLES = [
  {
    pair: 'Leo ♌ + Sagitario ♐',
    score: 92,
    element: 'Fuego + Fuego',
    elementDesc: 'Química natural, vitalidad y proyectos compartidos',
    tag: 'Alta afinidad pasional e intelectual',
    icebreaker: 'Ambos comparten pasión por la aventura espontánea y el arte.',
    color: 'from-amber-500/20 to-rose-500/20',
    border: 'border-amber-500/30',
    badgeA: 'Leo',
    badgeB: 'Sagitario'
  },
  {
    pair: 'Tauro ♉ + Virgo ♍',
    score: 95,
    element: 'Tierra + Tierra',
    elementDesc: 'Estabilidad, complicidad y valores vitales alineados',
    tag: 'Conexión duradera y leal',
    icebreaker: 'Disfrutan de la gastronomía, la naturaleza y conversaciones reflexivas.',
    color: 'from-emerald-500/20 to-cyan-500/20',
    border: 'border-emerald-500/30',
    badgeA: 'Tauro',
    badgeB: 'Virgo'
  },
  {
    pair: 'Cáncer ♋ + Piscis ♓',
    score: 96,
    element: 'Agua + Agua',
    elementDesc: 'Profunda empatía emocional e intuición compartida',
    tag: 'Sintonía afectiva inmediata',
    icebreaker: 'Conexión basada en sensibilidad, música y proyectos de vida auténticos.',
    color: 'from-sky-500/20 to-indigo-500/20',
    border: 'border-sky-500/30',
    badgeA: 'Cancer',
    badgeB: 'Piscis'
  }
];

export default function LandingPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // Estados del modal y autenticación
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState('login'); // 'login' | 'register' | 'recover' | 'onboarding'
  
  // Formulario de login y registro
  const [formData, setFormData] = useState({ name: '', email: '', password: '', dob: '' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [userNotFoundAlert, setUserNotFoundAlert] = useState(false);

  // Formulario de recuperación de contraseña
  const [recoverStep, setRecoverStep] = useState(1); // 1 = solicitar PIN, 2 = verificar y nueva clave
  const [recoverData, setRecoverData] = useState({ email: '', code: '', newPassword: '' });
  const [recoverSuccessMsg, setRecoverSuccessMsg] = useState(null);
  const [generatedPin, setGeneratedPin] = useState(null);
  const [showRecoverPassword, setShowRecoverPassword] = useState(false);

  // Estado para modal informativo de Google OAuth
  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState(false);
  const [googleRedirectUri, setGoogleRedirectUri] = useState('');

  // Selector interactivo de ejemplo en el Hero
  const [heroExampleIndex, setHeroExampleIndex] = useState(0);
  const activeHeroExample = HERO_MATCH_EXAMPLES[heroExampleIndex];

  // Estados para descarga e instalación de la App (PWA)
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [installPlatformTab, setInstallPlatformTab] = useState('ios');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
      setIsStandalone(Boolean(standalone));

      const userAgent = window.navigator.userAgent.toLowerCase();
      const isIosDevice = /iphone|ipad|ipod/.test(userAgent) || 
        (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
      setIsIOS(isIosDevice);
      setInstallPlatformTab(isIosDevice ? 'ios' : 'android');

      const handleBeforeInstall = (e) => {
        e.preventDefault();
        setInstallPrompt(e);
      };
      window.addEventListener('beforeinstallprompt', handleBeforeInstall);
      return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    }
  }, []);

  const handleInstallClick = async () => {
    setIsInstallModalOpen(true);
    if (installPrompt) {
      try {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setInstallPrompt(null);
          setIsInstallModalOpen(false);
        }
      } catch (err) {
        console.warn('PWA prompt dialog error:', err);
      }
    }
  };

  // Calculadora libre de previsualización en la landing
  const [previewDob, setPreviewDob] = useState('1998-07-15');
  const previewProfile = previewDob ? calculateAstralProfile(previewDob) : null;
  const previewSymbol = previewProfile?.sign ? getZodiacSymbol(previewProfile.sign) : '✦';

  // Perfil calculado para el registro
  const currentProfile = formData.dob ? calculateAstralProfile(formData.dob) : null;
  const badgeSymbol = currentProfile?.sign ? getZodiacSymbol(currentProfile.sign) : '✦';

  // Redirección si el usuario ya está autenticado (de forma resiliente con localStorage)
  useEffect(() => {
    let activeUser = session?.user;
    if (!activeUser && typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('zodia_session');
        if (stored) activeUser = JSON.parse(stored);
      } catch {}
    }

    if (activeUser && status !== 'loading') {
      const isPendingOnboarding = typeof window !== 'undefined' && localStorage.getItem('zodia_onboarding') === 'pending';
      if (isPendingOnboarding) {
        window.location.href = '/zodia/welcome';
        return;
      }
      window.location.href = '/zodia/dashboard';
      return;
    }

    // Caso usuario Google OAuth sin perfil
    if (status === 'authenticated' && session?.user && !activeUser) {
      const checkProfile = async () => {
        try {
          const res = await apiFetch('/api/profile');
          const data = await res.json();
          if (data.exists) {
            window.location.href = '/zodia/dashboard';
          } else {
            setAuthTab('onboarding');
            setIsAuthModalOpen(true);
          }
        } catch {
          setAuthTab('onboarding');
          setIsAuthModalOpen(true);
        }
      };
      checkProfile();
    }
  }, [status, session]);

  // Abrir modal configurado
  const openModal = (tab = 'register', defaultDob = '') => {
    setAuthTab(tab);
    setErrorMsg(null);
    setUserNotFoundAlert(false);
    setRecoverSuccessMsg(null);
    if (defaultDob) setFormData(prev => ({ ...prev, dob: defaultDob }));
    setIsAuthModalOpen(true);
  };

  /**
   * Manejar Iniciar Sesión (con Contraseña Segura)
   */
  const handleLogin = async (e) => {
    e.preventDefault();
    const identifier = (formData.email || formData.name || '').trim();
    const password = (formData.password || '').trim();

    if (!identifier) {
      setErrorMsg('Ingresa tu correo o nombre de usuario.');
      return;
    }
    if (!password) {
      setErrorMsg('Por favor ingresa tu contraseña.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setUserNotFoundAlert(false);

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'login', identifier, password, turnstileToken })
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        if (res.status === 404) {
          setUserNotFoundAlert(true);
        } else {
          setErrorMsg(data.error || 'Credenciales inválidas. Por favor verifica tus datos.');
        }
        return;
      }

      if (data.user) {
        try {
          localStorage.setItem('zodia_session', JSON.stringify(data.user));
          localStorage.removeItem('zodia_onboarding');
        } catch {}
      }

      window.location.href = '/zodia/dashboard';
    } catch {
      setErrorMsg('Fallo de conexión. Por favor verifica tu red e inténtalo nuevamente.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Manejar Registro por Primera Vez (Creación de Cuenta + Contraseña + Perfil)
   */
  const handleRegister = async (e) => {
    e.preventDefault();
    const inputName = (formData.name || '').trim();
    const inputEmail = (formData.email || '').trim();
    const inputPassword = (formData.password || '').trim();
    const inputDob = formData.dob;

    if (!inputName) {
      setErrorMsg('Por favor ingresa tu nombre o alias.');
      return;
    }
    if (!inputEmail) {
      setErrorMsg('Por favor ingresa tu correo electrónico.');
      return;
    }
    if (!inputPassword || inputPassword.length < 4) {
      setErrorMsg('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (!inputDob) {
      setErrorMsg('Por favor selecciona tu fecha de nacimiento.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Debes aceptar los Términos, Privacidad y Normas de Comunidad.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          name: inputName,
          email: inputEmail,
          password: inputPassword,
          dob: inputDob,
          acceptedTerms: true,
          termsVersion: TERMS_VERSION,
          turnstileToken
        })
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setErrorMsg(data.error || 'No se pudo crear tu cuenta. Intenta con otro correo.');
        return;
      }

      if (data.user) {
        try {
          localStorage.setItem('zodia_session', JSON.stringify(data.user));
          localStorage.setItem('zodia_onboarding', 'pending');
        } catch {}
      }

      // Redirigir a la bienvenida para completar perfil
      window.location.href = '/zodia/welcome';
    } catch {
      setErrorMsg('Fallo de conexión al crear tu cuenta. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Recuperación de contraseña: Paso 1 (Solicitar PIN)
   */
  const handleRecoverRequest = async (e) => {
    e.preventDefault();
    const email = (recoverData.email || '').trim();
    if (!email) {
      setErrorMsg('Ingresa el correo electrónico asociado a tu cuenta.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setRecoverSuccessMsg(null);

    try {
      const res = await apiFetch('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email, turnstileToken })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMsg(data.error || 'No se pudo generar el código.');
        return;
      }

      setRecoverSuccessMsg('Código generado con éxito. Usa el PIN en pantalla para continuar.');
      if (data.code) {
        setGeneratedPin(data.code);
        setRecoverData(prev => ({ ...prev, code: data.code }));
      }
      setRecoverStep(2);
    } catch {
      setErrorMsg('Error de conexión al solicitar el código de recuperación.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Recuperación de contraseña: Paso 2 (Verificar PIN y cambiar clave)
   */
  const handleRecoverReset = async (e) => {
    e.preventDefault();
    const email = (recoverData.email || '').trim();
    const code = (recoverData.code || '').trim();
    const newPassword = (recoverData.newPassword || '').trim();

    if (!code || code.length !== 6) {
      setErrorMsg('Ingresa el código PIN de 6 dígitos.');
      return;
    }
    if (!newPassword || newPassword.length < 4) {
      setErrorMsg('La nueva contraseña debe tener al menos 4 caracteres.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_and_reset', email, code, newPassword })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMsg(data.error || 'Código incorrecto o expirado.');
        return;
      }

      setRecoverSuccessMsg('¡Contraseña actualizada con éxito! Ya puedes iniciar sesión.');
      setFormData(prev => ({ ...prev, email: email, name: email, password: newPassword }));
      setRecoverStep(1);
      setGeneratedPin(null);
      setTimeout(() => {
        setAuthTab('login');
        setRecoverSuccessMsg(null);
      }, 1600);
    } catch {
      setErrorMsg('Error de conexión al restablecer contraseña.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Acceso Inmediato de Demostración (1 Clic)
   */
  const handleGuestAccess = async () => {
    setIsSaving(true);
    try {
      const res = await apiFetch('/api/auth/callback/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Invitado', dob: '1998-07-15' })
      });
      const data = await res.json().catch(() => ({}));
      if (data?.user) {
        localStorage.setItem('zodia_session', JSON.stringify(data.user));
      }
    } catch {}
    window.location.href = '/zodia/dashboard';
  };

  /**
   * Manejar Onboarding tras login de Google
   */
  const handleOnboardingGoogle = async (e) => {
    e.preventDefault();
    if (!formData.dob) return;
    setIsSaving(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dob: formData.dob }),
      });
      if (res.ok) {
        window.location.href = '/zodia/dashboard';
      } else {
        setErrorMsg('No se pudo guardar la fecha de nacimiento.');
      }
    } catch {
      setErrorMsg('Error de conexión al guardar el perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Manejar Inicio de Sesión con Google OAuth
   */
  const handleGoogleSignIn = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/zodia/api/auth/google');
      const data = await res.json().catch(() => null);
      if (data && data.configured === false) {
        setIsSaving(false);
        setGoogleRedirectUri(data.redirectUri || 'https://zodia.studiopixel.cl/zodia/api/auth/google/callback');
        setIsGoogleModalOpen(true);
        return;
      }
      window.location.href = '/zodia/api/auth/google';
    } catch {
      window.location.href = '/zodia/api/auth/google';
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#07080D] text-slate-100 overflow-x-hidden selection:bg-cyan-500/30 selection:text-white">
      
      {/* ── NAVBAR PRINCIPAL MINIMALISTA (CON SAFE-AREA IPHONE) ── */}
      <header className="safe-top safe-x fixed top-0 left-0 right-0 z-40 backdrop-blur-xl bg-[#07080D]/65 border-b border-white/[0.06] pb-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <a href="#" className="flex items-center gap-2 shrink-0">
            <ZodiaLogo size="sm" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs tracking-wider text-slate-300/80 font-medium">
            <a href="#universo" className="hover:text-cyan-300 transition-colors">Universo</a>
            <a href="#elementos" className="hover:text-cyan-300 transition-colors">Elementos</a>
            <a href="#calculadora" className="hover:text-cyan-300 transition-colors">Calculadora</a>
            <a href="#compatibilidad" className="hover:text-cyan-300 transition-colors">Afinidad</a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/30 transition-all"
                title="Instalar aplicación"
              >
                <Download size={13} />
                <span>App</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openModal('login')}
              className="px-3.5 py-2 rounded-xl text-xs text-slate-200 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-all font-semibold"
            >
              Ingresar
            </button>
            <button
              type="button"
              onClick={() => openModal('register')}
              className="px-3.5 sm:px-4 py-2 rounded-xl text-xs font-extrabold tracking-wide bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 text-[#05070e] hover:brightness-110 transition-all shadow-[0_0_20px_rgba(6,182,212,0.3)]"
            >
              Registrarse
            </button>
          </div>
        </div>
      </header>

      {/* ── HERO CINEMATOGRÁFICO CON ESPACIO EN LOOP ── */}
      <section className="relative z-10 min-h-[100dvh] flex flex-col justify-center items-center px-5 sm:px-6 pt-28 pb-16 overflow-hidden">
        {/* Fondo animado en loop estilo video del espacio (60fps, instantáneo) */}
        <SpaceHeroBackground />

        <div className="relative z-10 text-center max-w-3xl mx-auto">
          {/* Badge de Marcha Blanca */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-400/30 bg-[#0D101C]/70 backdrop-blur-md text-cyan-200 text-[11px] font-semibold tracking-wider uppercase mb-7 shadow-[0_0_24px_rgba(6,182,212,0.18)] animate-fadeIn">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>{SITE_SLOGAN}</span>
          </div>

          {/* Título principal Cinzel */}
          <h1 className="mystic-font text-4xl sm:text-6xl lg:text-[66px] font-bold tracking-tight text-white leading-[1.1] mb-6 drop-shadow-[0_4px_30px_rgba(6,182,212,0.22)] animate-fadeIn">
            Tu universo para{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-300 bg-clip-text text-transparent">
              conectar, compartir
            </span>{' '}
            y jugar.
          </h1>

          {/* Subtítulo conciso y directo */}
          <p className="text-sm sm:text-lg text-slate-300/90 leading-relaxed mb-9 font-normal max-w-xl mx-auto animate-fadeIn">
            Citas conscientes según tu signo y elemento, un muro social con humor, chats efímeros y <strong className="text-white font-semibold">Zelios</strong>, un RPG táctico integrado. Todo en una sola app.
          </p>

          {/* Dos CTAs principales protagonistas + acciones sutiles */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-md sm:max-w-none mx-auto animate-fadeIn">
            <button
              type="button"
              onClick={() => openModal('register')}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl text-sm font-black uppercase tracking-wider bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 text-[#05070e] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-[0_0_32px_rgba(6,182,212,0.4)] group"
            >
              Crear cuenta gratis
              <ArrowRight size={17} className="group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => openModal('login')}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl text-sm font-bold text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/20 backdrop-blur-md active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              Ingresar
            </button>
          </div>

          {/* Enlaces secundarios discretos */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-300/80 animate-fadeIn">
            <button
              type="button"
              onClick={handleGuestAccess}
              className="inline-flex items-center gap-1.5 hover:text-amber-300 transition-colors"
            >
              <Zap size={14} className="text-amber-400" />
              <span>Explorar demo en 1 clic</span>
            </button>
            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1.5 hover:text-cyan-300 transition-colors"
              >
                <Download size={14} className="text-cyan-400" />
                <span>Instalar en iPhone / Android</span>
              </button>
            )}
            <a
              href="#calculadora"
              className="inline-flex items-center gap-1.5 hover:text-violet-300 transition-colors"
            >
              <Compass size={14} className="text-violet-400" />
              <span>Calcular mi signo</span>
            </a>
          </div>
        </div>

        {/* Indicador suave de scroll hacia abajo */}
        <a
          href="#universo"
          aria-label="Descubrir qué incluye Zodia"
          className="relative z-10 mt-14 sm:mt-16 inline-flex flex-col items-center gap-1 text-[10px] uppercase tracking-[0.25em] text-slate-400 hover:text-cyan-300 transition-colors"
        >
          <span>Descubrir</span>
          <ChevronDown size={16} className="animate-bounce text-cyan-400/80" />
        </a>
      </section>

      {/* ── SECCIÓN BENTO: TODO LO QUE CONTIENE ZODIA ── */}
      <section id="universo" className="relative z-10 py-20 sm:py-24 px-5 sm:px-6 max-w-6xl mx-auto">
        <ScrollReveal className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
          <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-[0.22em] block mb-2">
            Un solo cosmos
          </span>
          <h2 className="mystic-font text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Todo lo que puedes vivir en Zodia
          </h2>
          <p className="text-sm text-slate-400 mt-3 leading-relaxed">
            Más que una app de citas: un espacio vivo donde tu signo se convierte en conversación, comunidad y aventura.
          </p>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Card 1: Citas Conscientes */}
          <ScrollReveal delay={0} className="md:col-span-6">
            <div className="h-full rounded-3xl border border-pink-400/25 bg-gradient-to-br from-pink-950/30 via-[#0d101c]/90 to-[#07080d] p-6 sm:p-7 hover:border-pink-400/50 transition-all group">
              <div className="w-11 h-11 rounded-2xl bg-pink-500/15 border border-pink-400/35 flex items-center justify-center text-pink-300 mb-4 group-hover:scale-105 transition-transform">
                <Heart size={20} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Citas Conscientes</h3>
              <p className="text-xs sm:text-sm text-slate-300/85 leading-relaxed">
                Radar de afinidad por signo solar, elemento y numerología. Descubre química real, citas a ciegas cósmicas y matches con contexto.
              </p>
            </div>
          </ScrollReveal>

          {/* Card 2: Chats & Historias 24h */}
          <ScrollReveal delay={80} className="md:col-span-6">
            <div className="h-full rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-cyan-950/30 via-[#0d101c]/90 to-[#07080d] p-6 sm:p-7 hover:border-cyan-400/50 transition-all group">
              <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 mb-4 group-hover:scale-105 transition-transform">
                <MessageCircle size={20} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Chats Efímeros & Historias 24h</h3>
              <p className="text-xs sm:text-sm text-slate-300/85 leading-relaxed">
                Fotos de una sola vez, personalización de colores y fondos, fechas ordenadas y el <strong className="text-cyan-200">Oráculo Rompehielos</strong> para romper el hielo.
              </p>
            </div>
          </ScrollReveal>

          {/* Card 3: Muro Social */}
          <ScrollReveal delay={140} className="md:col-span-4">
            <div className="h-full rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-950/25 via-[#0d101c]/90 to-[#07080d] p-6 hover:border-amber-400/50 transition-all group">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 mb-4 group-hover:scale-105 transition-transform">
                <Camera size={20} />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Muro Social</h3>
              <p className="text-xs text-slate-300/85 leading-relaxed mb-3">
                Comparte fotos, encuestas y reflexiones con búsqueda, guardados y comentarios con me gusta.
              </p>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-black/45 border border-white/10 px-3 py-1 text-sm">
                <span>❤️</span><span>😂</span><span>🔥</span><span>✨</span><span>🔮</span>
              </div>
            </div>
          </ScrollReveal>

          {/* Card 4: Oráculo & 432Hz */}
          <ScrollReveal delay={200} className="md:col-span-4">
            <div className="h-full rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-950/30 via-[#0d101c]/90 to-[#07080d] p-6 hover:border-violet-400/50 transition-all group">
              <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center text-violet-300 mb-4 group-hover:scale-105 transition-transform">
                <Headphones size={20} />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Oráculo & Frecuencia 432Hz</h3>
              <p className="text-xs text-slate-300/85 leading-relaxed">
                Tu carta astral completa, camino de vida, luz y sombra, tránsitos diarios y audio ambiental 432Hz para meditar o relajarte.
              </p>
            </div>
          </ScrollReveal>

          {/* Card 5: Racha & Sincronización */}
          <ScrollReveal delay={260} className="md:col-span-4">
            <div className="h-full rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-950/25 via-[#0d101c]/90 to-[#07080d] p-6 hover:border-emerald-400/50 transition-all group">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 mb-4 group-hover:scale-105 transition-transform">
                <Flame size={20} />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Rachas & Misiones Diarias</h3>
              <p className="text-xs text-slate-300/85 leading-relaxed">
                Insignias cósmicas, recompensas de 7 días, notificaciones en vivo y progreso sincronizado entre tu PC y tu teléfono.
              </p>
            </div>
          </ScrollReveal>

          {/* Card 6 DESTACADA: ARCADIA ASTRAL · ZELIOS RPG */}
          <ScrollReveal delay={120} className="md:col-span-12">
            <div className="relative overflow-hidden rounded-3xl border-2 border-cyan-400/40 bg-gradient-to-br from-[#06223a] via-[#0b1228] to-[#1a0b2e] p-6 sm:p-9 shadow-[0_16px_60px_rgba(6,182,212,0.12)]">
              <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" />
              <div className="pointer-events-none absolute -left-20 -bottom-20 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
                    <Gamepad2 size={13} />
                    <span>Arcadia Astral · Pack RPG & Casuales</span>
                  </div>
                  <h3 className="mystic-font text-2xl sm:text-3xl font-bold text-white leading-tight">
                    Zelios · Crónicas Tácticas, Chronicles & Ludo Astral
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-xl">
                    Lleva tu mismo héroe y su inventario entre <strong className="text-cyan-300">Zelios</strong> (RPG táctico con Línea de Visión, Taller de Dax, gacha de compañeros y música adaptativa), <strong className="text-amber-300">Chronicles</strong> (las 12 Casas) y <strong className="text-sky-300">Zodia Arena</strong> (modo OBS Live).
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                    <span className="rounded-xl bg-white/10 border border-white/10 px-3 py-1.5 text-cyan-200">5 Capítulos Tácticos</span>
                    <span className="rounded-xl bg-white/10 border border-white/10 px-3 py-1.5 text-amber-200">Taller de Dax (+1 a +10)</span>
                    <span className="rounded-xl bg-white/10 border border-white/10 px-3 py-1.5 text-violet-200">Gacha de Compañeros</span>
                    <span className="rounded-xl bg-white/10 border border-white/10 px-3 py-1.5 text-emerald-200">Música & SFX Propios</span>
                  </div>
                </div>

                {/* Galería visual con arte real de Zelios */}
                <div className="lg:col-span-5 grid grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="aspect-square overflow-hidden rounded-2xl border border-cyan-400/40 bg-black/50 shadow-lg">
                    <img src="/zodia/assets/zelios/dax.jpg" alt="Dax el Arquitecto" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="aspect-square overflow-hidden rounded-2xl border border-rose-400/40 bg-black/50 shadow-lg translate-y-2">
                    <img src="/zodia/assets/zelios/reina-kormin.jpg" alt="Reina Kormin" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="aspect-square overflow-hidden rounded-2xl border border-amber-400/40 bg-black/50 shadow-lg">
                    <img src="/zodia/assets/zelios/items/espada-fuego.jpg" alt="Espada de Fuego" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="aspect-square overflow-hidden rounded-2xl border border-blue-400/40 bg-black/50 shadow-lg">
                    <img src="/zodia/assets/zelios/items/orbe-agua.jpg" alt="Orbe de Agua" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="aspect-square overflow-hidden rounded-2xl border border-sky-400/40 bg-black/50 shadow-lg translate-y-2">
                    <img src="/zodia/assets/zelios/items/baculo-aire.jpg" alt="Báculo de Aire" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="aspect-square overflow-hidden rounded-2xl border border-violet-400/40 bg-black/50 shadow-lg">
                    <img src="/zodia/assets/zelios/items/armadura-zodia.jpg" alt="Armadura de Zodia" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" loading="lazy" />
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ── SECCIÓN: LOS 4 ELEMENTOS (ARTE REAL) ── */}
      <section id="elementos" className="relative z-10 py-16 sm:py-20 px-5 sm:px-6 max-w-6xl mx-auto border-t border-white/[0.06]">
        <ScrollReveal className="text-center max-w-xl mx-auto mb-10 sm:mb-12">
          <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-[0.22em] block mb-2">
            Química Astral
          </span>
          <h2 className="mystic-font text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Los 4 Elementos
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-2">
            Cada persona vibra con un elemento dominante que guía tanto sus vínculos como su poder en batalla.
          </p>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ELEMENT_SHOWCASE.map((el, i) => (
            <ScrollReveal key={el.name} delay={i * 70}>
              <div className={`h-full rounded-3xl border bg-gradient-to-b ${el.glow} bg-[#090d1a]/80 p-5 text-center transition-all duration-300 hover:-translate-y-1 ${el.border}`}>
                <div className="mx-auto mb-3.5 w-16 h-16 rounded-2xl overflow-hidden border border-white/15 bg-black/50 shadow-lg flex items-center justify-center">
                  <ElementIcon element={el.name} size={64} className="w-full h-full" />
                </div>
                <h3 className={`mystic-font text-xl font-bold ${el.accent}`}>{el.name}</h3>
                <p className="text-[11px] font-semibold text-slate-200 mt-1">{el.signs}</p>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{el.vibe}</p>
                <div className="mt-3 pt-3 border-t border-white/[0.08] text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  {el.match}
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* ── WIDGET INTERACTIVO: RADAR DE AFINIDAD ── */}
      <section className="relative z-10 py-16 sm:py-20 px-5 sm:px-6 max-w-4xl mx-auto">
        <ScrollReveal>
          <div className={`glass-panel p-6 sm:p-8 rounded-3xl border ${activeHeroExample.border} transition-all duration-500 bg-gradient-to-br ${activeHeroExample.color}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div>
                <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-widest block mb-1">
                  Simulador · Radar de Afinidad
                </span>
                <h3 className="text-xl font-bold text-white">{activeHeroExample.pair}</h3>
              </div>

              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/[0.08] self-start sm:self-center">
                {HERO_MATCH_EXAMPLES.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setHeroExampleIndex(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      heroExampleIndex === idx 
                        ? 'bg-cyan-400 text-black font-bold shadow-sm' 
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Caso {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 pt-6 items-center">
              <div className="sm:col-span-4 flex flex-col items-center justify-center p-4 rounded-2xl bg-black/30 border border-white/[0.06]">
                <div className="relative w-28 h-28 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" stroke="rgba(255,255,255,0.08)" strokeWidth="8" fill="none" />
                    <circle
                      cx="50" cy="50" r="40" stroke="url(#widgetGrad)" strokeWidth="8"
                      strokeDasharray="251.2"
                      strokeDashoffset={251.2 * (1 - activeHeroExample.score / 100)}
                      strokeLinecap="round" fill="none"
                      className="transition-all duration-1000 ease-out"
                    />
                    <defs>
                      <linearGradient id="widgetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#06B6D4" />
                        <stop offset="100%" stopColor="#FBBF24" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-3xl font-extrabold text-white tracking-tight">{activeHeroExample.score}%</span>
                    <span className="text-[9px] text-slate-400 uppercase tracking-widest font-semibold">Afinidad</span>
                  </div>
                </div>
                <span className="mt-3 text-[11px] font-semibold text-cyan-200 text-center">{activeHeroExample.tag}</span>
              </div>

              <div className="sm:col-span-8 flex flex-col justify-center space-y-3.5">
                <div className="p-4 rounded-xl bg-black/25 border border-white/[0.05]">
                  <div className="flex items-center gap-2 mb-1">
                    <Flame size={15} className="text-amber-400" />
                    <span className="text-xs font-bold text-white">{activeHeroExample.element}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{activeHeroExample.elementDesc}</p>
                </div>

                <div className="p-4 rounded-xl bg-black/25 border border-white/[0.05]">
                  <div className="flex items-center gap-2 mb-1">
                    <MessageCircle size={15} className="text-cyan-400" />
                    <span className="text-xs font-bold text-white">Oráculo Rompehielos</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed italic">"{activeHeroExample.icebreaker}"</p>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* ── SECCIÓN: CALCULADORA RÁPIDA DE PERFIL (INTERACTIVA) ── */}
      <section id="calculadora" className="relative z-10 py-20 sm:py-24 px-5 sm:px-6 max-w-4xl mx-auto">
        <ScrollReveal className="text-center mb-10 sm:mb-12">
          <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-[0.22em] block mb-2">
            Prueba Instantánea
          </span>
          <h2 className="mystic-font text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Descubre tu perfil en segundos
          </h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto mt-3 leading-relaxed">
            Ingresa tu fecha de nacimiento para conocer tu signo solar, número de vida y arquetipo de personalidad sin necesidad de registrarte.
          </p>
        </ScrollReveal>

        <div className="glass-panel p-8 sm:p-10 rounded-3xl border border-white/[0.08]">
          <div className="max-w-xs mx-auto mb-10">
            <label className="block text-xs font-medium text-slate-400 text-center mb-2.5">
              Fecha de Nacimiento
            </label>
            <div className="relative">
              <input
                type="date"
                value={previewDob}
                onChange={(e) => setPreviewDob(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-base focus:border-sky-400 outline-none transition color-scheme-dark"
              />
            </div>
          </div>

          {previewProfile && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-fadeIn">
              {/* Tarjeta 1: Signo Solar */}
              <div className="card-clean p-6 text-center flex flex-col items-center justify-center">
                <ZodiacBadge sign={previewProfile.sign} size="lg" className="mb-3" />
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Signo Solar</span>
                <h4 className="text-xl font-bold text-white mt-0.5">{previewProfile.sign}</h4>
                <span className="text-xs font-medium text-sky-400 mt-1">
                  Elemento {previewProfile.element}
                </span>
              </div>

              {/* Tarjeta 2: Camino de Vida */}
              <div className="card-clean p-6 text-center flex flex-col items-center justify-center">
                <span className="text-4xl font-extrabold text-amber-400 block mb-1">
                  {previewProfile.lifePath}
                </span>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Camino de Vida</span>
                <h4 className="text-lg font-bold text-white mt-1">{previewProfile.archetype}</h4>
                <span className="text-xs text-slate-400 mt-1">Arquetipo de propósito</span>
              </div>

              {/* Tarjeta 3: Dinámica Vincular */}
              <div className="card-clean p-6 text-left flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-sky-400 uppercase font-bold tracking-wider block mb-1">
                    Fortaleza Vincular
                  </span>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    "{previewProfile.luz}"
                  </p>
                </div>
                <div className="pt-3 border-t border-white/[0.06] mt-3">
                  <span className="text-[10px] text-indigo-400 uppercase font-bold tracking-wider block mb-1">
                    Aspecto a Observar
                  </span>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    "{previewProfile.sombra}"
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="text-center mt-10">
            <button
              onClick={() => openModal('register', previewDob)}
              className="btn-primary-zodia px-8 py-3.5 rounded-xl text-xs tracking-wider uppercase font-bold shadow-lg inline-flex items-center gap-2"
            >
              <Sparkles size={15} />
              Guardar mi perfil y explorar conexiones
            </button>
          </div>
        </div>
      </section>

      {/* ── SECCIÓN: COMPARATIVA / POR QUÉ ZODIA ── */}
      <section id="compatibilidad" className="relative z-10 py-20 sm:py-24 px-5 sm:px-6 max-w-5xl mx-auto border-t border-white/[0.06]">
        <div className="glass-panel p-8 sm:p-12 rounded-3xl border border-white/[0.08]">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold text-sky-400 uppercase tracking-widest block mb-2">
              Diferenciación
            </span>
            <h2 className="text-3xl font-bold text-white tracking-tight">
              Menos swipes vacíos, más conversaciones que importan
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Lado Tradicional */}
            <div className="p-6 rounded-2xl bg-black/40 border border-white/[0.05] space-y-4">
              <div className="flex items-center gap-2 text-slate-400 font-semibold text-sm pb-3 border-b border-white/[0.06]">
                <X size={18} className="text-rose-400" />
                <span>Aplicaciones de Citas Tradicionales</span>
              </div>
              <ul className="space-y-3 text-xs text-slate-400 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="text-rose-400 font-bold">•</span>
                  <span>Evaluación puramente estética basada en segundos de swipe.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-rose-400 font-bold">•</span>
                  <span>Conversaciones que mueren en un saludo genérico sin temas comunes.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-rose-400 font-bold">•</span>
                  <span>Sensación de saturación y falta de química real en las citas.</span>
                </li>
              </ul>
            </div>

            {/* Lado Zodia */}
            <div className="p-6 rounded-2xl bg-sky-500/[0.04] border border-sky-500/20 space-y-4">
              <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm pb-3 border-b border-sky-500/20">
                <CheckCircle size={18} className="text-sky-400" />
                <span>La Experiencia Zodia</span>
              </div>
              <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-bold">•</span>
                  <span>Perfiles basados en personalidad, valores y dinámica de elementos.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-bold">•</span>
                  <span>Porcentajes de afinidad transparentes con disparadores de charla reales.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-bold">•</span>
                  <span>Comunidad de personas orientadas a vínculos conscientes y auténticos.</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-white/[0.06] text-center">
            <button
              onClick={() => openModal('register')}
              className="btn-primary-zodia px-8 py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider"
            >
              Comenzar Ahora Gratuitamente
            </button>
          </div>
        </div>
      </section>

      {/* ── FOOTER MINIMALISTA ── */}
      <footer className="safe-bottom relative z-10 border-t border-white/[0.06] pt-12 pb-8 px-6 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <ZodiaLogo size="xs" showText={false} />
            <span className="font-semibold text-slate-300 tracking-wider mystic-font">ZODIA</span>
            <span>— por Studio Pixel © {new Date().getFullYear()}</span>
          </div>

          <div className="flex flex-wrap justify-center items-center gap-5 text-[11px] text-slate-400">
            <a href="#universo" className="hover:text-cyan-300 transition-colors">Universo</a>
            <a href="#elementos" className="hover:text-cyan-300 transition-colors">Elementos</a>
            <a href="#calculadora" className="hover:text-cyan-300 transition-colors">Calculadora</a>
            <Link href="/privacidad" className="hover:text-cyan-300 transition-colors">Privacidad</Link>
            <Link href="/terminos" className="hover:text-cyan-300 transition-colors">Términos</Link>
            <Link href="/normas" className="hover:text-cyan-300 transition-colors">Normas</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-cyan-300 transition-colors">Soporte</a>
            <button type="button" onClick={() => openModal('login')} className="hover:text-white transition-colors">
              Ingresar
            </button>
            <button type="button" onClick={() => openModal('register')} className="hover:text-cyan-300 transition-colors font-semibold">
              Crear Cuenta
            </button>
          </div>
        </div>
      </footer>

      {/* ── MODAL DE AUTENTICACIÓN (MINIMALISTA, PROFESIONAL Y ELEGANTE) ── */}
      {isAuthModalOpen && (
        <ViewportPortal>
        <div className="safe-modal fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/80 backdrop-blur-md overflow-y-auto grid place-items-center animate-fadeIn">
          <div className="relative my-auto w-full max-w-md p-6 sm:p-8 rounded-3xl border border-white/10 bg-[#0c0e18] shadow-2xl max-h-[90vh] overflow-y-auto">
            
            {/* Botón cerrar */}
            <button
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/[0.05]"
              aria-label="Cerrar modal"
            >
              <X size={18} />
            </button>

            {/* Cabecera del Modal */}
            <div className="text-center mb-6">
              <ZodiaLogo size="sm" showText={false} className="justify-center mb-3" />
              <h3 className="text-xl font-bold text-white tracking-tight">
                {authTab === 'login' && 'Bienvenido a Zodia'}
                {authTab === 'register' && 'Crea tu Cuenta'}
                {authTab === 'recover' && 'Recuperar Contraseña'}
                {authTab === 'onboarding' && 'Completa tu Perfil'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {authTab === 'login' && 'Ingresa tus credenciales para acceder'}
                {authTab === 'register' && 'Descubre tu afinidad y conecta con personas afines'}
                {authTab === 'recover' && 'Restablece el acceso a tu cuenta mediante un código PIN'}
                {authTab === 'onboarding' && 'Indícanos tu fecha de nacimiento para calcular tu perfil'}
              </p>
            </div>

            {/* Pestañas: Iniciar Sesión vs Registrarse */}
            {authTab !== 'onboarding' && authTab !== 'recover' && (
              <div className="flex rounded-xl bg-black/40 p-1 border border-white/[0.07] mb-5">
                <button
                  type="button"
                  onClick={() => { setAuthTab('login'); setErrorMsg(null); setUserNotFoundAlert(false); }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
                    authTab === 'login' ? 'bg-sky-500 text-black font-bold shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Iniciar Sesión
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('register'); setErrorMsg(null); setUserNotFoundAlert(false); }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
                    authTab === 'register' ? 'bg-sky-500 text-black font-bold shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Registrarse
                </button>
              </div>
            )}

            {/* Botón de regreso para Recuperación */}
            {authTab === 'recover' && (
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => { setAuthTab('login'); setErrorMsg(null); setRecoverSuccessMsg(null); }}
                  className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium transition-colors"
                >
                  ← Volver a Iniciar Sesión
                </button>
              </div>
            )}

            {/* Alertas de éxito */}
            {recoverSuccessMsg && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs text-center flex items-center justify-center gap-2 animate-fadeIn">
                <CheckCircle size={15} className="shrink-0 text-emerald-400" />
                <span>{recoverSuccessMsg}</span>
              </div>
            )}

            {/* Alertas de error */}
            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center flex items-center justify-center gap-2 animate-fadeIn">
                <AlertCircle size={15} className="shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Advertencia si el usuario no existe en Iniciar Sesión */}
            {userNotFoundAlert && authTab === 'login' && (
              <div className="mb-5 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="text-amber-400 shrink-0 mt-0.5" size={16} />
                  <div>
                    <p className="font-semibold">Usuario no registrado</p>
                    <p className="text-slate-300 text-[11px] mt-0.5">
                      No encontramos una cuenta asociada a este correo o identificador.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setAuthTab('register'); setUserNotFoundAlert(false); }}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs uppercase tracking-wider transition-colors"
                >
                  Registrarme Ahora
                </button>
              </div>
            )}

            {/* ── 1. FORMULARIO: INICIAR SESIÓN ── */}
            {authTab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Correo electrónico o usuario
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ejemplo@correo.com o tu_usuario"
                    value={formData.email || formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value, email: e.target.value })}
                    className="input-glass w-full px-4 py-3 text-sm focus:border-sky-400 placeholder:text-slate-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Contraseña
                    </label>
                    <button
                      type="button"
                      onClick={() => { setAuthTab('recover'); setRecoverStep(1); setErrorMsg(null); setRecoverSuccessMsg(null); setRecoverData(prev => ({ ...prev, email: formData.email || formData.name })); }}
                      className="text-xs text-sky-400 hover:text-sky-300 transition-colors"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="input-glass w-full px-4 py-3 pr-11 text-sm focus:border-sky-400 placeholder:text-slate-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <TurnstileWidget action="login" onToken={setTurnstileToken} />

                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-zodia w-full py-3.5 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 mt-2"
                >
                  {isSaving ? "Ingresando..." : "Ingresar a Zodia"}
                  {!isSaving && <ArrowRight size={15} />}
                </button>

                <div className="relative py-2 flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/[0.08]" /></div>
                  <span className="relative bg-[#0c0e18] px-3 text-[10px] text-slate-500 uppercase tracking-widest font-semibold">o</span>
                </div>

                <button
                  type="button"
                  onClick={handleGuestAccess}
                  className="w-full flex items-center justify-center gap-2 bg-white/[0.03] border border-white/10 text-slate-200 py-2.5 rounded-xl text-xs font-medium hover:bg-white/[0.07] transition-all"
                >
                  <Zap size={14} className="text-amber-400" />
                  Acceso Demo Rápido (1 Clic)
                </button>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-2.5 bg-white text-black py-2.5 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-all shadow-sm"
                >
                  <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="Google" />
                  Continuar con Google
                </button>
              </form>
            )}

            {/* ── 2. FORMULARIO: REGISTRARSE ── */}
            {authTab === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Tu nombre o alias
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Maverick"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input-glass w-full px-4 py-2.5 text-sm focus:border-sky-400 placeholder:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@correo.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="input-glass w-full px-4 py-2.5 text-sm focus:border-sky-400 placeholder:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Crea una contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Mínimo 4 caracteres"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="input-glass w-full px-4 py-2.5 pr-11 text-sm focus:border-sky-400 placeholder:text-slate-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Fecha de nacimiento
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    className="input-glass w-full px-4 py-2.5 text-sm focus:border-sky-400 color-scheme-dark"
                  />
                </div>

                {/* Previsualización discreta del signo al ingresar fecha */}
                {currentProfile && (
                  <div className="p-3 rounded-xl bg-sky-500/[0.08] border border-sky-500/20 flex items-center justify-between text-xs animate-fadeIn">
                    <div className="flex items-center gap-2">
                      <span className="text-base text-sky-400">{badgeSymbol}</span>
                      <span className="text-white font-semibold">{currentProfile.sign}</span>
                    </div>
                    <span className="text-amber-400 font-medium">{currentProfile.archetype}</span>
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-slate-300 leading-snug cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-sky-400 shrink-0"
                  />
                  <span>
                    Confirmo ser +18 y acepto{' '}
                    <Link href="/terminos" className="text-sky-300 underline">Términos</Link>,{' '}
                    <Link href="/privacidad" className="text-sky-300 underline">Privacidad</Link> y{' '}
                    <Link href="/normas" className="text-sky-300 underline">Normas</Link>.
                  </span>
                </label>

                <TurnstileWidget action="signup" onToken={setTurnstileToken} />

                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-zodia w-full py-3 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 mt-2"
                >
                  {isSaving ? "Creando cuenta..." : "Crear mi cuenta"}
                  {!isSaving && <ArrowRight size={15} />}
                </button>

                <div className="relative py-2 flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/[0.08]" /></div>
                  <span className="relative bg-[#0c0e18] px-3 text-[10px] text-slate-500 uppercase tracking-widest font-semibold">o</span>
                </div>

                <button
                  type="button"
                  onClick={handleGuestAccess}
                  className="w-full flex items-center justify-center gap-2 bg-white/[0.03] border border-white/10 text-slate-200 py-2.5 rounded-xl text-xs font-medium hover:bg-white/[0.07] transition-all"
                >
                  <Zap size={14} className="text-amber-400" />
                  Entrar con Perfil Demo (1 Clic)
                </button>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-2.5 bg-white text-black py-2.5 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-all shadow-sm"
                >
                  <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="Google" />
                  Registrarse con Google
                </button>
              </form>
            )}

            {/* ── 3. FORMULARIO: RECUPERAR CONTRASEÑA ── */}
            {authTab === 'recover' && (
              <div className="space-y-4">
                {recoverStep === 1 ? (
                  <form onSubmit={handleRecoverRequest} className="space-y-4">
                    <p className="text-xs text-slate-300 leading-relaxed font-normal">
                      Ingresa el correo electrónico asociado a tu cuenta. Te generaremos un código PIN de 6 dígitos con 15 minutos de vigencia para restablecer tu contraseña.
                    </p>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Correo electrónico
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          required
                          placeholder="ejemplo@correo.com"
                          value={recoverData.email}
                          onChange={(e) => setRecoverData({ ...recoverData, email: e.target.value })}
                          className="input-glass w-full px-4 py-3 text-sm focus:border-sky-400 placeholder:text-slate-600"
                        />
                      </div>
                    </div>

                    <TurnstileWidget action="recover" onToken={setTurnstileToken} />

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="btn-primary-zodia w-full py-3 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                    >
                      {isSaving ? "Generando..." : "Solicitar Código PIN"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRecoverReset} className="space-y-4">
                    {generatedPin && (
                      <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-center animate-fadeIn">
                        <span className="text-[10px] text-sky-300 uppercase tracking-widest font-semibold block mb-1">
                          Código PIN Generado
                        </span>
                        <span className="text-2xl font-mono font-bold tracking-widest text-white">
                          {generatedPin}
                        </span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Código PIN de 6 dígitos
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="Ej: 123456"
                        value={recoverData.code}
                        onChange={(e) => setRecoverData({ ...recoverData, code: e.target.value })}
                        className="input-glass w-full px-4 py-2.5 text-center text-lg font-mono tracking-widest focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Nueva contraseña
                      </label>
                      <div className="relative">
                        <input
                          type={showRecoverPassword ? 'text' : 'password'}
                          required
                          placeholder="Mínimo 4 caracteres"
                          value={recoverData.newPassword}
                          onChange={(e) => setRecoverData({ ...recoverData, newPassword: e.target.value })}
                          className="input-glass w-full px-4 py-2.5 pr-11 text-sm focus:border-sky-400 placeholder:text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRecoverPassword(!showRecoverPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                          tabIndex={-1}
                        >
                          {showRecoverPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="btn-primary-zodia w-full py-3 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                    >
                      {isSaving ? "Actualizando..." : "Guardar Nueva Contraseña"}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* ── 4. FORMULARIO: ONBOARDING TRAS GOOGLE ── */}
            {authTab === 'onboarding' && (
              <form onSubmit={handleOnboardingGoogle} className="space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed font-normal">
                  ¡Casi listo! Para calcular tu perfil y sugerencias de afinidad, selecciona tu fecha de nacimiento:
                </p>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Fecha de Nacimiento
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    className="input-glass w-full px-4 py-3 text-sm focus:border-sky-400 color-scheme-dark"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-zodia w-full py-3.5 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                >
                  {isSaving ? "Guardando..." : "Completar mi Perfil"}
                </button>
              </form>
            )}

          </div>
        </div>
        </ViewportPortal>
      )}

      {/* ── MODAL INFORMATIVO: CONFIGURACIÓN DE GOOGLE OAUTH ── */}
      {isGoogleModalOpen && (
        <ViewportPortal>
        <div className="safe-modal fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/85 backdrop-blur-md overflow-y-auto grid place-items-center animate-fadeIn">
          <div className="relative my-auto w-full max-w-md p-6 sm:p-7 rounded-3xl border border-sky-500/30 bg-[#0c0e18] shadow-2xl space-y-4">
            <button
              onClick={() => setIsGoogleModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/[0.05]"
              aria-label="Cerrar modal"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow-md">
                <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Inicio de Sesión con Google</h3>
                <span className="text-[10px] text-amber-400 font-semibold uppercase tracking-wider">
                  Configuración de Credenciales
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Para habilitar el acceso con Google en este dominio, se requiere crear un ID de Cliente OAuth 2.0 en <strong>Google Cloud Console</strong> e ingresar las variables de entorno <code className="text-sky-300 bg-black/50 px-1 py-0.5 rounded">GOOGLE_CLIENT_ID</code> y <code className="text-sky-300 bg-black/50 px-1 py-0.5 rounded">GOOGLE_CLIENT_SECRET</code>.
            </p>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.07] space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                URI de Redirección Autorizada:
              </span>
              <p className="text-xs text-sky-400 font-mono break-all select-all bg-black/60 p-2 rounded-lg border border-sky-500/20">
                {googleRedirectUri || 'https://zodia.studiopixel.cl/zodia/api/auth/google/callback'}
              </p>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Mientras configuras las credenciales de Google, puedes acceder y registrarte de inmediato con tu correo y contraseña, o probar la plataforma en modo demo:
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsGoogleModalOpen(false);
                  openModal('register');
                }}
                className="btn-primary-zodia w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                Registrarme con Correo y Contraseña
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsGoogleModalOpen(false);
                  handleGuestAccess();
                }}
                className="w-full py-2.5 rounded-xl text-xs font-medium text-slate-300 bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] transition-colors flex items-center justify-center gap-2"
              >
                <Zap size={14} className="text-amber-400" />
                Entrar con Modo Demo (1 Clic)
              </button>
            </div>
          </div>
        </div>
        </ViewportPortal>
      )}

      {/* ── MODAL DE DESCARGA E INSTALACIÓN DE LA APP (PWA) ── */}
      {isInstallModalOpen && (
        <ViewportPortal>
        <div className="safe-modal fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/85 backdrop-blur-md overflow-y-auto grid place-items-center animate-fadeIn">
          <div className="relative my-auto w-full max-w-md p-6 sm:p-7 rounded-3xl border border-sky-500/30 bg-[#0c0e18] shadow-[0_0_50px_rgba(56,189,248,0.2)] space-y-5">
            <button
              onClick={() => setIsInstallModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/[0.05]"
              aria-label="Cerrar modal de instalación"
            >
              <X size={18} />
            </button>

            {/* Encabezado con Isotipo */}
            <div className="text-center pt-2">
              <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-400/30 p-2 mx-auto flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.25)] mb-3">
                <img src="/zodia/assets/logo.png" alt="Zodia App" className="w-full h-full object-contain" />
              </div>
              <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 tracking-wider">
                App Oficial Zodia
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mt-2">
                Instalar en tu Dispositivo
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Disfruta de Zodia como una app nativa, a pantalla completa y con acceso instantáneo desde tu inicio.
              </p>

              {/* Selector de plataforma explícito */}
              <div className="flex p-1 rounded-xl bg-white/[0.05] border border-white/[0.08] max-w-xs mx-auto mt-4">
                <button
                  type="button"
                  onClick={() => setInstallPlatformTab('ios')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${installPlatformTab === 'ios' ? 'bg-sky-500 text-white shadow-[0_0_12px_rgba(56,189,248,0.4)]' : 'text-slate-400 hover:text-white'}`}
                >
                  🍎 iPhone / iPad
                </button>
                <button
                  type="button"
                  onClick={() => setInstallPlatformTab('android')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${installPlatformTab === 'android' ? 'bg-sky-500 text-white shadow-[0_0_12px_rgba(56,189,248,0.4)]' : 'text-slate-400 hover:text-white'}`}
                >
                  🤖 Android / PC
                </button>
              </div>
            </div>

            {/* Instrucciones según Dispositivo */}
            {installPlatformTab === 'ios' ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
                  <span className="text-base leading-none mt-0.5">ℹ️</span>
                  <p className="leading-relaxed">
                    <strong className="text-amber-300 font-semibold block mb-0.5">Apple no permite descargas directas en iPhone:</strong>
                    No necesitas App Store ni esperar un archivo. Puedes tener Zodia como App a pantalla completa agregándola en 2 toques desde <strong>Safari</strong>:
                  </p>
                </div>

                <div className="space-y-2.5 text-xs text-slate-200">
                  <div className="flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    <span className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-300 font-bold flex items-center justify-center shrink-0 text-xs">
                      1
                    </span>
                    <p>
                      En la barra inferior de tu iPhone en Safari, pulsa el botón <strong className="text-sky-300">Compartir</strong> (<Share2 size={13} className="inline mx-0.5 text-sky-400" /> el cuadrado con flecha arriba).
                    </p>
                  </div>
                  <div className="flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    <span className="w-6 h-6 rounded-lg bg-purple-500/20 text-purple-300 font-bold flex items-center justify-center shrink-0 text-xs">
                      2
                    </span>
                    <p>
                      Desplázate hacia abajo en el menú y toca <strong className="text-sky-300">"Agregar a la pantalla de inicio"</strong> (<PlusSquare size={13} className="inline mx-0.5 text-sky-400" />).
                    </p>
                  </div>
                  <div className="flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center shrink-0 text-xs">
                      3
                    </span>
                    <p>
                      Toca <strong className="text-sky-300">"Agregar"</strong> arriba a la derecha. ¡Listo! Se abrirá a pantalla completa como una app real.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      navigator.clipboard?.writeText(window.location.href);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 3000);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-sky-300 font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedLink ? '✓ ¡Enlace copiado! Pégalo en Safari' : '📋 Si abriste Zodia desde Chrome, toca aquí para copiar el enlace y abrirlo en Safari'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {installPrompt ? (
                  <button
                    onClick={handleInstallClick}
                    className="btn-primary-zodia w-full py-3.5 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-lg shadow-sky-950/50"
                  >
                    <Download size={16} />
                    Instalar Directamente Ahora
                  </button>
                ) : (
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3">
                    <p className="text-[11px] font-bold text-sky-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Smartphone size={14} /> En Android / Chrome / Edge:
                    </p>
                    <div className="space-y-2.5 text-xs text-slate-200">
                      <div className="flex items-start gap-3">
                        <span className="w-5 h-5 rounded-full bg-sky-500/20 text-sky-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                          1
                        </span>
                        <p>
                          Toca el menú de opciones del navegador (los <strong className="text-sky-300">tres puntos ⋮</strong> en la esquina superior o inferior).
                        </p>
                      </div>
                      <div className="flex items-start gap-3">
                        <span className="w-5 h-5 rounded-full bg-sky-500/20 text-sky-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                          2
                        </span>
                        <p>
                          Selecciona <strong className="text-sky-300">"Instalar aplicación"</strong> o <strong className="text-sky-300">"Agregar a la pantalla principal"</strong>.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Ventajas destacadas */}
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.08] text-center">
              <div className="p-2 rounded-xl bg-black/40">
                <span className="text-xs">⚡</span>
                <p className="text-[10px] text-slate-300 font-medium mt-1">Carga Rápida</p>
              </div>
              <div className="p-2 rounded-xl bg-black/40">
                <span className="text-xs">📱</span>
                <p className="text-[10px] text-slate-300 font-medium mt-1">Sin Barras</p>
              </div>
              <div className="p-2 rounded-xl bg-black/40">
                <span className="text-xs">🔒</span>
                <p className="text-[10px] text-slate-300 font-medium mt-1">Ligera (&lt;2MB)</p>
              </div>
            </div>

            <button
              onClick={() => setIsInstallModalOpen(false)}
              className="w-full py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] transition"
            >
              Cerrar
            </button>
          </div>
        </div>
        </ViewportPortal>
      )}

    </div>
  );
}