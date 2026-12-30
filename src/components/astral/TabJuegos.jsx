"use client";
import React, { useState, useEffect } from 'react';
import { TabLudoAstral } from './TabLudoAstral';
import { TabTriviaConectar } from './TabTriviaConectar';
import { TabEscobaZodia } from './TabEscobaZodia';
import { ChroniclesGame } from './rpg/ChroniclesGame';
import { ZodiaArenaOverlay } from '../arena/ZodiaArenaOverlay';
import { ZeliosOverlay } from '../zelios/ZeliosOverlay';
import { zeliosMusic } from '../../zelios/audio';
import { ElementIcon } from '../ui/ElementIcon';
import {
  getOrCreateHeroProfile,
  ZODIAC_HERO_CLASSES,
  ELEMENTAL_AFFINITIES,
  getZodiacIcon,
  isValidImageUrl,
} from './rpg/rpg-data';
import {
  Dices,
  Sparkles,
  Gamepad2,
  Trophy,
  ChevronRight,
  Zap,
  Coins,
  Swords,
  ExternalLink,
  Layers,
  MessageCircle,
  Shield,
} from 'lucide-react';

export const TabJuegos = ({ profile, initialGame = null, initialRoomCode = null, onGameActiveChange }) => {
  const [activeGame, setActiveGame] = useState(null);
  const [hero, setHero] = useState(null);
  const [packFilter, setPackFilter] = useState('all'); // 'all' | 'rpg' | 'casual'
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    setHero(getOrCreateHeroProfile(profile));
  }, [profile]);

  useEffect(() => {
    if (initialGame && ['zelios', 'chronicles', 'arena', 'ludo', 'trivia', 'escoba'].includes(initialGame)) {
      if (initialGame === 'zelios') zeliosMusic.unlock('menu');
      setActiveGame(initialGame);
      if (onGameActiveChange) onGameActiveChange(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGame]);

  useEffect(() => {
    return () => {
      if (onGameActiveChange) onGameActiveChange(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectGame = (gameId) => {
    if (gameId === 'zelios') {
      zeliosMusic.unlock('menu');
    }
    setActiveGame(gameId);
    if (onGameActiveChange) onGameActiveChange(!!gameId);
  };

  if (activeGame === 'ludo') {
    return (
      <div className="space-y-2">
        {initialRoomCode && (
          <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100">
            <span>
              Invitación recibida · Sala <strong className="font-mono text-white">{initialRoomCode}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(initialRoomCode).catch(() => {});
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2000);
              }}
              className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[11px] font-black text-black"
            >
              {copiedInvite ? 'Copiado' : 'Copiar código'}
            </button>
          </div>
        )}
        <TabLudoAstral profile={profile} onBack={() => handleSelectGame(null)} />
      </div>
    );
  }

  if (activeGame === 'trivia') {
    return <TabTriviaConectar profile={profile} onBack={() => handleSelectGame(null)} />;
  }

  if (activeGame === 'escoba') {
    return <TabEscobaZodia onBack={() => handleSelectGame(null)} />;
  }

  if (activeGame === 'chronicles') {
    return (
      <ChroniclesGame
        profile={profile}
        onBack={() => {
          handleSelectGame(null);
          setHero(getOrCreateHeroProfile(profile));
        }}
      />
    );
  }

  if (activeGame === 'arena') {
    return (
      <ZodiaArenaOverlay
        playerName={profile?.nombre_actual || profile?.user_name || ''}
        onBack={() => handleSelectGame(null)}
      />
    );
  }

  if (activeGame === 'zelios') {
    return (
      <ZeliosOverlay
        profile={profile}
        onHeroUpdated={() => setHero(getOrCreateHeroProfile(profile))}
        onBack={() => {
          handleSelectGame(null);
          setHero(getOrCreateHeroProfile(profile));
        }}
      />
    );
  }

  const heroSign = hero?.sign || profile?.sign || 'Capricornio';
  const heroClass = ZODIAC_HERO_CLASSES[heroSign] || ZODIAC_HERO_CLASSES['Aries'];
  const heroElem = hero?.element || heroClass?.element || 'Tierra';
  const elemMeta = ELEMENTAL_AFFINITIES[heroElem] || ELEMENTAL_AFFINITIES['Tierra'];
  const expPercent = hero ? Math.min(100, Math.round((hero.exp / Math.max(1, hero.expNext)) * 100)) : 0;
  const zeliosCleared = Array.isArray(hero?.zeliosClearedChapters) ? hero.zeliosClearedChapters.length : 0;
  const housesCleared = hero?.maxHouseCleared || 0;

  return (
    <div className="space-y-5 animate-fadeIn px-3 pb-24">
      {/* Cabecera minimalista Arcadia Astral */}
      <div className="glass-panel p-5 relative overflow-hidden bg-gradient-to-r from-cyan-950/30 via-purple-950/20 to-black/70 border border-cyan-500/20">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="mystic-font text-xl text-white flex items-center gap-2">
              <Gamepad2 className="text-cyan-400" size={21} /> ARCADIA ASTRAL
            </h3>
            <p className="text-xs text-gray-300 mt-1 font-light">
              Elige tu Pack RPG compartido o una partida casual rápida.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
            6 Juegos
          </span>
        </div>
      </div>

      {/* SINTONIZADOR ASTRAL (Prioriza ZELIOS como resumen principal del personaje) */}
      {hero && (
        <div
          onClick={() => handleSelectGame('zelios')}
          className="glass-panel p-5 rounded-3xl border-2 border-cyan-300/60 hover:border-cyan-200 cursor-pointer transition-all bg-gradient-to-br from-[#062238] via-[#081326] to-[#1a0b2e] shadow-2xl relative overflow-hidden group"
        >
          <div className="pointer-events-none absolute -right-12 -bottom-12 h-40 w-40 rounded-full bg-cyan-400/15 blur-3xl" />

          <div className="flex items-center justify-between gap-3 relative z-10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div className={`w-16 h-16 rounded-2xl overflow-hidden border-2 ${elemMeta.border} bg-black flex items-center justify-center shadow-xl`}>
                  {isValidImageUrl(hero.avatarUrl) ? (
                    <img
                      src={hero.avatarUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getZodiacIcon(heroSign);
                        e.currentTarget.className = 'w-10 h-10 object-contain';
                      }}
                    />
                  ) : (
                    <img src={getZodiacIcon(heroSign)} alt="" loading="lazy" decoding="async" className="w-10 h-10 object-contain" />
                  )}
                </div>
                <div className="absolute -bottom-1 -right-1 px-1.5 py-[1px] rounded-md bg-cyan-400 text-black text-[9px] font-black font-mono shadow">
                  Nv.{hero.level}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <ElementIcon element={heroElem} size={16} className="border border-white/20" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                    {heroSign} · {heroElem}
                  </span>
                </div>
                <h4 className="mystic-font text-base sm:text-lg text-white font-bold truncate group-hover:text-cyan-200 transition-colors">
                  {hero.name}
                </h4>
                <div className="text-[11px] text-amber-300 font-mono font-bold flex items-center gap-1">
                  <Coins size={12} className="text-amber-400" /> {hero.polvoEstelar || 0} Polvo Estelar
                </div>
              </div>
            </div>

            <div className="w-10 h-10 shrink-0 rounded-2xl bg-cyan-400 text-black flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <ChevronRight size={20} />
            </div>
          </div>

          {/* Barra EXP compartida */}
          <div className="relative z-10 mt-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-gray-200 font-semibold flex items-center gap-1">
                <Zap size={12} className="text-cyan-400" /> Progreso del Héroe
              </span>
              <span className="text-cyan-300 font-mono font-bold">
                {hero.exp} / {hero.expNext} EXP ({expPercent}%)
              </span>
            </div>
            <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden p-0.5">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 rounded-full transition-all duration-500"
                style={{ width: `${expPercent}%` }}
              />
            </div>
          </div>

          {/* Resumen rápido RPG */}
          <div className="relative z-10 mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-black/35 border border-cyan-400/25 px-3 py-1.5 flex items-center justify-between">
              <span className="text-cyan-200 font-semibold">Zelios</span>
              <span className="font-mono font-black text-white">{zeliosCleared}/5 Cap.</span>
            </div>
            <div className="rounded-xl bg-black/35 border border-amber-400/25 px-3 py-1.5 flex items-center justify-between">
              <span className="text-amber-200 font-semibold">Chronicles</span>
              <span className="font-mono font-black text-white">{housesCleared}/12 Casas</span>
            </div>
          </div>

          <div className="relative z-10 mt-2.5 flex items-center justify-end text-[11px] font-black uppercase tracking-wider text-cyan-300">
            Entrar a Zelios <ChevronRight size={13} className="ml-0.5" />
          </div>
        </div>
      )}

      {/* Selector de Categorías (estilo Smash Bros) */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'all', label: 'Todo (6)' },
          { id: 'rpg', label: 'Pack RPG (3)' },
          { id: 'casual', label: 'Casuales (3)' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPackFilter(item.id)}
            className={`min-h-[42px] rounded-2xl border text-xs font-extrabold uppercase tracking-wider transition ${
              packFilter === item.id
                ? 'border-cyan-300 bg-cyan-500/20 text-white shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ==================== PACK RPG ASTRAL ==================== */}
      {(packFilter === 'all' || packFilter === 'rpg') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h4 className="mystic-font text-base text-white flex items-center gap-2">
              <Shield className="text-cyan-400" size={16} /> PACK RPG ASTRAL
            </h4>
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/80">
              Inventario y EXP compartidos
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. ZELIOS (Destacado principal) */}
            <div className="glass-panel p-5 border-2 border-cyan-300/70 hover:border-cyan-200 transition-all group relative overflow-hidden bg-gradient-to-br from-[#062238] via-[#0b132b] to-[#1a0b2e] flex flex-col justify-between sm:col-span-2">
              <div className="absolute top-3 right-3 bg-gradient-to-r from-cyan-300 to-violet-300 text-black text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                PRINCIPAL
              </div>
              <div>
                <div className="w-11 h-11 rounded-2xl bg-cyan-400/20 border border-cyan-300/50 flex items-center justify-center mb-3 text-cyan-200">
                  <Sparkles size={22} />
                </div>
                <h5 className="mystic-font text-xl text-white font-bold">
                  ZELIOS · CRÓNICAS TÁCTICAS
                </h5>
                <p className="text-xs text-gray-200 font-light mt-1 mb-4 leading-relaxed">
                  RPG táctico unificado con Mapa Estelar de 12 Casas, energía Zodia regenerativa, daño Físico vs. Elemental, Línea de Visión, Taller de Dax y 2→4 hechizos progresivos.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectGame('zelios')}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition"
                >
                  <Sparkles size={15} /> JUGAR ZELIOS
                </button>
                <a
                  href="/zodia/zelios"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:w-auto px-4 min-h-[46px] rounded-xl bg-white/5 hover:bg-white/10 border border-cyan-300/30 text-cyan-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5"
                >
                  <ExternalLink size={14} /> Pantalla completa
                </a>
              </div>
            </div>

            {/* 2. Chronicles of the Zodia */}
            <div className="glass-panel p-5 border border-amber-500/50 hover:border-amber-400 transition-all bg-gradient-to-b from-purple-950/35 to-black/90 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                    <Trophy size={20} />
                  </div>
                  <span className="font-mono text-[10px] font-bold text-amber-300">
                    {housesCleared}/12 Casas
                  </span>
                </div>
                <h5 className="mystic-font text-lg text-white font-bold">CHRONICLES OF THE ZODIA</h5>
                <p className="text-xs text-gray-300 font-light mt-1 mb-4">
                  Conquista las 12 Casas, forja reliquias y desata ataques de sinastría en pareja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectGame('chronicles')}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition"
              >
                <Sparkles size={15} /> JUGAR CRÓNICAS
              </button>
            </div>

            {/* 3. Zodia Arena */}
            <div className="glass-panel p-5 border border-sky-400/45 hover:border-sky-300 transition-all bg-gradient-to-b from-[#071525] to-black/90 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                    <Swords size={20} />
                  </div>
                  <span className="text-[10px] font-bold uppercase text-sky-300">Live / OBS</span>
                </div>
                <h5 className="mystic-font text-lg text-white font-bold">ZODIA ARENA</h5>
                <p className="text-xs text-gray-300 font-light mt-1 mb-4">
                  Arena táctica 2v2 o Todos vs Todos con IA y soporte para TikTok Live / OBS.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectGame('arena')}
                  className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 hover:brightness-110 transition"
                >
                  <Swords size={15} /> JUGAR
                </button>
                <a
                  href="/zodia/arena"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-sky-400/30 text-sky-200 flex items-center justify-center"
                  title="Modo OBS"
                >
                  <ExternalLink size={15} />
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== JUEGOS CASUALES ==================== */}
      {(packFilter === 'all' || packFilter === 'casual') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h4 className="mystic-font text-base text-white flex items-center gap-2">
              <Dices className="text-emerald-400" size={16} /> JUEGOS CASUALES
            </h4>
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Partidas rápidas
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Ludo Astral */}
            <div className="glass-panel p-5 border border-emerald-400/40 hover:border-emerald-300 transition-all bg-gradient-to-b from-emerald-950/25 to-black/85 flex flex-col justify-between">
              <div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mb-3 text-emerald-300">
                  <Dices size={22} />
                </div>
                <h5 className="mystic-font text-lg text-white font-bold">LUDO ASTRAL</h5>
                <p className="text-xs text-gray-300 font-light mt-1 mb-4">
                  Clásico tablero elemental de 4 facciones. Lanza el dado y conquista el Núcleo del Éter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectGame('ludo')}
                className="btn-mystic w-full min-h-[44px] rounded-xl text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <Sparkles size={15} /> ENTRAR AL TABLERO
              </button>
            </div>

            {/* Preguntados "Conectar" (Trivia Social) */}
            <div className="glass-panel p-5 border border-rose-400/45 hover:border-rose-300 transition-all bg-gradient-to-b from-rose-950/30 to-black/85 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300">
                    <MessageCircle size={20} />
                  </div>
                  <span className="bg-rose-500/20 border border-rose-400/30 text-rose-200 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Puente a Chat
                  </span>
                </div>
                <h5 className="mystic-font text-lg text-white font-bold">PREGUNTADOS «CONECTAR»</h5>
                <p className="text-xs text-gray-300 font-light mt-1 mb-4">
                  Trivia de astrología y rompehielos. Envía tu resultado directo al chat de tus vínculos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectGame('trivia')}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-rose-400 to-fuchsia-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition"
              >
                <Sparkles size={15} /> JUGAR TRIVIA
              </button>
            </div>

            {/* La Escoba Zodia */}
            <div className="glass-panel p-5 border border-amber-400/45 hover:border-amber-300 transition-all bg-gradient-to-b from-amber-950/25 to-black/85 flex flex-col justify-between sm:col-span-2">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                    <Layers size={20} />
                  </div>
                  <span className="bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Cartas · Suma 15
                  </span>
                </div>
                <h5 className="mystic-font text-lg text-white font-bold">LA ESCOBA ZODIA</h5>
                <p className="text-xs text-gray-300 font-light mt-1 mb-4">
                  Clásico juego de cartas con baraja de 40 cartas elementales (Soles, Mareas, Cristales y Plumas). Limpia la mesa y busca el 7 de Fuego.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectGame('escoba')}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition"
              >
                <Sparkles size={15} /> REPARTIR CARTAS
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
