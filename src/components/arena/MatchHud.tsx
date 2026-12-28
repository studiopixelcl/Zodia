"use client";

import React from "react";
import {
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { GameMode, MatchState } from "@/src/types/game";
import { CLIMATE_META } from "@/src/game/signs";

interface MatchHudProps {
  state: MatchState;
  livePanelOpen: boolean;
  autoPlay: boolean;
  autoSpeed: 1 | 2 | 3;
  soundEnabled: boolean;
  turnTimerEnabled: boolean;
  turnTimerDuration: 15 | 30 | 45 | 60;
  transparentBg: boolean;
  scores: { solaris: number; astral: number };
  onToggleLivePanel: () => void;
  onToggleAutoPlay: () => void;
  onCycleAutoSpeed: () => void;
  onToggleTurnTimer: () => void;
  onCycleTurnTimerDuration: () => void;
  onToggleSound: () => void;
  onOpenHelp: () => void;
  onToggleTransparent: () => void;
  onToggleMode: (mode: GameMode) => void;
  onReset: () => void;
}

export function MatchHud({
  state,
  livePanelOpen,
  autoPlay,
  autoSpeed,
  soundEnabled,
  turnTimerEnabled,
  turnTimerDuration,
  transparentBg,
  scores,
  onToggleLivePanel,
  onToggleAutoPlay,
  onCycleAutoSpeed,
  onToggleTurnTimer,
  onCycleTurnTimerDuration,
  onToggleSound,
  onOpenHelp,
  onToggleTransparent,
  onToggleMode,
  onReset,
}: MatchHudProps) {
  const climate = CLIMATE_META[state.climate];
  const heroes = state.units.filter((u) => !u.isDecoy);
  const solarUnits = heroes.filter((u) => u.team === "solaris");
  const astralUnits = heroes.filter((u) => u.team === "astral");
  const solarHp = solarUnits.reduce((acc, u) => acc + (u.alive ? u.hp : 0), 0);
  const solarMax = Math.max(1, solarUnits.reduce((acc, u) => acc + u.maxHp, 0));
  const astralHp = astralUnits.reduce((acc, u) => acc + (u.alive ? u.hp : 0), 0);
  const astralMax = Math.max(1, astralUnits.reduce((acc, u) => acc + u.maxHp, 0));

  return (
    <header className="glass-panel flex min-h-[54px] shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4 lg:flex-nowrap">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.18)]">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold tracking-[0.14em] text-white uppercase">
              Zodia Arena
            </h1>
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium tracking-wider text-slate-300 uppercase tabular-nums">
              R{state.roundNumber} · T{state.turnNumber}
            </span>
            {state.mode === "duo" && (scores.solaris > 0 || scores.astral > 0) && (
              <span
                className="rounded-full border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] font-bold tracking-wide tabular-nums"
                title="Victorias de esta sesión (Solar vs Astral)"
              >
                <span className="text-amber-300">{scores.solaris}</span>
                <span className="mx-1 text-slate-500">-</span>
                <span className="text-sky-300">{scores.astral}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: climate.accent }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: climate.accent }}
              />
              {climate.name}
            </span>
            {state.climateTurnsLeft > 0 && (
              <span className="tabular-nums text-slate-500">({state.climateTurnsLeft}r)</span>
            )}
          </div>
        </div>
      </div>

      {/* Faction status bar (2v2) + Trama Astral global meter */}
      <div className="hidden items-center gap-3 xl:flex">
        {state.mode === "duo" && (
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
                Solar
              </span>
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300 transition-all duration-300"
                  style={{ width: `${Math.round((solarHp / solarMax) * 100)}%` }}
                />
              </div>
            </div>
            <span className="text-[9px] text-slate-500">VS</span>
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-300"
                  style={{ width: `${Math.round((astralHp / astralMax) * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
                Astral
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-[10px] tracking-[0.14em] text-slate-400 uppercase">
            Trama
          </span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800/90">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-white transition-all duration-300"
              style={{ width: `${state.astralWeave}%` }}
            />
          </div>
          <span className="w-8 text-right text-[11px] font-medium text-cyan-300 tabular-nums">
            {state.astralWeave}%
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onToggleMode(state.mode === "duo" ? "ffa" : "duo")}
          title="Alternar modo 2v2 / Todos vs Todos"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/40 hover:bg-cyan-400/10"
        >
          <Swords className="h-3.5 w-3.5 text-cyan-300" />
          <span>{state.mode === "duo" ? "2v2" : "FFA"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleAutoPlay}
          title="Auto-Batalla IA para stream"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
            autoPlay
              ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-200"
              : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
          }`}
        >
          {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{autoPlay ? "Auto ON" : "Auto"}</span>
        </button>

        {autoPlay && (
          <button
            type="button"
            onClick={onCycleAutoSpeed}
            title="Cambiar velocidad de Auto-Batalla IA (1x / 2x / 3x)"
            className="inline-flex h-8 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2 text-[11px] font-bold text-cyan-200 tabular-nums transition hover:bg-cyan-500/25"
          >
            {autoSpeed}x
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTurnTimer}
          title={turnTimerEnabled ? "Desactivar tiempo límite por turno" : "Activar tiempo límite por turno"}
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
            turnTimerEnabled
              ? "border-amber-400/55 bg-amber-500/15 text-amber-200"
              : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{turnTimerEnabled ? "Timer ON" : "Timer"}</span>
        </button>

        {turnTimerEnabled && (
          <button
            type="button"
            onClick={onCycleTurnTimerDuration}
            title="Cambiar duración del turno (15s / 30s / 45s / 60s)"
            className="inline-flex h-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 px-2 text-[11px] font-bold text-amber-200 tabular-nums transition hover:bg-amber-500/25"
          >
            {turnTimerDuration}s
          </button>
        )}

        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? "Silenciar efectos de sonido" : "Activar efectos de sonido"}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
            soundEnabled
              ? "border-white/10 bg-white/5 text-cyan-300 hover:border-cyan-400/40 hover:bg-cyan-400/10"
              : "border-white/10 bg-white/5 text-slate-500 hover:text-slate-300"
          }`}
        >
          {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          title="Guía rápida de mecánicas y comandos"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-200"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleTransparent}
          title="Fondo transparente para OBS Browser Source"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
            transparentBg
              ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
              : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">OBS</span>
        </button>

        <button
          type="button"
          onClick={onToggleLivePanel}
          title="Mostrar/ocultar panel Live (Tecla H)"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
            livePanelOpen
              ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
              : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
          }`}
        >
          {livePanelOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Live [H]</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          title="Reiniciar partida (R)"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-white/25 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
