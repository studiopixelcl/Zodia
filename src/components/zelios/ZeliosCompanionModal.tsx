"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Coins,
  Gem,
  Shield,
  Sparkles,
  Star,
  Sword,
  Users,
  X,
} from "lucide-react";
import { ViewportPortal } from "@/src/components/ui/ViewportPortal";
import { ElementIcon } from "@/src/components/ui/ElementIcon";
import { playArenaSfx } from "@/src/game/arena-sfx";
import {
  GACHA_COST_MULTI,
  GACHA_COST_SINGLE,
  GACHA_PITY_MAX,
  ZELIOS_COMPANIONS,
  getActiveCompanionId,
  getHeroCompanionRoster,
  rollCompanionGacha,
  type ZeliosCompanionTemplate,
} from "@/src/zelios/companions";
import { getItemImageUrl } from "@/src/zelios/item-art";

interface ZeliosCompanionModalProps {
  isOpen: boolean;
  hero: Record<string, unknown>;
  onClose: () => void;
  onUpdateHero: (updatedHero: Record<string, unknown>) => void;
}

const RARITY_BADGE: Record<string, { border: string; badge: string; label: string }> = {
  raro: {
    border: "border-cyan-400/55",
    badge: "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40",
    label: "Raro",
  },
  epico: {
    border: "border-purple-400/70",
    badge: "bg-purple-500/25 text-purple-200 border border-purple-400/50",
    label: "Épico",
  },
  legendario: {
    border: "border-amber-300",
    badge: "bg-gradient-to-r from-amber-400 to-yellow-300 text-black font-black",
    label: "Legendario",
  },
};

export function ZeliosCompanionModal({
  isOpen,
  hero,
  onClose,
  onUpdateHero,
}: ZeliosCompanionModalProps) {
  const [tab, setTab] = useState<"roster" | "gacha">("gacha");
  const [selectedId, setSelectedId] = useState<string>(() => getActiveCompanionId(hero));
  const [pullResults, setPullResults] = useState<
    Array<{ template: ZeliosCompanionTemplate; isNew: boolean; newStars: number }>
  >([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPulling, setIsPulling] = useState(false);

  const roster = useMemo(() => getHeroCompanionRoster(hero), [hero]);
  const activeId = getActiveCompanionId(hero);
  const polvo = Number(hero?.polvoEstelar || 0);
  const pity = Number(hero?.zeliosPityCount || 0);
  const inventory = useMemo(
    () => (Array.isArray(hero?.inventory) ? (hero.inventory as Array<Record<string, unknown>>) : []),
    [hero]
  );

  if (!isOpen) return null;

  const selectedTpl = ZELIOS_COMPANIONS.find((c) => c.id === selectedId) || ZELIOS_COMPANIONS[0];
  const selectedEntry = roster[selectedTpl.id];

  const handlePull = (pulls: 1 | 5) => {
    if (isPulling) return;
    setIsPulling(true);
    setFeedback(null);
    setPullResults([]);

    window.setTimeout(() => {
      const res = rollCompanionGacha(hero, pulls);
      if (res.error) {
        setFeedback(res.error);
        setIsPulling(false);
        return;
      }
      onUpdateHero(res.hero);
      setPullResults(res.results);

      const best = res.results.some((r) => r.template.rarity === "legendario")
        ? "victory"
        : res.results.some((r) => r.template.rarity === "epico")
          ? "live"
          : "shield";
      playArenaSfx(best, true);
      setIsPulling(false);
    }, 380);
  };

  const handleSetActive = (id: string) => {
    if (!roster[id]) return;
    onUpdateHero({ ...hero, activeCompanionId: id });
    playArenaSfx("turn", true);
    setFeedback("Compañero desplegado para tus batallas de Zelios.");
  };

  const handleEquipOnCompanion = (
    compId: string,
    slot: "weapon" | "armor" | "relic",
    item: Record<string, unknown>
  ) => {
    const entry = roster[compId];
    if (!entry) return;
    const prevEq = entry.equipped?.[slot] || null;
    const nextEq = { ...(entry.equipped || {}), [slot]: item };
    let nextInv = inventory.filter((i) => i.id !== item.id);
    if (prevEq && prevEq.id !== item.id) {
      nextInv = [prevEq, ...nextInv];
    }
    onUpdateHero({
      ...hero,
      inventory: nextInv,
      zeliosCompanions: {
        ...roster,
        [compId]: { ...entry, equipped: nextEq },
      },
    });
    playArenaSfx("shield", true);
    setFeedback(`${String(item.name)} equipado en ${selectedTpl.name}.`);
  };

  const handleUnequipFromCompanion = (compId: string, slot: "weapon" | "armor" | "relic") => {
    const entry = roster[compId];
    const cur = entry?.equipped?.[slot];
    if (!entry || !cur) return;
    onUpdateHero({
      ...hero,
      inventory: [cur, ...inventory],
      zeliosCompanions: {
        ...roster,
        [compId]: { ...entry, equipped: { ...(entry.equipped || {}), [slot]: null } },
      },
    });
    playArenaSfx("turn", true);
  };

  return (
    <ViewportPortal>
      <div className="arena-scope safe-modal fixed inset-0 z-[99995] flex items-center justify-center bg-black/85 backdrop-blur-sm">
        <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-violet-400/40 bg-[#070d1f] text-slate-100 shadow-2xl">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-violet-500/20 bg-gradient-to-r from-[#1e1038] via-[#0c142a] to-[#082035] px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-400/50 bg-violet-500/20 text-violet-200">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-white sm:text-lg">
                  Compañeros Zelio · Invocación &amp; Equipo
                </h2>
                <p className="text-xs text-violet-200/80">
                  Pity Legendario: {pity} / {GACHA_PITY_MAX} tiradas
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-mono text-sm font-black text-amber-300">
                <Coins className="h-4 w-4" />
                {polvo}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-rose-500/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-white/10 bg-[#050b16] p-3">
            <button
              type="button"
              onClick={() => {
                setTab("gacha");
                setFeedback(null);
              }}
              className={`min-h-[48px] rounded-2xl border text-xs font-black uppercase tracking-wider transition sm:text-sm ${
                tab === "gacha"
                  ? "border-amber-400 bg-amber-500/20 text-white"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              ✨ Altar de Invocación (Gacha)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("roster");
                setFeedback(null);
              }}
              className={`min-h-[48px] rounded-2xl border text-xs font-black uppercase tracking-wider transition sm:text-sm ${
                tab === "roster"
                  ? "border-cyan-400 bg-cyan-500/20 text-white"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              🛡 Mis Compañeros ({Object.keys(roster).length}/{ZELIOS_COMPANIONS.length})
            </button>
          </div>

          {feedback && (
            <div className="mx-4 mt-3 shrink-0 rounded-2xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-100">
              {feedback}
            </div>
          )}

          <div className="slim-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {/* ==================== TAB GACHA ==================== */}
            {tab === "gacha" && (
              <div className="space-y-4">
                <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#1f1238] via-[#0e152c] to-[#291b0a] p-5 text-center">
                  <div className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-300">
                    Santuario de Ecos · Duplicados suben Estrellas (+12%/★)
                  </div>
                  <h3 className="mt-1.5 text-xl font-black text-white sm:text-2xl">
                    Invoca Aliados de Zodia
                  </h3>
                  <p className="mx-auto mt-1 max-w-lg text-xs text-slate-300">
                    Desbloquea a <strong className="text-amber-300">Aurelia (Legendario)</strong>,{" "}
                    <strong className="text-amber-300">Kormin Purificada (Legendario)</strong>,{" "}
                    <strong className="text-purple-300">Vex</strong>,{" "}
                    <strong className="text-cyan-300">Lyra</strong> y{" "}
                    <strong className="text-emerald-300">Kael</strong>.
                  </p>

                  {/* Barra Pity */}
                  <div className="mx-auto mt-4 max-w-md">
                    <div className="mb-1 flex justify-between text-[10px] font-bold text-amber-200">
                      <span>Garantía Legendaria (Pity)</span>
                      <span>
                        {pity} / {GACHA_PITY_MAX}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/45 p-0.5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-400 via-cyan-400 to-amber-300 transition-all"
                        style={{ width: `${Math.min(100, Math.round((pity / GACHA_PITY_MAX) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={isPulling || polvo < GACHA_COST_SINGLE}
                      onClick={() => handlePull(1)}
                      className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-cyan-300/60 bg-cyan-500/20 px-6 text-sm font-black uppercase tracking-wider text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40"
                    >
                      <Sparkles className="h-4 w-4" /> Invocar x1 ({GACHA_COST_SINGLE} ✦)
                    </button>
                    <button
                      type="button"
                      disabled={isPulling || polvo < GACHA_COST_MULTI}
                      onClick={() => handlePull(5)}
                      className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-violet-400 px-6 text-sm font-black uppercase tracking-wider text-black shadow-lg hover:brightness-110 disabled:opacity-40"
                    >
                      <Star className="h-4 w-4" /> Invocar x5 ({GACHA_COST_MULTI} ✦)
                    </button>
                  </div>
                </div>

                {/* Resultados del Gacha */}
                {pullResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {pullResults.map((res, idx) => {
                      const rb = RARITY_BADGE[res.template.rarity] || RARITY_BADGE.raro;
                      return (
                        <div
                          key={`${res.template.id}_${idx}`}
                          className={`rounded-2xl border-2 bg-[#0c1428] p-3.5 ${rb.border}`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/50 text-xl">
                              {res.template.avatarUrl ? (
                                <img
                                  src={res.template.avatarUrl}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span>{res.template.glyph}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className={`rounded px-1.5 py-[1px] text-[9px] font-bold uppercase ${rb.badge}`}>
                                  {rb.label}
                                </span>
                                <span className="text-[10px] font-black text-amber-300">
                                  {res.isNew ? "¡NUEVO!" : `★${res.newStars}`}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-sm font-black text-white">
                                {res.template.name}
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-slate-300">
                                <ElementIcon element={res.template.element} size={13} />
                                {res.template.element}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB ROSTER & EQUIPO ==================== */}
            {tab === "roster" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.3fr]">
                {/* Lista de compañeros */}
                <div className="space-y-2">
                  {ZELIOS_COMPANIONS.map((tpl) => {
                    const entry = roster[tpl.id];
                    const unlocked = Boolean(entry);
                    const isDeployed = activeId === tpl.id;
                    const rb = RARITY_BADGE[tpl.rarity] || RARITY_BADGE.raro;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedId(tpl.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-2xl border p-3 text-left transition ${
                          selectedId === tpl.id
                            ? `${rb.border} bg-white/10`
                            : "border-white/10 bg-[#0a1326] hover:border-white/25"
                        } ${unlocked ? "" : "opacity-50"}`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black/50 text-lg">
                            {tpl.avatarUrl ? (
                              <img src={tpl.avatarUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span>{tpl.glyph}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-white">
                                {tpl.name}
                              </span>
                              {isDeployed && (
                                <span className="rounded bg-cyan-500/25 px-1.5 text-[9px] font-bold text-cyan-200">
                                  En batalla
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-300">
                              <ElementIcon element={tpl.element} size={12} />
                              <span>{unlocked ? "★".repeat(entry.stars) : "Bloqueado"}</span>
                            </div>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded px-1.5 py-[1px] text-[9px] font-bold uppercase ${rb.badge}`}>
                          {rb.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Detalle y equipo del compañero seleccionado */}
                <div className="space-y-4 rounded-3xl border border-white/10 bg-[#0a1326] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ElementIcon element={selectedTpl.element} size={18} />
                        <h3 className="text-xl font-black text-white">{selectedTpl.name}</h3>
                      </div>
                      <p className="text-xs text-cyan-300">
                        {selectedTpl.title} · {selectedEntry ? "★".repeat(selectedEntry.stars) : "No invocado"}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-300">{selectedTpl.lore}</p>
                    </div>
                  </div>

                  {selectedEntry ? (
                    <button
                      type="button"
                      disabled={activeId === selectedTpl.id}
                      onClick={() => handleSetActive(selectedTpl.id)}
                      className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-400 text-xs font-black uppercase tracking-wider text-black disabled:bg-emerald-500/25 disabled:text-emerald-200"
                    >
                      <Check className="h-4 w-4" />
                      {activeId === selectedTpl.id ? "Compañero Activo" : "Desplegar en Batalla"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTab("gacha")}
                      className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-amber-400/50 bg-amber-500/15 text-xs font-bold uppercase text-amber-200"
                    >
                      Ir al Altar de Invocación
                    </button>
                  )}

                  {/* Habilidades */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      Habilidades Tácticas
                    </div>
                    {selectedTpl.skills.map((sk) => (
                      <div key={sk.id} className="rounded-xl border border-white/10 bg-black/35 p-2.5">
                        <div className="flex justify-between text-xs font-bold text-white">
                          <span>{sk.name}</span>
                          <span className="font-mono text-[10px] text-cyan-300">
                            {sk.pulsoCost}P · Alc.{sk.minRange}–{sk.maxRange}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-300">{sk.description}</p>
                      </div>
                    ))}
                  </div>

                  {/* Ranuras de equipo compartidas para el Compañero */}
                  {selectedEntry && (
                    <div className="space-y-2 border-t border-white/10 pt-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                        Equipamiento del Compañero (de tu Mochila)
                      </div>
                      {(["weapon", "armor", "relic"] as const).map((slot) => {
                        const eq = selectedEntry.equipped?.[slot] || null;
                        const candidates = inventory.filter((i) => i.type === slot);
                        const label = slot === "weapon" ? "Arma" : slot === "armor" ? "Armadura" : "Reliquia";
                        return (
                          <div key={slot} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {eq ? (
                                  <img
                                    src={getItemImageUrl(eq) || ""}
                                    alt=""
                                    className="h-8 w-8 rounded-lg object-cover border border-white/15"
                                  />
                                ) : slot === "weapon" ? (
                                  <Sword className="h-4 w-4 text-rose-300" />
                                ) : slot === "armor" ? (
                                  <Shield className="h-4 w-4 text-cyan-300" />
                                ) : (
                                  <Gem className="h-4 w-4 text-violet-300" />
                                )}
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase text-slate-400">
                                    {label}
                                  </div>
                                  <div className="truncate text-xs font-bold text-white">
                                    {eq ? String(eq.name) : "Sin equipar"}
                                  </div>
                                </div>
                              </div>
                              {eq && (
                                <button
                                  type="button"
                                  onClick={() => handleUnequipFromCompanion(selectedTpl.id, slot)}
                                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10"
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                            {candidates.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {candidates.slice(0, 3).map((item) => (
                                  <button
                                    key={String(item.id)}
                                    type="button"
                                    onClick={() => handleEquipOnCompanion(selectedTpl.id, slot, item)}
                                    className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                                  >
                                    + {String(item.name).slice(0, 22)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
