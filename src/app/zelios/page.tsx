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
      <div className="flex shrink-0 items-center justify-between border-b border-cyan-500/20 bg-[#060d1c]/95 px-3 py-2 backdrop-blur-md">
        <Link
          href="/dashboard?tab=juegos"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-cyan-400/10"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Arcadia Astral
        </Link>

        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-200">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>Zelios · Crónicas Tácticas</span>
        </div>

        <div className="w-[100px]" />
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <ZeliosGame profile={profile} />
      </div>
    </div>
  );
}
