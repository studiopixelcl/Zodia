"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Coins,
  Gem,
  Hammer,
  RotateCcw,
  Shield,
  Sparkles,
  Sword,
  Trophy,
  X,
} from "lucide-react";
import { ViewportPortal } from "@/src/components/ui/ViewportPortal";
import {
  RARITIES,
  calculateItemPower,
} from "@/src/components/astral/rpg/rpg-data";
import { getItemEffectiveStats } from "@/src/components/astral/rpg/rpg-engine";
import { playArenaSfx } from "@/src/game/arena-sfx";
import type { ChapterRewardResult } from "@/src/zelios/engine";
import { getItemImageUrl } from "@/src/zelios/item-art";

interface GearItem extends Record<string, unknown> {
  id: string;
  name: string;
  type: "weapon" | "armor" | "relic";
  rarity: string;
  upgradeLevel?: number;
  desc?: string;
}

interface ZeliosVictoryModalProps {
  chapterTitle: string;
  rewards: ChapterRewardResult;
  hero: Record<string, unknown>;
  soundEnabled: boolean;
  onEquipItem: (item: GearItem) => void;
  onOpenWorkshop: () => void;
  onRetry: () => void;
  onCloseToChapters: () => void;
  nextChapterTitle?: string | null;
  onNextChapter?: () => void;
  firstWinBonusApplied?: boolean;
  questsAdvanced?: string[];
}

const RARITY_STYLES: Record<
  string,
  {
    border: string;
    bg: string;
    glow: string;
    badge: string;
    spark: string;
    label: string;
  }
> = {
  comun: {
    border: "border-slate-400/35",
    bg: "from-slate-800/70 to-slate-900/90",
    glow: "",
    badge: "bg-slate-600/40 text-slate-200",
    spark: "#94a3b8",
    label: "Común",
  },
  raro: {
    border: "border-cyan-400/70",
    bg: "from-cyan-950/80 via-[#0a1c30] to-slate-950",
    glow: "shadow-[0_0_24px_rgba(34,211,238,0.35)]",
    badge: "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40",
    spark: "#22d3ee",
    label: "Raro",
  },
  epico: {
    border: "border-purple-400/80",
    bg: "from-purple-950/85 via-[#181033] to-slate-950",
    glow: "shadow-[0_0_32px_rgba(168,85,247,0.5)]",
    badge: "bg-purple-500/25 text-purple-200 border border-purple-400/50",
    spark: "#c084fc",
    label: "Épico",
  },
  legendario: {
    border: "border-amber-300",
    bg: "from-amber-900/70 via-[#2a1a08] to-slate-950",
    glow: "shadow-[0_0_46px_rgba(251,191,36,0.68)]",
    badge: "bg-gradient-to-r from-amber-400 to-yellow-300 text-black font-black",
    spark: "#facc15",
    label: "Legendario",
  },
};

function slotIcon(type: string, className = "h-6 w-6") {
  if (type === "weapon") return <Sword className={`${className} text-rose-300`} />;
  if (type === "armor") return <Shield className={`${className} text-cyan-300`} />;
  return <Gem className={`${className} text-violet-300`} />;
}

function getStatBadges(item: GearItem) {
  const s = getItemEffectiveStats(item as never) as {
    hp: number;
    patk: number;
    matk: number;
    pdef: number;
    mdef: number;
    spd: number;
    crit: number;
  };
  const out: string[] = [];
  if (s.hp > 0) out.push(`+${s.hp} HP`);
  if (Math.max(s.patk, s.matk) > 0) out.push(`+${Math.max(s.patk, s.matk)} ATQ`);
  if (Math.max(s.pdef, s.mdef) > 0) out.push(`+${Math.max(s.pdef, s.mdef)} DEF`);
  if (s.spd > 0) out.push(`+${s.spd} VEL`);
  if (s.crit > 0) out.push(`+${Math.round(s.crit * 100)}% CRIT`);
  return out;
}

export function ZeliosVictoryModal({
  chapterTitle,
  rewards,
  hero,
  soundEnabled,
  onEquipItem,
  onOpenWorkshop,
  onRetry,
  onCloseToChapters,
  nextChapterTitle,
  onNextChapter,
  firstWinBonusApplied = false,
  questsAdvanced = [],
}: ZeliosVictoryModalProps) {
  const drops = useMemo(
    () => (rewards.droppedItems || []) as GearItem[],
    [rewards.droppedItems]
  );

  const [revealedCount, setRevealedCount] = useState(0);
  const [selectedItem, setSelectedItem] = useState<GearItem | null>(null);
  const [equippedIds, setEquippedIds] = useState<string[]>([]);
  const [barPct, setBarPct] = useState(() =>
    Math.min(100, Math.round((rewards.oldExp / Math.max(1, rewards.oldExpNext)) * 100))
  );

  // Animación progresiva de la barra de EXP
  useEffect(() => {
    const t = window.setTimeout(() => {
      const targetPct = Math.min(
        100,
        Math.round((rewards.newExp / Math.max(1, rewards.newExpNext)) * 100)
      );
      setBarPct(rewards.leveledUp ? 100 : targetPct);
      if (rewards.leveledUp) {
        window.setTimeout(() => setBarPct(targetPct), 750);
      }
    }, 260);
    return () => window.clearTimeout(t);
  }, [rewards]);

  // Revelado escalonado de botín con sonido acorde a la rareza
  useEffect(() => {
    if (drops.length === 0) return;
    const timers: number[] = [];
    drops.forEach((item, idx) => {
      const id = window.setTimeout(() => {
        setRevealedCount(idx + 1);
        const r = String(item.rarity || "comun");
        if (r === "legendario") playArenaSfx("victory", soundEnabled);
        else if (r === "epico") playArenaSfx("live", soundEnabled);
        else if (r === "raro") playArenaSfx("shield", soundEnabled);
        else playArenaSfx("turn", soundEnabled);
      }, 500 + idx * 550);
      timers.push(id);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [drops, soundEnabled]);

  const hasLegendary = drops.some((d) => d.rarity === "legendario");
  const hasEpic = drops.some((d) => d.rarity === "epico");
  const equipped = (hero?.equipped as Record<string, GearItem | null>) || {};

  const handleEquip = (item: GearItem) => {
    onEquipItem(item);
    setEquippedIds((prev) => [...prev, item.id]);
    playArenaSfx("shield", soundEnabled);
  };

  return (
    <ViewportPortal>
      <div className="arena-scope safe-modal fixed inset-0 z-[99996] flex items-center justify-center bg-[#02050d]/90 backdrop-blur-md">
        {/* Partículas decorativas en el fondo según la mejor rareza */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: hasLegendary ? 28 : hasEpic ? 18 : 12 }).map((_, i) => {
            const left = `${(i * 37) % 100}%`;
            const top = `${(i * 53) % 100}%`;
            const color = hasLegendary
              ? i % 2 === 0
                ? "#facc15"
                : "#38bdf8"
              : hasEpic
                ? i % 2 === 0
                  ? "#c084fc"
                  : "#22d3ee"
                : "#22d3ee";
            return (
              <span
                key={i}
                className="absolute rounded-full animate-pulse"
                style={{
                  left,
                  top,
                  width: hasLegendary ? "6px" : "4px",
                  height: hasLegendary ? "6px" : "4px",
                  backgroundColor: color,
                  boxShadow: `0 0 12px ${color}`,
                  animationDelay: `${(i % 6) * 0.2}s`,
                  opacity: 0.75,
                }}
              />
            );
          })}
        </div>

        <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-cyan-300/40 bg-gradient-to-b from-[#0b1b33] via-[#070f1e] to-[#040812] text-slate-100 shadow-2xl">
          {/* Header triunfal con botón directo para cerrar y volver al menú */}
          <div className="relative shrink-0 border-b border-white/10 px-5 pb-4 pt-5 text-center">
            <button
              type="button"
              onClick={onCloseToChapters}
              className="absolute right-3.5 top-3.5 flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-slate-200 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 hover:text-white"
              title="Volver al menú"
              aria-label="Volver al menú"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              className={`mx-auto mb-2.5 flex h-16 w-16 items-center justify-center rounded-3xl border-2 ${
                hasLegendary
                  ? "border-amber-300 bg-amber-500/20 shadow-[0_0_36px_rgba(251,191,36,0.6)]"
                  : "border-cyan-300/70 bg-cyan-500/20 shadow-[0_0_26px_rgba(34,211,238,0.4)]"
              }`}
            >
              <Trophy
                className={`h-8 w-8 ${hasLegendary ? "text-amber-300" : "text-cyan-200"}`}
              />
            </div>

            <div className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-300">
              {rewards.isFirstClear ? "¡Primera Victoria!" : "Sector Purificado"}
            </div>
            <h2 className="mt-1 text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
              ¡Victoria Zelio!
            </h2>
            <p className="text-xs text-slate-300">{chapterTitle}</p>
            {(firstWinBonusApplied || questsAdvanced.length > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                {firstWinBonusApplied && (
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                    ⚡ 1ª Victoria del Día ×1.5
                  </span>
                )}
                {questsAdvanced.map((q) => (
                  <span
                    key={q}
                    className="rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200"
                  >
                    ✓ Misión: {q}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="slim-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Barra de Progreso de EXP + Polvo Estelar */}
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-cyan-400 px-2 py-0.5 font-mono text-xs font-black text-black">
                    Nv.{rewards.newLevel}
                  </span>
                  {rewards.leveledUp && (
                    <span className="animate-pulse rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                      ¡Subiste de Nivel!
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs font-black">
                  <span className="text-cyan-300">+{rewards.expGained} EXP</span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Coins className="h-3.5 w-3.5" /> +{rewards.polvoGained}
                    {rewards.firstClearBonus > 0 && (
                      <span className="text-[9px] text-emerald-300">(+25%)</span>
                    )}
                  </span>
                </div>
              </div>

              <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ease-out ${
                    rewards.leveledUp
                      ? "bg-gradient-to-r from-amber-300 via-emerald-400 to-cyan-400 shadow-[0_0_16px_rgba(52,211,153,0.75)]"
                      : "bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 shadow-[0_0_12px_rgba(34,211,238,0.6)]"
                  }`}
                  style={{ width: `${barPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400">
                <span>Progreso de experiencia</span>
                <span>
                  {rewards.newExp} / {rewards.newExpNext} EXP
                </span>
              </div>
            </div>

            {/* Botín obtenido (con animación escalonada y brillos por rareza) */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-amber-300">
                  <Sparkles className="h-4 w-4" /> Botín Obtenido ({drops.length})
                </h3>
                <span className="text-[10px] text-slate-400">Toca un objeto para ver su detalle</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {drops.map((item, idx) => {
                  const rKey = String(item.rarity || "comun");
                  const rs = RARITY_STYLES[rKey] || RARITY_STYLES.comun;
                  const revealed = idx < revealedCount;
                  const isEquipped = equippedIds.includes(item.id);
                  const curSlot = equipped[item.type] || null;
                  const delta =
                    Number(calculateItemPower(item as never)) -
                    (curSlot ? Number(calculateItemPower(curSlot as never)) : 0);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => revealed && setSelectedItem(item)}
                      className={`group relative overflow-hidden rounded-2xl border-2 bg-gradient-to-br p-4 text-left transition-all duration-500 ${
                        revealed
                          ? `translate-y-0 opacity-100 scale-100 ${rs.border} ${rs.bg} ${rs.glow}`
                          : "translate-y-3 opacity-0 scale-95 border-white/10"
                      }`}
                    >
                      {revealed && (rKey === "legendario" || rKey === "epico") && (
                        <div
                          className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl animate-pulse"
                          style={{ backgroundColor: `${rs.spark}55` }}
                        />
                      )}

                      <div className="relative z-10 flex items-center gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/50">
                          {getItemImageUrl(item) ? (
                            <img
                              src={getItemImageUrl(item)!}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            slotIcon(item.type)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-md px-1.5 py-[1px] text-[9px] font-bold uppercase ${rs.badge}`}
                            >
                              {rs.label}
                            </span>
                            {isEquipped && (
                              <span className="rounded bg-emerald-500/25 px-1.5 py-[1px] text-[9px] font-bold text-emerald-200">
                                Equipado
                              </span>
                            )}
                          </div>
                          <div className="mt-1 truncate text-sm font-black text-white">
                            {item.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] font-bold">
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                delta > 0
                                  ? "text-emerald-300"
                                  : delta < 0
                                    ? "text-rose-300"
                                    : "text-slate-300"
                              }`}
                            >
                              {delta > 0 ? (
                                <ArrowUp className="h-3 w-3" />
                              ) : delta < 0 ? (
                                <ArrowDown className="h-3 w-3" />
                              ) : null}
                              {delta > 0 ? `+${delta}` : delta} PWR
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel de detalle al seleccionar un ítem obtenido */}
            {selectedItem && (() => {
              const rKey = String(selectedItem.rarity || "comun");
              const rs = RARITY_STYLES[rKey] || RARITY_STYLES.comun;
              const stats = getStatBadges(selectedItem);
              const isEquipped = equippedIds.includes(selectedItem.id);
              return (
                <div className={`rounded-2xl border-2 p-4 bg-gradient-to-br ${rs.border} ${rs.bg}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${rs.badge}`}>
                        {(RARITIES as Record<string, { name: string }>)[rKey]?.name || rs.label}
                      </span>
                      <h4 className="mt-1.5 text-lg font-black text-white">{selectedItem.name}</h4>
                      {selectedItem.desc && (
                        <p className="mt-1 text-xs text-slate-300">{selectedItem.desc}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stats.map((st) => (
                      <span
                        key={st}
                        className="rounded-lg bg-black/45 px-2.5 py-1 font-mono text-xs font-bold text-white"
                      >
                        {st}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isEquipped}
                    onClick={() => handleEquip(selectedItem)}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 py-2.5 text-xs font-black uppercase tracking-wider text-black disabled:bg-emerald-500/30 disabled:text-emerald-200"
                  >
                    <Check className="h-4 w-4" />
                    {isEquipped ? "Ya está equipado" : "Equipar ahora"}
                  </button>
                </div>
              );
            })()}
          </div>

          {/* Botonera inferior: siempre incluye Menú */}
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-white/10 bg-[#050b16] p-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={onCloseToChapters}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15"
            >
              <X className="h-3.5 w-3.5" /> Menú
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/15"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reintentar
            </button>
            <button
              type="button"
              onClick={onOpenWorkshop}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <Hammer className="h-3.5 w-3.5" /> Taller Dax
            </button>
            {nextChapterTitle && onNextChapter && (
              <button
                type="button"
                onClick={onNextChapter}
                className="col-span-2 inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 px-4 py-2 text-xs font-black uppercase tracking-wider text-black hover:brightness-110 sm:col-span-1"
              >
                Siguiente Capítulo <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
