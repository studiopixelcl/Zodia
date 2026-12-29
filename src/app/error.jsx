'use client';

import React, { useEffect } from 'react';
import { RefreshCw, Home, Sparkles } from 'lucide-react';

export default function AppError({ error, reset }) {
  useEffect(() => {
    console.error('[Zodia Error Boundary]:', error);
  }, [error]);

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center bg-[#060913] text-slate-100 p-5">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0c1122]/85 backdrop-blur-xl p-7 text-center space-y-5 shadow-2xl">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
          <Sparkles size={26} />
        </div>

        <div className="space-y-1.5">
          <h2 className="mystic-font text-xl font-bold text-white">
            Hubo una pequeña turbulencia astral
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Esta vista encontró un error inesperado. Tu cuenta y tus datos están seguros.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => reset?.()}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-[#05070e] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition"
          >
            <RefreshCw size={14} /> Reintentar
          </button>
          <a
            href="/zodia/dashboard"
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 transition"
          >
            <Home size={14} /> Inicio
          </a>
        </div>
      </div>
    </div>
  );
}
