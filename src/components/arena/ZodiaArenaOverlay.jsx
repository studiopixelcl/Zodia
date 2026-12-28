"use client";

import React from "react";
import { ArrowLeft, ExternalLink, Swords } from "lucide-react";
import { ViewportPortal } from "../ui/ViewportPortal";
import { ZodiaArenaApp } from "./ZodiaArenaApp";
import "@/src/styles/arena.css";

export function ZodiaArenaOverlay({ onBack, playerName = "" }) {
  return (
    <ViewportPortal>
      <div className="arena-scope fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#05070b]">
        {/* Barra superior de navegación de regreso al Dashboard de Zodia (safe-area iPhone) */}
        <div className="safe-top safe-x flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#070a12]/95 pb-2 backdrop-blur-md">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:border-cyan-400/40 hover:bg-cyan-400/15"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </button>

          <div className="hidden items-center gap-1.5 text-xs font-semibold tracking-wider text-cyan-300 uppercase sm:flex">
            <Swords className="h-3.5 w-3.5" />
            <span>Zodia Arena · Trama Astral</span>
          </div>

          <a
            href="/zodia/arena"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
            title="Abrir en vista independiente limpia para OBS / TikTok Live"
          >
            <span>Modo OBS</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Lienzo táctico a pantalla completa */}
        <div className="safe-bottom min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
          <ZodiaArenaApp embedded playerName={playerName} />
        </div>
      </div>
    </ViewportPortal>
  );
}
