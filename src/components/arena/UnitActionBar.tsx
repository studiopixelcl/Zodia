"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock, Crosshair, Info, Move, Shield, Sparkles, Waves, Wind, Zap } from "lucide-react";
import type { ActionPreview, MatchState, UnitState } from "@/src/types/game";
import { SIGNS } from "@/src/game/signs";
import { canBasicAttack, canUseAbility, getBasicAttackStats, getTileEffect } from "@/src/game/engine";
import type { InteractionMode } from "./ArenaCanvas";
import { ActiveTurnPortrait } from "./ActiveTurnPortrait";

interface UnitActionBarProps {
  state: MatchState;
  activeUnit: UnitState | undefined;
  mode: InteractionMode;
  selectedPreview: ActionPreview | null;
  turnTimerEnabled: boolean;
  turnTimerDuration: number;
  turnSecondsLeft: number | null;
  onSelectMode: (mode: InteractionMode) => void;
  onEndTurn: () => void;
}

export function UnitActionBar({
  state,
  activeUnit,
  mode,
  selectedPreview,
  turnTimerEnabled,
  turnTimerDuration,
  turnSecondsLeft,
  onSelectMode,
  onEndTurn,
}: UnitActionBarProps) {
  const heroes = state.units.filter((u) => !u.isDecoy);
  const [passiveOpen, setPassiveOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPassiveOpen(false);
  }, [activeUnit?.id]);

  useEffect(() => {
    if (!passiveOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPassiveOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPassiveOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [passiveOpen]);

  const attackStats = activeUnit ? getBasicAttackStats(activeUnit.sign) : null;
  const attackCheck = activeUnit ? canBasicAttack(state, activeUnit) : { ok: false };
  const timerUrgent = turnTimerEnabled && turnSecondsLeft !== null && turnSecondsLeft <= 5;
  const timerPct =
    turnTimerEnabled && turnSecondsLeft !== null && turnTimerDuration > 0
      ? Math.max(0, Math.min(100, (turnSecondsLeft / turnTimerDuration) * 100))
      : 0;

  return (
    <section className="flex shrink-0 flex-col gap-2">
      {/* Turn order / 4 Zodiac Sign compact cards (altura fija para que el tablero no salte) */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {state.turnOrder.map((unitId) => {
          const unit = heroes.find((u) => u.id === unitId);
          if (!unit) return null;
          const def = SIGNS[unit.sign];
          const isActive = unit.id === state.activeUnitId && state.phase === "active";
          const votes = state.signVotes[unit.sign] ?? 0;
          const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / unit.maxHp) * 100)));
          const isSolar = unit.team === "solaris";
          const isAstral = unit.team === "astral";
          const factionColor = isSolar ? "#fbbf24" : isAstral ? "#38bdf8" : def.accent;
          const factionLabel = state.mode === "ffa" ? "LIBRE" : isSolar ? "SOLAR" : "ASTRAL";

          return (
            <div
              key={unit.id}
              className={`glass-panel relative min-h-[70px] overflow-hidden rounded-xl px-2.5 py-2 transition ${
                !unit.alive ? "opacity-40 grayscale" : ""
              }`}
              style={{
                borderColor: isActive ? def.accent : `${factionColor}33`,
                boxShadow: isActive ? `0 0 18px ${def.accentSoft}` : undefined,
              }}
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                style={{
                  background: factionColor,
                  opacity: isActive ? 1 : 0.45,
                }}
              />

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                    style={{ background: def.accentSoft, border: `1px solid ${def.accent}70` }}
                  >
                    {def.glyph}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-white">
                      {def.name}
                    </div>
                    <div className="flex items-center gap-1 text-[9px] tracking-wider uppercase">
                      <span style={{ color: factionColor }}>{factionLabel}</span>
                      {votes > 0 && (
                        <span className="font-semibold text-cyan-300 tabular-nums">
                          · {votes}♥
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className="text-[11px] font-semibold text-slate-100">
                    {unit.hp}
                    <span className="text-[9px] text-slate-500">/{unit.maxHp}</span>
                  </div>
                  <div className="flex h-3 items-center justify-end gap-0.5 text-[9px] font-medium text-emerald-300">
                    {unit.shield > 0 && (
                      <>
                        <Shield className="h-2.5 w-2.5" />
                        {unit.shield}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${hpPct}%`, backgroundColor: def.accent }}
                />
              </div>

              <div className="mt-1 h-3 truncate text-[9px] text-slate-400">
                {unit.featuredSupporter ? (
                  <>
                    Apoyo: <span className="text-slate-200">{unit.featuredSupporter}</span>
                  </>
                ) : (
                  <span className="opacity-45">{def.role.split("·")[0].trim()}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Unit command deck */}
      {activeUnit && state.phase === "active" && (
        <div className="glass-panel flex flex-col gap-2.5 rounded-2xl p-3 sm:p-3.5">
          {/* Barra superior compacta: retrato + recursos + reloj de turno */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <ActiveTurnPortrait
                key={activeUnit.id}
                unit={activeUnit}
                mode={state.mode}
                onTide={Boolean(getTileEffect(state, activeUnit.pos, "tide"))}
              />

              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold tracking-wide text-white uppercase">
                    {activeUnit.name}
                  </span>
                  {state.mode === "duo" && (
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                      style={{
                        color: activeUnit.team === "solaris" ? "#fcd34d" : "#7dd3fc",
                        background:
                          activeUnit.team === "solaris"
                            ? "rgba(251,191,36,0.14)"
                            : "rgba(56,189,248,0.14)",
                      }}
                    >
                      {activeUnit.team === "solaris" ? "Solar" : "Astral"}
                    </span>
                  )}
                  {activeUnit.status.focusTurns > 0 && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200 uppercase">
                      Foco
                    </span>
                  )}
                  {activeUnit.status.refluxTurns > 0 && (
                    <span className="rounded bg-sky-400/20 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200 uppercase">
                      Reflujo
                    </span>
                  )}
                  {activeUnit.inertiaSteps >= 1 && (
                    <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-orange-300 uppercase">
                      Inercia
                    </span>
                  )}
                  {activeUnit.status.freeStepReady && (
                    <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-300 uppercase">
                      Paso 0
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Trama Astral resource pills */}
                  <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-cyan-200">
                      <Zap className="h-3 w-3 text-cyan-300" />
                      <strong>{activeUnit.pulso}</strong>/{activeUnit.maxPulso}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 text-sky-200">
                      <Wind className="h-3 w-3 text-sky-300" />
                      <strong>{activeUnit.deriva}</strong>/{activeUnit.maxDeriva}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-teal-400/25 bg-teal-400/10 px-2 py-0.5 text-teal-200">
                      <Waves className="h-3 w-3 text-teal-300" />
                      <strong>{activeUnit.tension}</strong>/{activeUnit.maxTension}
                    </span>
                  </div>

                  {/* Passive trigger with hover/click popover */}
                  <div ref={popoverRef} className="relative inline-block">
                    <button
                      type="button"
                      onClick={() => setPassiveOpen((v) => !v)}
                      onMouseEnter={() => setPassiveOpen(true)}
                      onMouseLeave={() => setPassiveOpen(false)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
                    >
                      <Info className="h-3 w-3 text-cyan-300" />
                      <span>{SIGNS[activeUnit.sign].passive.name}</span>
                    </button>

                    {passiveOpen && (
                      <div
                        role="tooltip"
                        className="absolute bottom-full left-0 z-40 mb-2 w-64 rounded-xl border border-cyan-400/35 bg-[#080d16]/95 p-2.5 text-left shadow-2xl backdrop-blur-md"
                      >
                        <div
                          className="text-[11px] font-semibold"
                          style={{ color: SIGNS[activeUnit.sign].accent }}
                        >
                          {SIGNS[activeUnit.sign].glyph} {SIGNS[activeUnit.sign].passive.name}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                          {SIGNS[activeUnit.sign].passive.description}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Indicador fijo de tiempo de turno (cuando está activado) */}
            {turnTimerEnabled && turnSecondsLeft !== null && (
              <div
                className={`flex min-w-[116px] flex-col gap-1 rounded-xl border px-3 py-1.5 ${
                  timerUrgent
                    ? "border-rose-400/70 bg-rose-500/15 text-rose-200 animate-pulse"
                    : "border-amber-400/35 bg-amber-500/10 text-amber-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider opacity-85">
                    <Clock className="h-3 w-3" /> Turno
                  </span>
                  <span>{turnSecondsLeft}s</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      timerUrgent ? "bg-rose-400" : "bg-amber-400"
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 5 botones grandes y cómodos: Mover, Atacar, Hab 1, Hab 2, Pasar */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {/* 1. Mover */}
            <button
              type="button"
              onClick={() => onSelectMode("move")}
              className={`flex min-h-[68px] flex-col justify-between rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] sm:min-h-[76px] ${
                mode === "move"
                  ? "border-cyan-400 bg-cyan-400/20 text-white shadow-[0_0_18px_rgba(34,211,238,0.22)]"
                  : "border-white/10 bg-white/[0.04] text-slate-200 hover:border-cyan-400/40 hover:bg-cyan-400/10"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1 text-xs font-bold sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <Move className="h-4 w-4 shrink-0 text-cyan-300" /> Mover
                </span>
                <span className="rounded bg-white/10 px-1 py-[1px] text-[9px] text-slate-300">M</span>
              </div>
              <span className="text-[11px] font-medium text-cyan-200/90 tabular-nums">
                {activeUnit.deriva + (activeUnit.status.freeStepReady ? 1 : 0)} casillas
              </span>
            </button>

            {/* 2. Ataque Básico Universal (0 pulso · todas las piezas) */}
            <button
              type="button"
              disabled={!attackCheck.ok}
              onClick={() => onSelectMode("attack")}
              title={attackStats ? `${attackStats.name}: ${attackStats.baseDamage} daño base (0 pulso, 1 vez por turno)` : "Ataque básico"}
              className={`flex min-h-[68px] flex-col justify-between rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[76px] ${
                mode === "attack"
                  ? "border-rose-400 bg-rose-500/25 text-white shadow-[0_0_18px_rgba(251,113,133,0.28)]"
                  : "border-rose-400/30 bg-rose-500/10 text-rose-100 hover:border-rose-400/60 hover:bg-rose-500/20"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1 text-xs font-bold sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <Crosshair className="h-4 w-4 shrink-0 text-rose-300" /> Atacar
                </span>
                <span className="rounded bg-white/10 px-1 py-[1px] text-[9px] text-rose-200">A</span>
              </div>
              <div className="flex w-full items-center justify-between text-[10.5px] tabular-nums">
                <span className="font-semibold text-rose-200">
                  {attackCheck.ok ? "0 pulso" : "Usado"}
                </span>
                {attackStats && (
                  <span className="text-slate-300">
                    {attackStats.baseDamage}d · {attackStats.minRange}-{attackStats.maxRange}
                  </span>
                )}
              </div>
            </button>

            {/* 3 y 4. Habilidades del Signo */}
            {([0, 1] as const).map((idx) => {
              const ability = SIGNS[activeUnit.sign].abilities[idx];
              const check = canUseAbility(state, activeUnit, idx);
              const cd = activeUnit.cooldowns[ability.id] ?? 0;
              const isSelected = mode === `ability-${idx}`;
              const accent = SIGNS[activeUnit.sign].accent;

              return (
                <button
                  key={ability.id}
                  type="button"
                  disabled={!check.ok}
                  onClick={() => onSelectMode(`ability-${idx}` as InteractionMode)}
                  title={ability.description}
                  className={`flex min-h-[68px] flex-col justify-between rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[76px] ${
                    isSelected
                      ? "bg-white/15 text-white"
                      : "border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/30 hover:bg-white/[0.08]"
                  }`}
                  style={{
                    borderColor: isSelected ? accent : undefined,
                    boxShadow: isSelected ? `0 0 18px ${SIGNS[activeUnit.sign].accentSoft}` : undefined,
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-1 text-xs font-bold sm:text-[13px]">
                    <span className="truncate">{ability.shortLabel}</span>
                    <span className="rounded bg-white/10 px-1 py-[1px] text-[9px] text-slate-300">
                      {idx + 1}
                    </span>
                  </div>
                  <div className="flex w-full items-center justify-between gap-1 text-[10.5px] tabular-nums">
                    <span className="font-semibold text-cyan-300">{ability.pulsoCost} pulso</span>
                    {cd > 0 ? (
                      <span className="font-semibold text-amber-300">CD {cd}</span>
                    ) : (
                      <span className="text-slate-300">
                        {ability.minRange}-{ability.maxRange}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {/* 5. Pasar Turno */}
            <button
              type="button"
              onClick={onEndTurn}
              className="col-span-2 flex min-h-[54px] flex-col justify-between rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-white/10 to-cyan-500/10 px-3.5 py-2.5 text-left text-white transition hover:border-cyan-400/60 hover:bg-cyan-400/20 active:scale-[0.98] sm:col-span-1 sm:min-h-[76px]"
            >
              <div className="flex w-full items-center justify-between gap-1 text-xs font-bold sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  Pasar <ArrowRight className="h-4 w-4 text-cyan-300" />
                </span>
                <span className="rounded bg-white/10 px-1 py-[1px] text-[9px] text-slate-200">E</span>
              </div>
              <span className="text-[10.5px] text-cyan-100/80">+pulso · sig. turno</span>
            </button>
          </div>
        </div>
      )}

      {/* Ranura fija (h-6) para la vista previa: evita que el tablero salte al mover el mouse */}
      <div className="flex h-6 items-center gap-2 overflow-hidden px-2 text-[11px] text-slate-300">
        {selectedPreview?.valid ? (
          <>
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            {selectedPreview.estimatedDamage !== undefined && (
              <span className="font-semibold text-amber-300 tabular-nums">
                ~{selectedPreview.estimatedDamage} daño
              </span>
            )}
            {selectedPreview.estimatedHeal !== undefined && (
              <span className="font-semibold text-teal-300 tabular-nums">
                +{selectedPreview.estimatedHeal} HP retardado
              </span>
            )}
            {selectedPreview.estimatedShield !== undefined && selectedPreview.estimatedShield > 0 && (
              <span className="font-semibold text-emerald-300 tabular-nums">
                +{selectedPreview.estimatedShield} escudo
              </span>
            )}
            {selectedPreview.pushPreview && (
              <span className="text-orange-300">
                {selectedPreview.pushPreview.collision ? "Choque (+6)" : "Empuje"}
              </span>
            )}
            {selectedPreview.swapPreview && (
              <span className="text-sky-300">Intercambio</span>
            )}
            {selectedPreview.resonanceBonus && (
              <span className="rounded bg-cyan-400/20 px-1.5 py-[1px] text-[10px] font-semibold text-cyan-200 uppercase">
                Resonancia +25%
              </span>
            )}
          </>
        ) : (
          <span className="truncate text-[10.5px] text-slate-400/80">
            {mode === "move"
              ? "Toca una casilla cian para moverte o un enemigo para atacarlo directamente."
              : mode === "attack"
              ? "Elige un objetivo en rojo para ejecutar tu ataque básico (0 pulso)."
              : "Elige una casilla marcada para lanzar la habilidad seleccionada (Esc para cancelar)."}
          </span>
        )}
      </div>
    </section>
  );
}
