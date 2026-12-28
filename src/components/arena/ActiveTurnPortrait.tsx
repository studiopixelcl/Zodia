"use client";

import React, { useState } from "react";
import { Shield } from "lucide-react";
import type { GameMode, UnitState } from "@/src/types/game";
import { CHARACTER_ASSETS } from "@/src/game/assets-manifest";
import { SIGNS } from "@/src/game/signs";

interface ActiveTurnPortraitProps {
  unit: UnitState;
  mode: GameMode;
  onTide: boolean;
}

export function ActiveTurnPortrait({ unit, mode, onTide }: ActiveTurnPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const def = SIGNS[unit.sign];
  const asset = CHARACTER_ASSETS[unit.sign];
  const showPortraitImg = asset.enabled && !imgFailed;
  const isSolar = unit.team === "solaris";
  const isAstral = unit.team === "astral";
  const factionColor = isSolar ? "#fbbf24" : isAstral ? "#38bdf8" : def.accent;
  const factionLabel = mode === "ffa" ? "LIBRE" : isSolar ? "SOLAR" : "ASTRAL";

  return (
    <div
      className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border p-0.5 sm:h-[60px] sm:w-[60px]"
      style={{
        borderColor: `${asset.portraitFallback.ring}aa`,
        boxShadow: `0 0 22px ${asset.portraitFallback.glow}`,
        background: `linear-gradient(145deg, ${asset.portraitFallback.gradientFrom}, ${asset.portraitFallback.gradientTo})`,
      }}
      title={`${def.name} · ${def.role}`}
    >
      {/* Subtle breathing orbital ring inside the portrait frame */}
      <div
        className="pointer-events-none absolute inset-1 rounded-xl border border-dashed opacity-45"
        style={{ borderColor: factionColor }}
      />

      {showPortraitImg ? (
        <img
          src={asset.portrait}
          alt={def.name}
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-[13px] object-cover object-top"
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center rounded-[13px]">
          {/* Decorative constellation lines & stars */}
          <svg
            viewBox="0 0 64 64"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
            aria-hidden="true"
          >
            <polyline
              points={asset.portraitFallback.constellationDots.map((d) => `${d.x},${d.y}`).join(" ")}
              fill="none"
              stroke={def.accent}
              strokeWidth="0.9"
              strokeOpacity="0.45"
            />
            {asset.portraitFallback.constellationDots.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={factionColor} opacity="0.85" />
            ))}
          </svg>

          {/* Zodiac crest glyph */}
          <span
            className="relative z-10 text-2xl font-bold leading-none text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.45)] sm:text-[27px]"
            style={{ textShadow: `0 0 14px ${def.accent}` }}
          >
            {def.glyph}
          </span>
        </div>
      )}

      {/* Corner faction micro-badge */}
      <span
        className="absolute right-1 bottom-1 rounded px-1 py-px text-[7px] font-bold tracking-wider uppercase"
        style={{
          color: "#05070b",
          backgroundColor: factionColor,
        }}
      >
        {factionLabel.slice(0, 3)}
      </span>

      {/* Active shield or tide aura indicator pip */}
      {unit.shield > 0 && (
        <span
          className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 py-px text-[8px] font-semibold text-emerald-300 tabular-nums"
          title={`Escudo: ${unit.shield}`}
        >
          <Shield className="h-2 w-2" />
          {unit.shield}
        </span>
      )}
      {!unit.shield && onTide && (
        <span
          className="absolute top-1 left-1 h-2 w-2 rounded-full bg-teal-300 shadow-[0_0_6px_#2dd4bf]"
          title="Sobre Marea"
        />
      )}
    </div>
  );
}
