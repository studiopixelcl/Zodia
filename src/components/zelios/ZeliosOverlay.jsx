"use client";

import React from "react";
import { ArrowLeft, ExternalLink, Sparkles } from "lucide-react";
import { ViewportPortal } from "../ui/ViewportPortal";
import { ZeliosGame } from "./ZeliosGame";
import "@/src/styles/arena.css";

export function ZeliosOverlay({ onBack, profile = null, onHeroUpdated = null }) {
  return (
    <ViewportPortal>
      <div className="arena-scope fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#030712]">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#060d1c]/95 px-3 py-2 backdrop-blur-md">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a Juegos</span>
          </button>

          <div className="hidden items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-200 sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span>Zelios · Crónicas Tácticas</span>
          </div>

          <a
            href="/zodia/zelios"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
            title="Abrir Zelios en pantalla completa"
          >
            <span>Pantalla completa</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <ZeliosGame profile={profile} onHeroUpdated={onHeroUpdated || undefined} />
        </div>
      </div>
    </ViewportPortal>
  );
}
