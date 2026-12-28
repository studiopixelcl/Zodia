"use client";

import React from "react";
import { Radio, Sparkles, Waves, Wind, X, Zap } from "lucide-react";
import { SIGN_ORDER, SIGNS } from "@/src/game/signs";

interface ArenaHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ArenaHelpModal({ isOpen, onClose }: ArenaHelpModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070b]/80 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel slim-scroll relative max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#080d16]/95 p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-bold tracking-wider text-white uppercase">
              Guía Rápida · Trama Astral
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Cerrar guía"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Recursos */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
              <Zap className="h-3.5 w-3.5" /> Pulso
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-300">
              Energía para lanzar habilidades. Se recarga cada turno (+1 extra sobre casillas con Tensión).
            </p>
          </div>
          <div className="rounded-xl border border-sky-400/20 bg-sky-400/10 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Wind className="h-3.5 w-3.5" /> Deriva e Inercia
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-300">
              Casillas de movimiento. Avanzar 2+ en línea recta activa <strong>Inercia</strong> y potencia ataques.
            </p>
          </div>
          <div className="rounded-xl border border-teal-400/20 bg-teal-400/10 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-200">
              <Waves className="h-3.5 w-3.5" /> Resonancia
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-300">
              Las casillas con 3 pips de Tensión detonan <strong>+25% de efecto</strong> al lanzar una habilidad.
            </p>
          </div>
        </div>

        {/* Los 4 signos */}
        <h3 className="mt-4 mb-2 text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
          Signos Fundadores
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SIGN_ORDER.map((signId) => {
            const def = SIGNS[signId];
            return (
              <div
                key={signId}
                className="rounded-xl border bg-white/[0.03] p-2.5"
                style={{ borderColor: `${def.accent}40` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-sm font-bold text-white"
                      style={{ background: def.accentSoft }}
                    >
                      {def.glyph}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-white">{def.name}</div>
                      <div className="text-[10px] text-slate-400">{def.role}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {def.maxHp} HP
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-slate-300">
                  <strong style={{ color: def.accent }}>{def.passive.name}:</strong>{" "}
                  {def.passive.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Comandos Live y Atajos */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-200">
              <Radio className="h-3.5 w-3.5" /> TikTok Live / Chat
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-300">
              Votos: <code className="text-cyan-200">!leo !capri !geminis !piscis</code>
              <br />
              Climas: <code className="text-amber-200">!clima solar|bruma|aurora|despejado</code>
              <br />
              Regalos: Rosa (Solar), Corazón (Bruma), Galaxia (Aurora). Todos son <strong>simétricos</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="text-xs font-semibold text-slate-200">Atajos de Teclado</div>
            <div className="mt-1 grid grid-cols-2 gap-y-1 text-[10.5px] text-slate-300">
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">M</kbd> Mover</span>
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">A</kbd> Atacar (0 pulso)</span>
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">1 / 2</kbd> Habilidades</span>
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">E / Espacio</kbd> Pasar</span>
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">H</kbd> Panel Live</span>
              <span><kbd className="rounded bg-white/10 px-1 text-[10px]">R</kbd> Reiniciar</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
