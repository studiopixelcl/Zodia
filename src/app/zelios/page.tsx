"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import { ZeliosGame } from "@/src/components/zelios/ZeliosGame";

export default function ZeliosPage() {
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiFetch("/api/profile");
        if (res.ok) {
          const data = await res.json();
          if (active && data && typeof data === "object") {
            setProfile(data.profile || data);
            return;
          }
        }
      } catch {
        // Fallback offline/local
      }
      try {
        const raw = localStorage.getItem("zodia_user_profile");
        if (raw && active) setProfile(JSON.parse(raw));
      } catch {
        // Sin perfil local
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#030712]">
      <div className="safe-top safe-x flex shrink-0 items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#060d1c]/95 pb-2 backdrop-blur-md">
        <Link
          href="/dashboard?tab=juegos"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:border-cyan-400/40 hover:bg-cyan-400/15"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver</span>
        </Link>

        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-200">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>Zelios</span>
        </div>

        <div className="w-[78px]" />
      </div>

      <div className="safe-bottom min-h-0 flex-1 overflow-hidden">
        <ZeliosGame profile={profile} />
      </div>
    </div>
  );
}
