"use client";
import React, { useState } from 'react';
import { 
  Calendar, BookOpen, Heart, Briefcase, Coins, Sparkles, 
  ChevronRight, Compass, ArrowLeft, Eye, Star, Info, ChevronDown, Shield
} from 'lucide-react';
import { 
  zodiacData, ZODIAC_SYMBOLS, ZODIAC_COMPREHENSIVE_READINGS,
  TREE_OF_LIFE_SEFIROT, getTemporalForecast, calculateAstralProfile
} from '../../lib/astrology';
import { ZodiacBadge } from './ZodiacBadge';
import { ElementIcon } from '../ui/ElementIcon';
import { ReadingTTSButton } from '../ui/ReadingTTSButton';
import { MandalaAstral } from './MandalaAstral';
import { DailyTransits } from './DailyTransits';
import { DailyCosmicCapsule } from './DailyCosmicCapsule';
import { UniversalSynastryCalculator } from './UniversalSynastryCalculator';
import { TarotThreeCardSpread } from './TarotThreeCardSpread';
import { CosmicWeeklyCalendar } from './CosmicWeeklyCalendar';

const LECTURAS_CATEGORIES = [
  {
    id: 'hoy',
    title: 'Hoy & Clima Astral',
    shortDesc: 'Energía de hoy, luna, tránsitos en vivo y los próximos 7 días.',
    badge: 'Día a día',
    icon: Compass,
    border: 'border-cyan-400/40 hover:border-cyan-300/70',
    gradient: 'from-cyan-950/60 via-[#0a1326] to-[#060913]',
    iconBg: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300',
    accent: 'text-cyan-300',
    defaultItem: 'transitos',
    items: [
      {
        id: 'transitos',
        label: 'Tránsitos',
        icon: Compass,
        hint: 'Cómo influyen el Sol, la Luna y los planetas hoy en tu energía personal.'
      },
      {
        id: 'calendario',
        label: '7 Días',
        icon: Calendar,
        hint: 'Calendario semanal en tiempo real para planificar tus mejores momentos.'
      },
      {
        id: 'carta',
        label: 'Carta Hoy',
        icon: Star,
        hint: 'Mensaje corto del día para empezar con claridad e intención.'
      }
    ]
  },
  {
    id: 'perfil_astral',
    title: 'Pronóstico & Tu Signo',
    shortDesc: 'Amor, trabajo y dinero para tu signo, más guía de los 12 signos.',
    badge: 'Personal',
    icon: Sparkles,
    border: 'border-amber-400/40 hover:border-amber-300/70',
    gradient: 'from-amber-950/40 via-[#151222] to-[#060913]',
    iconBg: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
    accent: 'text-amber-300',
    defaultItem: 'pronostico',
    items: [
      {
        id: 'pronostico',
        label: 'Pronóstico',
        icon: Calendar,
        hint: 'Guía diaria, semanal, mensual y anual en amor, trabajo, dinero y energía.'
      },
      {
        id: 'signo',
        label: '12 Signos',
        icon: Sparkles,
        hint: 'Características, fortalezas y consejos de tu signo y cualquiera de los 12.'
      }
    ]
  },
  {
    id: 'oraculo',
    title: 'Compatibilidad & Tarot',
    shortDesc: 'Calcula afinidad con alguien o realiza una tirada de 3 cartas.',
    badge: 'Interactivo',
    icon: Heart,
    border: 'border-pink-400/40 hover:border-pink-300/70',
    gradient: 'from-pink-950/40 via-[#181028] to-[#060913]',
    iconBg: 'bg-pink-500/15 border-pink-400/35 text-pink-300',
    accent: 'text-pink-300',
    defaultItem: 'sinastria',
    items: [
      {
        id: 'sinastria',
        label: 'Sinastría',
        icon: Heart,
        hint: 'Sinastría: compara tu signo y fecha con otra persona para ver compatibilidad real.'
      },
      {
        id: 'tarot_3',
        label: 'Tarot (3)',
        icon: Sparkles,
        hint: 'Tirada de 3 cartas: una mirada simbólica a tu pasado, presente y próximo paso.'
      }
    ]
  },
  {
    id: 'mapas',
    title: 'Mapa Natal & Cábala',
    shortDesc: 'Explora tu rueda astral interactiva y tu Árbol de la Vida.',
    badge: 'Profundo',
    icon: Eye,
    border: 'border-violet-400/40 hover:border-violet-300/70',
    gradient: 'from-violet-950/50 via-[#11102a] to-[#060913]',
    iconBg: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
    accent: 'text-violet-300',
    defaultItem: 'mandala',
    items: [
      {
        id: 'mandala',
        label: 'Mandala',
        icon: Eye,
        hint: 'Mandala Natal: representación visual de las energías y posiciones clave de tu carta.'
      },
      {
        id: 'arbol',
        label: 'Árbol Vida',
        icon: BookOpen,
        hint: 'Cábala: mapa de 10 cualidades (Sefirot) conectado a tu número de Camino de Vida.'
      }
    ]
  }
];

function findCategoryForSection(sectionId) {
  return LECTURAS_CATEGORIES.find(c => c.items.some(i => i.id === sectionId)) || LECTURAS_CATEGORIES[0];
}

// Coordenadas SVG precisas de las Sefirot del Árbol de la Vida (viewBox: 0 0 400 540)
const SEFIROT_COORDS = [
  { num: 1,  name: "Kéter",    x: 200, y: 45,  hebrew: "כתר" },
  { num: 2,  name: "Jojmá",    x: 315, y: 105, hebrew: "חכמה" },
  { num: 3,  name: "Biná",     x: 85,  y: 105, hebrew: "בינה" },
  { num: 11, name: "Da'at",    x: 200, y: 155, hebrew: "דעת", isDaat: true },
  { num: 4,  name: "Jésed",    x: 315, y: 210, hebrew: "חסד" },
  { num: 5,  name: "Gevurá",   x: 85,  y: 210, hebrew: "גבורה" },
  { num: 6,  name: "Tiféret",  x: 200, y: 275, hebrew: "תפארת" },
  { num: 7,  name: "Netzaj",   x: 315, y: 375, hebrew: "נצח" },
  { num: 8,  name: "Hod",      x: 85,  y: 375, hebrew: "הוד" },
  { num: 9,  name: "Yesod",    x: 200, y: 435, hebrew: "יסוד" },
  { num: 10, name: "Maljut",   x: 200, y: 505, hebrew: "מלכות" },
];

// Los 22 Senderos conectores del Árbol de la Vida
const TREE_PATHS = [
  [200, 45, 315, 105],  // Keter - Chokmah
  [200, 45, 85, 105],   // Keter - Binah
  [200, 45, 200, 275],  // Keter - Tiferet
  [315, 105, 85, 105],  // Chokmah - Binah
  [315, 105, 315, 210], // Chokmah - Chesed
  [315, 105, 200, 275], // Chokmah - Tiferet
  [85, 105, 85, 210],   // Binah - Gevurah
  [85, 105, 200, 275],  // Binah - Tiferet
  [315, 210, 85, 210],  // Chesed - Gevurah
  [315, 210, 200, 275], // Chesed - Tiferet
  [315, 210, 315, 375], // Chesed - Netzach
  [85, 210, 200, 275],  // Gevurah - Tiferet
  [85, 210, 85, 375],   // Gevurah - Hod
  [200, 275, 315, 375], // Tiferet - Netzach
  [200, 275, 85, 375],  // Tiferet - Hod
  [200, 275, 200, 435], // Tiferet - Yesod
  [315, 375, 85, 375],  // Netzach - Hod
  [315, 375, 200, 435], // Netzach - Yesod
  [315, 375, 200, 505], // Netzach - Malkuth
  [85, 375, 200, 435],  // Hod - Yesod
  [85, 375, 200, 505],  // Hod - Malkuth
  [200, 435, 200, 505]  // Yesod - Malkuth
];

export const TabOraculo = ({ profile }) => {
  // Vista actual: null = Menú principal de categorías | string = sección activa
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [mainSection, setMainSection] = useState(null);
  const [showGuide, setShowGuide] = useState(false);

  // Período de pronóstico: 'diario' | 'semanal' | 'mensual' | 'anual'
  const [forecastPeriod, setForecastPeriod] = useState('diario');
  const [dailyTopic, setDailyTopic] = useState('amor'); // 'amor' | 'dinero' | 'familia' | 'trabajo' | 'energia'

  // Datos base del perfil activo
  const userSign = profile?.sign || 'Aries';
  const userElement = profile?.element || 'Fuego';
  const userLifePath = profile?.life_path_number || profile?.lifePath || 1;
  const userArchetype = profile?.archetype || 'Tu arquetipo astral';

  // Signo seleccionado para inspeccionar en la pestaña Signo (permite explorar otros signos)
  const [selectedSign, setSelectedSign] = useState(userSign);

  // Sefirá seleccionada para inspeccionar en el Árbol de la Vida
  const initialSefiraNum = userLifePath > 9 && userLifePath !== 11 && userLifePath !== 22 && userLifePath !== 33 
    ? (userLifePath % 9 || 9) 
    : userLifePath;
  const [inspectedSefira, setInspectedSefira] = useState(initialSefiraNum);

  // Pronóstico calculado
  const forecast = getTemporalForecast(userSign, userLifePath, forecastPeriod);

  // Lectura diaria directa y personalizada por interés (Signo + Elemento + Camino de Vida + día)
  const DAILY_TOPICS = [
    { id: 'amor', label: 'Amor', icon: Heart },
    { id: 'dinero', label: 'Dinero', icon: Coins },
    { id: 'familia', label: 'Familia', icon: Shield },
    { id: 'trabajo', label: 'Trabajo', icon: Briefcase },
    { id: 'energia', label: 'Energía', icon: Sparkles }
  ];
  const daySeed = Math.floor(Date.now() / 86_400_000);
  const dailyMessagesByTopic = {
    amor: [
      `Hoy ${userSign} (${userElement}) brilla cuando escucha con calma antes de responder. Con tu Camino ${userLifePath}, una conversación honesta abre espacio para una conexión más real.`,
      `La energía de hoy favorece los gestos pequeños pero auténticos. Como ${userSign}, evita suponer y pregunta lo que sientes: la claridad atrae afinidad genuina.`,
      `Buen día para bajar el ritmo y valorar quién suma paz a tu entorno. Tu lado ${userElement} te guiará para distinguir entre química pasajera y sintonía real.`
    ],
    dinero: [
      `Para ${userSign}, hoy conviene priorizar decisiones prácticas y revisar gastos pequeños antes de comprometer algo nuevo. Tu número ${userLifePath} favorece el orden.`,
      `Energía estable para planificar metas de mediano plazo. Evita compras impulsivas hoy; una pausa estratégica te dejará en mejor posición esta semana.`,
      `Buen momento para ordenar acuerdos, presupuestos o ideas que pueden generar ingresos extra desde tus talentos naturales de ${userElement}.`
    ],
    familia: [
      `Un mensaje corto o una llamada sin prisa puede fortalecer mucho un vínculo cercano hoy. Como ${userSign}, tu presencia vale más que cualquier consejo.`,
      `Si hubo roces recientes, hoy el clima astral favorece la empatía y los acuerdos sencillos. Escucha sin ponerte a la defensiva y cuida tu propia calma.`,
      `Día propicio para compartir una rutina simple con quienes te apoyan. Tu Camino ${userLifePath} invita a equilibrar el dar con el poner límites sanos.`
    ],
    trabajo: [
      `Como ${userSign}, hoy destacas al cerrar una tarea pendiente antes de abrir tres nuevas. Tu enfoque ${userElement} te dará ventaja si eliminas distracciones.`,
      `Buen día para proponer una mejora concreta o pedir feedback claro. Con Camino ${userLifePath}, la constancia hoy pesa más que la velocidad.`,
      `Organiza tu jornada por prioridad real y delega lo que no depende de ti. Una conversación breve puede destrabar un proyecto que parecía detenido.`
    ],
    energia: [
      `Tu cuerpo y tu mente piden ritmo consciente hoy. Como ${userElement}, alternar movimiento suave con 10 minutos de silencio recargará tu foco.`,
      `Buen momento para soltar pendientes mentales que no dependen de ti hoy. Hidratarte, dormir a buena hora y bajar pantallas potenciarán la claridad de ${userSign}.`,
      `Energía favorable para empezar un hábito pequeño y sostenido. Usa tu intuición de Camino ${userLifePath} para decir "no" a lo que hoy te desgasta.`
    ]
  };
  const topicIdx = DAILY_TOPICS.findIndex((t) => t.id === dailyTopic);
  const dailyReadingText = (dailyMessagesByTopic[dailyTopic] || dailyMessagesByTopic.amor)[(daySeed + topicIdx + Number(userLifePath || 1)) % 3];

  // Lectura del signo seleccionado
  const signReading = ZODIAC_COMPREHENSIVE_READINGS[selectedSign] || ZODIAC_COMPREHENSIVE_READINGS.Aries;

  // Información de la Sefirá inspeccionada
  const sefiraData = TREE_OF_LIFE_SEFIROT[inspectedSefira] || TREE_OF_LIFE_SEFIROT[1];

  const openCategory = (cat) => {
    setActiveCategoryId(cat.id);
    setMainSection(cat.defaultItem);
  };

  const openSectionDirect = (sectionId) => {
    const cat = findCategoryForSection(sectionId);
    setActiveCategoryId(cat.id);
    setMainSection(sectionId);
  };

  const backToMenu = () => {
    setActiveCategoryId(null);
    setMainSection(null);
  };

  const activeCategory = activeCategoryId
    ? LECTURAS_CATEGORIES.find(c => c.id === activeCategoryId) || findCategoryForSection(mainSection)
    : null;
  const activeItemMeta = activeCategory?.items.find(i => i.id === mainSection) || null;

  return (
    <div className="space-y-4 sm:space-y-5 animate-fadeIn pb-20 px-2 sm:px-4 max-w-2xl mx-auto">

      {/* ── VISTA 1: MENÚ PRINCIPAL DE LECTURAS (CLARO, SIN PESTAÑAS CORTADAS) ── */}
      {!mainSection ? (
        <div className="space-y-4">
          {/* Tarjeta personalizada de tu Signo */}
          <div className="relative overflow-hidden rounded-3xl border border-cyan-400/35 bg-gradient-to-br from-[#071d33] via-[#091224] to-[#170c2b] p-5 shadow-xl">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-cyan-400/15 blur-3xl" />
            <div className="relative z-10 flex items-center gap-3.5">
              <div className="shrink-0">
                <ZodiacBadge sign={userSign} size="lg" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <ElementIcon element={userElement} size={18} className="border border-white/20" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    Tu perfil astral · {userElement}
                  </span>
                </div>
                <h2 className="mystic-font text-xl sm:text-2xl font-bold text-white leading-tight mt-0.5">
                  Lecturas para {userSign}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 truncate">
                  Camino de Vida <strong className="text-amber-300">{userLifePath}</strong> · {userArchetype}
                </p>
              </div>
            </div>

            {/* Lectura del Día segmentada por interés + Audio TTS */}
            <div className="relative z-10 mt-4 pt-3.5 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {DAILY_TOPICS.map((topic) => {
                  const TIcon = topic.icon;
                  const active = dailyTopic === topic.id;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setDailyTopic(topic.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                        active
                          ? 'bg-cyan-400/20 border-cyan-300/60 text-cyan-100'
                          : 'bg-black/35 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <TIcon size={12} />
                      <span>{topic.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5 space-y-2.5">
                <p className="text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                  {dailyReadingText}
                </p>
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/5">
                  <ReadingTTSButton
                    text={`Lectura de ${dailyTopic} para ${userSign}. ${dailyReadingText}`}
                    label="Escuchar lectura"
                  />
                  <span className="text-[10px] text-slate-400 font-mono">
                    {userSign} · Camino {userLifePath}
                  </span>
                </div>
              </div>
            </div>

            {/* Acceso directo de 1 toque a tránsitos completos */}
            <button
              type="button"
              onClick={() => openSectionDirect('transitos')}
              className="relative z-10 mt-3 w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 text-[#05070e] font-black text-xs uppercase tracking-wider px-4 flex items-center justify-between hover:brightness-110 active:scale-[0.99] transition shadow-lg"
            >
              <span className="flex items-center gap-2">
                <Compass size={16} />
                <span>Ver tránsitos completos de hoy</span>
              </span>
              <ChevronRight size={17} />
            </button>
          </div>

          {/* Menú principal: 4 categorías grandes y autoexplicativas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LECTURAS_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => openCategory(cat)}
                  className={`group text-left rounded-3xl border bg-gradient-to-br p-4 sm:p-5 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex flex-col justify-between min-h-[152px] ${cat.border} ${cat.gradient}`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${cat.iconBg}`}>
                      <Icon size={20} />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/10 text-slate-200">
                      {cat.badge}
                    </span>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="text-base sm:text-lg font-bold text-white flex items-center justify-between gap-1">
                      <span>{cat.title}</span>
                      <ChevronRight size={16} className={`${cat.accent} group-hover:translate-x-0.5 transition-transform shrink-0`} />
                    </h3>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      {cat.shortDesc}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/[0.08] flex flex-wrap gap-1.5">
                    {cat.items.map((sub) => (
                      <span
                        key={sub.id}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-black/40 text-slate-200 border border-white/10"
                      >
                        {sub.label}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Guía rápida opcional para todo público */}
          <div className="rounded-2xl border border-white/10 bg-[#070d1c]/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide(v => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-bold text-slate-200 hover:bg-white/[0.03] transition"
            >
              <span className="flex items-center gap-2">
                <Info size={15} className="text-cyan-400 shrink-0" />
                <span>¿Nuevo en astrología? Qué significa cada concepto</span>
              </span>
              <ChevronDown size={16} className={`text-slate-400 transition-transform ${showGuide ? 'rotate-180' : ''}`} />
            </button>

            {showGuide && (
              <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] text-slate-300 border-t border-white/5 animate-fadeIn">
                <div className="rounded-xl bg-black/35 p-3 border border-white/5">
                  <strong className="text-cyan-300 block mb-0.5">Signo Solar ({userSign})</strong>
                  Tu esencia principal y cómo expresas tu personalidad en el día a día.
                </div>
                <div className="rounded-xl bg-black/35 p-3 border border-white/5">
                  <strong className="text-emerald-300 block mb-0.5">Elemento ({userElement})</strong>
                  Tu forma de conectar: Fuego (acción), Tierra (calma), Aire (mente), Agua (emoción).
                </div>
                <div className="rounded-xl bg-black/35 p-3 border border-white/5">
                  <strong className="text-amber-300 block mb-0.5">Camino de Vida ({userLifePath})</strong>
                  Número calculado con tu fecha de nacimiento que refleja tu propósito y aprendizajes.
                </div>
                <div className="rounded-xl bg-black/35 p-3 border border-white/5">
                  <strong className="text-pink-300 block mb-0.5">Sinastría & Tránsitos</strong>
                  La sinastría mide compatibilidad con alguien; los tránsitos muestran el clima del cielo hoy.
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── VISTA 2: SUBMENÚ DE CATEGORÍA + LECTURA ACTIVA ── */
        <div className="space-y-3.5 animate-fadeIn">
          <div className="rounded-3xl border border-white/10 bg-[#070d1c]/95 p-3.5 sm:p-4 space-y-3">
            {/* Barra superior con botón Volver claro + signo activo */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={backToMenu}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400/40 text-xs font-bold text-white flex items-center gap-1.5 transition shrink-0"
              >
                <ArrowLeft size={15} />
                <span>Lecturas</span>
              </button>

              <div className="min-w-0 text-right">
                <div className="text-xs font-extrabold text-white truncate">
                  {activeCategory?.title}
                </div>
                <div className="text-[10px] text-cyan-300 flex items-center justify-end gap-1">
                  <span>{ZODIAC_SYMBOLS[userSign]} {userSign}</span>
                  <span>·</span>
                  <span>{userElement}</span>
                </div>
              </div>
            </div>

            {/* Submenú limpio en grid (100% visible, nunca cortado) */}
            {activeCategory && (
              <div className={`grid gap-1.5 ${activeCategory.items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {activeCategory.items.map((sub) => {
                  const SubIcon = sub.icon;
                  const active = mainSection === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setMainSection(sub.id)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all border ${
                        active
                          ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#05070e] border-cyan-300 shadow-md'
                          : 'bg-black/40 text-slate-300 border-white/10 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <SubIcon size={13} className="shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Explicación breve de qué es esta lectura */}
            {activeItemMeta?.hint && (
              <div className="flex items-start gap-2 rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[11px] text-slate-300 leading-snug">
                <Info size={13} className="text-cyan-400 shrink-0 mt-0.5" />
                <span>{activeItemMeta.hint}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN: SINASTRÍA LIBRE / ESPEJO DE RESONANCIA         ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'sinastria' && (
        <UniversalSynastryCalculator profile={profile} />
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN: TIRADA SAGRADA DE 3 CARTAS DEL TAROT           ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'tarot_3' && (
        <TarotThreeCardSpread profile={profile} />
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN: CARTA GUÍA DIARIA & CLIMA                      ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'carta' && (
        <DailyCosmicCapsule profile={profile} />
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN: CALENDARIO EN TIEMPO REAL & SEMANA ASTRAL      ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'calendario' && (
        <CosmicWeeklyCalendar profile={profile} />
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN A: TRÁNSITOS DIARIOS PERSONALIZADOS (HOY)        ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'transitos' && (
        <div className="space-y-4 animate-fadeIn">
          <DailyTransits profile={profile} />
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── SECCIÓN B: MANDALA / RUEDA ASTRAL SVG INTERACTIVA        ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'mandala' && (
        <MandalaAstral profile={profile} />
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── 1. SECCIÓN: PRONÓSTICO TEMPORAL (DIARIO / SEMANAL / MES / AÑO) ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'pronostico' && (
        <div className="space-y-4 animate-fadeIn">
          
          {/* Selector de escala de tiempo */}
          <div className="flex items-center justify-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/[0.06] overflow-x-auto">
            {[
              { id: 'diario',  label: 'Diario' },
              { id: 'semanal', label: 'Semanal' },
              { id: 'mensual', label: 'Mensual' },
              { id: 'anual',   label: 'Anual' }
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setForecastPeriod(p.id)}
                className={`flex-1 min-w-[70px] py-1.5 px-3 rounded-lg text-xs font-medium transition-all text-center ${
                  forecastPeriod === p.id 
                    ? 'bg-white/10 text-white font-bold border border-sky-400/40 shadow-sm' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Banner de Contexto del Período */}
          <div className="glass-panel p-5 rounded-2xl border border-sky-500/20 bg-gradient-to-r from-sky-500/[0.05] via-indigo-500/[0.05] to-transparent">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[10px] font-bold text-sky-400 uppercase tracking-widest">
                {forecast.subtitle}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                {forecast.timeframe}
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-1">
              Guía para {userSign} • Camino de Vida {userLifePath}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed italic">
              "{forecast.data.keyAdvice}"
            </p>
          </div>

          {/* Tarjetas de Ámbitos: Amor, Trabajo, Dinero, Vitalidad */}
          <div className="grid grid-cols-1 gap-3.5">
            
            {/* Amor & Vínculos */}
            <div className="card-clean p-4 sm:p-5 border border-white/[0.06] hover:border-rose-400/30 transition-all">
              <div className="flex items-center gap-2 mb-2 text-rose-300">
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                  <Heart size={15} className="text-rose-400" />
                </div>
                <h4 className="text-sm font-bold text-white">Amor & Vínculos</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {forecast.data.love}
              </p>
            </div>

            {/* Trabajo & Carrera */}
            <div className="card-clean p-4 sm:p-5 border border-white/[0.06] hover:border-sky-400/30 transition-all">
              <div className="flex items-center gap-2 mb-2 text-sky-300">
                <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
                  <Briefcase size={15} className="text-sky-400" />
                </div>
                <h4 className="text-sm font-bold text-white">Trabajo & Proyectos</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {forecast.data.work}
              </p>
            </div>

            {/* Dinero & Finanzas */}
            <div className="card-clean p-4 sm:p-5 border border-white/[0.06] hover:border-amber-400/30 transition-all">
              <div className="flex items-center gap-2 mb-2 text-amber-300">
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                  <Coins size={15} className="text-amber-400" />
                </div>
                <h4 className="text-sm font-bold text-white">Dinero & Prosperidad</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {forecast.data.money}
              </p>
            </div>

            {/* Bienestar & Energía */}
            <div className="card-clean p-4 sm:p-5 border border-white/[0.06] hover:border-emerald-400/30 transition-all">
              <div className="flex items-center gap-2 mb-2 text-emerald-300">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <Compass size={15} className="text-emerald-400" />
                </div>
                <h4 className="text-sm font-bold text-white">Energía & Bienestar</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {forecast.data.energy}
              </p>
            </div>

          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── 2. SECCIÓN: ENCICLOPEDIA EXHAUSTIVA DEL SIGNO ZODIACAL ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'signo' && (
        <div className="space-y-4 animate-fadeIn">
          
          {/* Selector horizontal de los 12 signos */}
          <div className="card-clean p-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2 px-1">
              Explorar Signos Zodiacales:
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {zodiacData.slice(0, 12).map((item) => {
                const isSelected = selectedSign === item.sign;
                const isUserSign = userSign === item.sign;
                return (
                  <button
                    key={item.sign}
                    onClick={() => setSelectedSign(item.sign)}
                    className={`shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs transition-all ${
                      isSelected
                        ? 'bg-sky-500 text-black font-bold shadow-sm'
                        : 'bg-black/40 text-slate-300 hover:text-white hover:bg-white/[0.05] border border-white/[0.05]'
                    }`}
                  >
                    <span>{ZODIAC_SYMBOLS[item.sign]}</span>
                    <span>{item.sign}</span>
                    {isUserSign && <span className="text-[9px] text-amber-300 font-bold">•</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarjeta de Encabezado del Signo */}
          <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] text-center relative overflow-hidden">
            <div className="flex flex-col items-center justify-center">
              <ZodiacBadge sign={selectedSign} size="xl" className="mb-3" />
              <h3 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                <span>{selectedSign}</span>
                <span className="text-sky-400 text-lg">{ZODIAC_SYMBOLS[selectedSign]}</span>
              </h3>
              <p className="text-xs text-sky-300 font-medium mt-1">
                {selectedSign === userSign ? '★ Tu Signo Solar Natal' : 'Lectura de Signo'}
              </p>
            </div>

            {/* Ficha técnica del signo */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5 pt-4 border-t border-white/[0.08] text-left">
              <div className="p-2 rounded-xl bg-black/30">
                <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Elemento</span>
                <span className="text-xs font-bold text-amber-300">
                  {zodiacData.find(z => z.sign === selectedSign)?.element || 'Astros'}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-black/30">
                <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Luz Principal</span>
                <span className="text-xs font-bold text-sky-300 truncate block">
                  {zodiacData.find(z => z.sign === selectedSign)?.luz.split(',')[0] || 'Claridad'}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-black/30">
                <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Sombra a Observar</span>
                <span className="text-xs font-bold text-rose-300 truncate block">
                  {zodiacData.find(z => z.sign === selectedSign)?.sombra.split(',')[0] || 'Atención'}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-black/30">
                <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Polaridad</span>
                <span className="text-xs font-bold text-slate-200">
                  {['Fuego', 'Aire'].includes(zodiacData.find(z => z.sign === selectedSign)?.element) ? 'Emisora (+)' : 'Receptiva (-)'}
                </span>
              </div>
            </div>
          </div>

          {/* Desglose Exhaustivo: Psicología, Amor, Trabajo, Dinero, Sombra */}
          <div className="space-y-3.5">
            
            {/* Psicología & Visión de Mundo */}
            <div className="card-clean p-5 border border-white/[0.06]">
              <div className="flex items-center gap-2 mb-2 text-sky-400 font-bold text-sm">
                <Compass size={16} />
                <span>Psicología y Dinámica de Pensamiento</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {signReading.psychology}
              </p>
            </div>

            {/* Amor, Citas y Relaciones */}
            <div className="card-clean p-5 border border-white/[0.06]">
              <div className="flex items-center gap-2 mb-2 text-rose-400 font-bold text-sm">
                <Heart size={16} />
                <span>En el Amor, Citas y Pareja</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {signReading.love}
              </p>
            </div>

            {/* Profesión, Trabajo y Vocación */}
            <div className="card-clean p-5 border border-white/[0.06]">
              <div className="flex items-center gap-2 mb-2 text-sky-400 font-bold text-sm">
                <Briefcase size={16} />
                <span>En el Trabajo, Profesión y Liderazgo</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {signReading.work}
              </p>
            </div>

            {/* Dinero y Manejo Financiero */}
            <div className="card-clean p-5 border border-white/[0.06]">
              <div className="flex items-center gap-2 mb-2 text-amber-400 font-bold text-sm">
                <Coins size={16} />
                <span>En el Dinero, Ahorro e Inversión</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {signReading.money}
              </p>
            </div>

            {/* Trabajo de Sombra y Madurez */}
            <div className="card-clean p-5 border border-indigo-500/20 bg-indigo-500/[0.03]">
              <div className="flex items-center gap-2 mb-2 text-indigo-400 font-bold text-sm">
                <Shield size={16} />
                <span>Reto de Crecimiento & Trabajo de Sombra</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-normal">
                {signReading.shadowWork}
              </p>
            </div>

          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ── 3. SECCIÓN: NUMEROLOGÍA & EL ÁRBOL DE LA VIDA (SEFIROT) ── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {mainSection === 'arbol' && (
        <div className="space-y-4 animate-fadeIn">
          
          {/* Tarjeta de Resumen Numerológico del Usuario */}
          <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] text-center">
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest block mb-1">
              Numerología Cabalística
            </span>
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-3xl font-extrabold text-amber-400 my-2">
              {userLifePath}
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">
              {TREE_OF_LIFE_SEFIROT[userLifePath]?.title || `Camino de Vida ${userLifePath}`}
            </h3>
            <p className="text-xs text-sky-300 font-medium mt-1">
              Sefirá regente en tu mapa: <span className="font-bold underline">{TREE_OF_LIFE_SEFIROT[userLifePath]?.sefira}</span> ({TREE_OF_LIFE_SEFIROT[userLifePath]?.hebrew})
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto mt-2">
              {TREE_OF_LIFE_SEFIROT[userLifePath]?.pillar}
            </p>
          </div>

          {/* Diagrama Interactivo SVG del Árbol de la Vida */}
          <div className="card-clean p-4 sm:p-6 text-center border border-white/[0.08] relative">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-bold text-white">Mapa del Árbol de la Vida</span>
              <span className="text-[10px] text-slate-400">Pulsa cualquier esfera para leer</span>
            </div>

            <div className="relative w-full max-w-[320px] sm:max-w-[380px] mx-auto bg-black/40 rounded-2xl p-4 border border-white/[0.05]">
              <svg viewBox="0 0 400 540" className="w-full h-auto select-none">
                <defs>
                  <filter id="sefiraGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="6" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <linearGradient id="activeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                </defs>

                {/* 22 Senderos conectores */}
                {TREE_PATHS.map(([x1, y1, x2, y2], idx) => (
                  <line
                    key={idx}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(255, 255, 255, 0.12)"
                    strokeWidth="2"
                    strokeDasharray={idx % 3 === 0 ? "4 4" : "none"}
                  />
                ))}

                {/* 10 Sefirot (+ Da'at) interactivas */}
                {SEFIROT_COORDS.map((sefira) => {
                  const isUserActive = sefira.num === userLifePath || (sefira.num === 10 && userLifePath === 9);
                  const isCurrentInspected = sefira.num === inspectedSefira;
                  const radius = sefira.isDaat ? 18 : 23;

                  return (
                    <g
                      key={sefira.num}
                      onClick={() => setInspectedSefira(sefira.num)}
                      className="cursor-pointer transition-transform duration-300 hover:scale-110"
                      style={{ transformOrigin: `${sefira.x}px ${sefira.y}px` }}
                    >
                      {/* Aura pulsante si es la Sefirá activa del usuario */}
                      {isUserActive && (
                        <circle
                          cx={sefira.x}
                          cy={sefira.y}
                          r={radius + 8}
                          fill="none"
                          stroke="url(#activeGrad)"
                          strokeWidth="2"
                          opacity="0.7"
                          className="animate-pulse"
                          filter="url(#sefiraGlow)"
                        />
                      )}

                      {/* Esfera base */}
                      <circle
                        cx={sefira.x}
                        cy={sefira.y}
                        r={radius}
                        fill={isCurrentInspected ? "#1e293b" : "#0c0e1a"}
                        stroke={isCurrentInspected ? "#38BDF8" : isUserActive ? "#F59E0B" : "rgba(255,255,255,0.25)"}
                        strokeWidth={isCurrentInspected ? 2.5 : 1.5}
                      />

                      {/* Letra hebrea o número */}
                      <text
                        x={sefira.x}
                        y={sefira.y - 2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isCurrentInspected ? "#38BDF8" : isUserActive ? "#F59E0B" : "#F8FAFC"}
                        fontSize={sefira.isDaat ? "10" : "12"}
                        fontWeight="bold"
                        fontFamily="serif"
                      >
                        {sefira.hebrew}
                      </text>

                      {/* Nombre latino de la Sefirá */}
                      <text
                        x={sefira.x}
                        y={sefira.y + 11}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isCurrentInspected ? "#FFFFFF" : "rgba(255,255,255,0.6)"}
                        fontSize="8"
                        fontWeight="600"
                        letterSpacing="0.05em"
                      >
                        {sefira.name}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Leyenda del gráfico */}
              <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-white/[0.06] text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full border border-amber-400 bg-amber-400/20 inline-block" />
                  Tu Sefirá Natal
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full border border-sky-400 bg-sky-400/20 inline-block" />
                  Seleccionada
                </span>
              </div>
            </div>
          </div>

          {/* Ficha Detallada de la Sefirá Inspeccionada */}
          <div className="glass-panel p-6 rounded-3xl border border-sky-500/20 space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <span className="text-[10px] text-sky-400 uppercase tracking-widest font-bold block">
                  {sefiraData.pillar}
                </span>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <span>{sefiraData.sefira} ({sefiraData.hebrew})</span>
                  <span className="text-sm font-normal text-slate-400">— {sefiraData.title}</span>
                </h3>
              </div>
              <span className="px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold text-xs">
                Nº {inspectedSefira}
              </span>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed font-normal">
              {sefiraData.meaning}
            </p>

            {/* Bloques de la Sefirá en la vida real */}
            <div className="grid grid-cols-1 gap-3 pt-2">
              
              {/* Misión de Alma */}
              <div className="card-clean p-4 border border-white/[0.06]">
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                  Misión de Alma & Propósito
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {sefiraData.soulMission}
                </p>
              </div>

              {/* En el Amor */}
              <div className="card-clean p-4 border border-white/[0.06]">
                <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider block mb-1">
                  En el Amor & Relaciones Afectivas
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {sefiraData.love}
                </p>
              </div>

              {/* En el Trabajo */}
              <div className="card-clean p-4 border border-white/[0.06]">
                <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-1">
                  En el Trabajo & Profesión
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {sefiraData.work}
                </p>
              </div>

              {/* En el Dinero */}
              <div className="card-clean p-4 border border-white/[0.06]">
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                  En el Dinero & Prosperidad
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {sefiraData.money}
                </p>
              </div>

              {/* Rectificación Kármica (Tikún) */}
              <div className="card-clean p-4 border border-indigo-500/30 bg-indigo-500/[0.04]">
                <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block mb-1">
                  Tikún (Aprendizaje Kármico & Rectificación)
                </span>
                <p className="text-xs text-slate-300 leading-relaxed italic">
                  "{sefiraData.tikun}"
                </p>
              </div>

            </div>
          </div>

        </div>
      )}

    </div>
  );
};
