"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Swords } from "lucide-react";
import { ZodiaArenaApp } from "@/src/components/arena/ZodiaArenaApp";

export default function ArenaPage() {
  const [isObs, setIsObs] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("obs") === "1" || params.get("transparent") === "1") {
      setIsObs(true);
    }
  }, []);

  if (isObs) {
    return <ZodiaArenaApp />;
  }

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#05070b]">
      <div className="safe-top safe-x flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#070a12]/95 pb-2 backdrop-blur-md">
        <Link
          href="/dashboard?tab=juegos"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:border-cyan-400/40 hover:bg-cyan-400/15"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver</span>
        </Link>

        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-300">
          <Swords className="h-3.5 w-3.5" />
          <span>Zodia Arena</span>
        </div>

        <div className="w-[78px]" />
      </div>

      <div className="safe-bottom min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        <ZodiaArenaApp embedded />
      </div>
    </div>
  );
}
