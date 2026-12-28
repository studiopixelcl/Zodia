"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Backpack,
  Check,
  Coins,
  Gem,
  Hammer,
  Shield,
  Sparkles,
  Sword,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { ViewportPortal } from "@/src/components/ui/ViewportPortal";
import {
  DISMANTLE_RATES,
  EQUIPMENT_CATALOG,
  RARITIES,
  UPGRADE_CONFIG,
  calculateItemPower,
  dismantleEquipmentItems,
  refineEquipmentItem,
} from "@/src/components/astral/rpg/rpg-data";
import { getItemEffectiveStats } from "@/src/components/astral/rpg/rpg-engine";
import { playArenaSfx } from "@/src/game/arena-sfx";
import { ZELIOS_ARSENAL_CATALOG } from "@/src/zelios/arsenal";
import { getItemImageUrl } from "@/src/zelios/item-art";

type WorkshopTab = "equip" | "upgrade" | "craft";
type SlotFilter = "all" | "weapon" | "armor" | "relic";

interface GearItem extends Record<string, unknown> {
  id: string;
  name: string;
  type: "weapon" | "armor" | "relic";
  rarity: string;
  upgradeLevel?: number;
  desc?: string;
}

interface ZeliosWorkshopModalProps {
  isOpen: boolean;
  initialTab?: WorkshopTab;
  hero: Record<string, unknown>;
  onClose: () => void;
  onUpdateHero: (updatedHero: Record<string, unknown>) => void;
  onOpenAdvancedForge?: () => void;
}

const SLOT_LABELS: Record<"weapon" | "armor" | "relic", string> = {
  weapon: "Arma",
  armor: "Armadura",
  relic: "Reliquia",
};

const CRAFT_BLUEPRINTS: Array<{
  id: "weapon" | "armor" | "relic" | "bundle";
  title: string;
  subtitle: string;
  cost: number;
  odds: string;
  accent: string;
  icon: "weapon" | "armor" | "relic" | "bundle";
}> = [
  {
    id: "weapon",
    title: "Forjar Arma",
    subtitle: "Hojas, báculos o guantes de Zodia",
    cost: 90,
    odds: "50% Raro · 35% Épico · 15% Leg.",
    accent: "from-rose-500/20 to-orange-500/15 border-rose-400/40",
    icon: "weapon",
  },
  {
    id: "armor",
    title: "Forjar Armadura",
    subtitle: "Corazas, mantos o placas rúnicas",
    cost: 90,
    odds: "50% Raro · 35% Épico · 15% Leg.",
    accent: "from-cyan-500/20 to-sky-500/15 border-cyan-400/40",
    icon: "armor",
  },
  {
    id: "relic",
    title: "Forjar Reliquia",
    subtitle: "Artefactos y núcleos de los Arquitectos",
    cost: 100,
    odds: "45% Raro · 38% Épico · 17% Leg.",
    accent: "from-violet-500/20 to-indigo-500/15 border-violet-400/40",
    icon: "relic",
  },
  {
    id: "bundle",
    title: "Plano Maestro",
    subtitle: "Garantiza Épico o Legendario",
    cost: 190,
    odds: "70% Épico · 30% Legendario",
    accent: "from-amber-500/25 to-yellow-500/15 border-amber-400/50",
    icon: "bundle",
  },
];

function getRarityMeta(rarity?: string) {
  const map = RARITIES as Record<string, { name: string; color: string; border: string; bg: string }>;
  return map[rarity || "comun"] || map.comun;
}

function slotIcon(type: string, className = "h-5 w-5") {
  if (type === "weapon") return <Sword className={`${className} text-rose-300`} />;
  if (type === "armor") return <Shield className={`${className} text-cyan-300`} />;
  return <Gem className={`${className} text-violet-300`} />;
}

function formatStatBadges(item: GearItem | null | undefined) {
  if (!item) return [];
  const s = getItemEffectiveStats(item as never) as {
    hp: number;
    patk: number;
    matk: number;
    pdef: number;
    mdef: number;
    spd: number;
    crit: number;
  };
  const out: Array<{ label: string; value: number; display: string }> = [];
  if (s.hp > 0) out.push({ label: "HP", value: s.hp, display: `+${s.hp} HP` });
  if (s.patk > 0 || s.matk > 0) {
    const atk = Math.max(s.patk, s.matk);
    out.push({ label: "ATQ", value: atk, display: `+${atk} ATQ` });
  }
  if (s.pdef > 0 || s.mdef > 0) {
    const def = Math.max(s.pdef, s.mdef);
    out.push({ label: "DEF", value: def, display: `+${def} DEF` });
  }
  if (s.spd > 0) out.push({ label: "VEL", value: s.spd, display: `+${s.spd} VEL` });
  if (s.crit > 0) {
    out.push({ label: "CRIT", value: s.crit, display: `+${Math.round(s.crit * 100)}% CRIT` });
  }
  return out;
}

export function ZeliosWorkshopModal({
  isOpen,
  initialTab = "equip",
  hero,
  onClose,
  onUpdateHero,
  onOpenAdvancedForge,
}: ZeliosWorkshopModalProps) {
  const [tab, setTab] = useState<WorkshopTab>(initialTab);
  const [filter, setFilter] = useState<SlotFilter>("all");
  const [selectedUpgradeId, setSelectedUpgradeId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const [craftedItem, setCraftedItem] = useState<GearItem | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const equipped = useMemo(
    () => ((hero?.equipped as Record<string, GearItem | null>) || {}),
    [hero]
  );
  const inventory = useMemo(
    () => (Array.isArray(hero?.inventory) ? (hero.inventory as GearItem[]) : []),
    [hero]
  );
  const polvo = Number(hero?.polvoEstelar || 0);

  const allItemsForUpgrade = useMemo(() => {
    const list: Array<{ item: GearItem; isEquipped: boolean }> = [];
    for (const slot of ["weapon", "armor", "relic"] as const) {
      if (equipped[slot]) list.push({ item: equipped[slot]!, isEquipped: true });
    }
    for (const inv of inventory) {
      if (!inv?.id) continue;
      if (!list.some((x) => x.item.id === inv.id)) {
        list.push({ item: inv, isEquipped: false });
      }
    }
    return list;
  }, [equipped, inventory]);

  const activeUpgradeEntry = useMemo(() => {
    if (selectedUpgradeId) {
      const found = allItemsForUpgrade.find((x) => x.item.id === selectedUpgradeId);
      if (found) return found;
    }
    return allItemsForUpgrade[0] || null;
  }, [allItemsForUpgrade, selectedUpgradeId]);

  const filteredInventory = useMemo(() => {
    const list = filter === "all" ? inventory : inventory.filter((i) => i.type === filter);
    return [...list].sort((a, b) => Number(calculateItemPower(b as never)) - Number(calculateItemPower(a as never)));
  }, [inventory, filter]);

  if (!isOpen) return null;

  const daxLine =
    tab === "equip"
      ? "Equipar piezas de mayor poder potencia directamente tus estadísticas y ataques en el tablero."
      : tab === "upgrade"
        ? "Con tus planos y Polvo Estelar puedo templar cualquier pieza hasta +10 sin perder tus gemas."
        : "Dime qué plano necesitas y lo ensamblaré en mi banco de Zodia al instante.";

  const handleEquip = (item: GearItem) => {
    if (!item?.type) return;
    const prevEquipped = equipped[item.type] || null;
    const nextEquipped = { ...equipped, [item.type]: item };
    let nextInventory = inventory.filter((i) => i.id !== item.id);
    if (prevEquipped && prevEquipped.id !== item.id) {
      nextInventory = [prevEquipped, ...nextInventory];
    }
    onUpdateHero({
      ...hero,
      equipped: nextEquipped,
      inventory: nextInventory,
    });
    playArenaSfx("shield", true);
    setFeedback({ tone: "ok", text: `${item.name} equipado en ${SLOT_LABELS[item.type]}.` });
  };

  const handleUnequip = (slot: "weapon" | "armor" | "relic") => {
    const cur = equipped[slot];
    if (!cur) return;
    onUpdateHero({
      ...hero,
      equipped: { ...equipped, [slot]: null },
      inventory: [cur, ...inventory],
    });
    playArenaSfx("turn", true);
    setFeedback({ tone: "warn", text: `${cur.name} guardado en la mochila.` });
  };

  const handleDismantle = (item: GearItem) => {
    const res = dismantleEquipmentItems(hero as never, [item.id]) as {
      success: boolean;
      hero: Record<string, unknown>;
      gainedPolvo: number;
      message?: string;
    };
    if (res.success) {
      onUpdateHero(res.hero);
      playArenaSfx("cast", true);
      setFeedback({ tone: "ok", text: `Desmontado ${item.name} (+${res.gainedPolvo} Polvo Estelar).` });
    }
  };

  const handleRefine = () => {
    if (!activeUpgradeEntry || isWorking) return;
    setIsWorking(true);
    setFeedback(null);
    window.setTimeout(() => {
      const res = refineEquipmentItem(hero as never, activeUpgradeEntry.item.id) as {
        success: boolean;
        hero: Record<string, unknown>;
        message?: string;
      };
      onUpdateHero(res.hero);
      playArenaSfx(res.success ? "victory" : "hit", true);
      setFeedback({
        tone: res.success ? "ok" : "err",
        text: res.message || (res.success ? "¡Mejora completada!" : "La mejora falló."),
      });
      setIsWorking(false);
    }, 340);
  };

  const handleCraft = (bpId: "weapon" | "armor" | "relic" | "bundle", cost: number) => {
    if (isWorking) return;
    if (polvo < cost) {
      setFeedback({ tone: "err", text: `Necesitas ${cost} de Polvo Estelar para este plano.` });
      return;
    }
    setIsWorking(true);
    setCraftedItem(null);
    setFeedback(null);

    window.setTimeout(() => {
      const catalog = [
        ...(ZELIOS_ARSENAL_CATALOG as unknown as GearItem[]),
        ...((EQUIPMENT_CATALOG as GearItem[]) || []),
      ];
      const roll = Math.random();
      let rarity = "raro";
      if (bpId === "bundle") {
        rarity = roll < 0.35 ? "legendario" : "epico";
      } else {
        rarity = roll < 0.18 ? "legendario" : roll < 0.55 ? "epico" : "raro";
      }

      let pool = catalog.filter((c) => (bpId === "bundle" ? true : c.type === bpId) && c.rarity === rarity);
      const zeliosPool = pool.filter((c) => String(c.id || "").startsWith("zel_"));
      if (zeliosPool.length > 0 && Math.random() < 0.7) {
        pool = zeliosPool;
      }
      if (pool.length === 0) {
        pool = catalog.filter((c) => (bpId === "bundle" ? true : c.type === bpId));
      }
      const chosen = pool[Math.floor(Math.random() * pool.length)] || catalog[0];
      const uniqueId = `${chosen.id}_dax_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
      const newItem: GearItem = {
        ...chosen,
        id: uniqueId,
        baseId: chosen.id,
        upgradeLevel: 0,
        gems: [],
      };

      onUpdateHero({
        ...hero,
        polvoEstelar: polvo - cost,
        inventory: [newItem, ...inventory],
      });
      setCraftedItem(newItem);
      playArenaSfx("live", true);
      setFeedback({ tone: "ok", text: `Dax fabricó: ${newItem.name} (${getRarityMeta(newItem.rarity).name}).` });
      setIsWorking(false);
    }, 420);
  };

  return (
    <ViewportPortal>
      <div className="arena-scope safe-modal fixed inset-0 z-[99995] flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#07101f] text-slate-100 shadow-2xl">
          {/* Cabecera con Dax, tu Arquitecto */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-cyan-500/20 bg-gradient-to-r from-[#0a1d33] via-[#081326] to-[#11102a] px-4 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border-2 border-cyan-400/60 bg-cyan-500/15 shadow-lg shadow-cyan-500/20">
                <img
                  src="/zodia/assets/zelios/dax.jpg"
                  alt="Dax"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-base font-black tracking-wide text-white sm:text-lg">
                    Taller de Dax · Arquitecto de Zodia
                  </h2>
                </div>
                <p className="truncate text-xs text-cyan-200/85">{daxLine}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-mono text-sm font-black text-amber-300">
                <Coins className="h-4 w-4" />
                {polvo}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-white"
                aria-label="Cerrar taller"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* 3 Pestañas grandes y cómodas */}
          <div className="grid shrink-0 grid-cols-3 gap-2 border-b border-white/10 bg-[#050c18] p-3">
            <button
              type="button"
              onClick={() => {
                setTab("equip");
                setFeedback(null);
              }}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border text-xs font-extrabold uppercase tracking-wider transition sm:text-sm ${
                tab === "equip"
                  ? "border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_16px_rgba(34,211,238,0.2)]"
                  : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Backpack className="h-4 w-4 text-cyan-300" />
              <span>Equipo ({inventory.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("upgrade");
                setFeedback(null);
              }}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border text-xs font-extrabold uppercase tracking-wider transition sm:text-sm ${
                tab === "upgrade"
                  ? "border-amber-400 bg-amber-500/20 text-white shadow-[0_0_16px_rgba(251,191,36,0.2)]"
                  : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Hammer className="h-4 w-4 text-amber-300" />
              <span>Mejorar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("craft");
                setFeedback(null);
              }}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border text-xs font-extrabold uppercase tracking-wider transition sm:text-sm ${
                tab === "craft"
                  ? "border-violet-400 bg-violet-500/20 text-white shadow-[0_0_16px_rgba(167,139,250,0.2)]"
                  : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Wrench className="h-4 w-4 text-violet-300" />
              <span>Fabricar</span>
            </button>
          </div>

          {/* Mensaje de confirmación instantáneo */}
          {feedback && (
            <div
              className={`mx-4 mt-3 shrink-0 rounded-2xl border px-4 py-2 text-xs font-bold ${
                feedback.tone === "ok"
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : feedback.tone === "warn"
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-200"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Contenido con scroll limpio */}
          <div className="slim-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {/* ==================== TAB 1: EQUIPO Y MOCHILA ==================== */}
            {tab === "equip" && (
              <div className="space-y-5">
                {/* 3 Ranuras equipadas actualmente */}
                <div>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-widest text-cyan-300">
                    Equipado Ahora
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(["weapon", "armor", "relic"] as const).map((slot) => {
                      const cur = equipped[slot] || null;
                      const rarity = getRarityMeta(cur?.rarity);
                      const badges = formatStatBadges(cur);
                      return (
                        <div
                          key={slot}
                          className={`flex flex-col justify-between rounded-2xl border p-3.5 ${
                            cur ? `${rarity.border} bg-[#0b172c]` : "border-dashed border-white/15 bg-black/25"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                                {slotIcon(slot, "h-4 w-4")} {SLOT_LABELS[slot]}
                              </span>
                              {cur && (cur.upgradeLevel || 0) > 0 && (
                                <span className="rounded-md bg-amber-400 px-1.5 py-[1px] font-mono text-[10px] font-black text-black">
                                  +{cur.upgradeLevel}
                                </span>
                              )}
                            </div>

                            {cur ? (
                              <>
                                <div className="mt-2 text-sm font-bold text-white">{cur.name}</div>
                                <div className={`text-[10px] font-semibold ${rarity.color}`}>{rarity.name}</div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {badges.map((b) => (
                                    <span
                                      key={b.label}
                                      className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-100"
                                    >
                                      {b.display}
                                    </span>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <div className="mt-4 text-xs text-slate-500">Ranura vacía</div>
                            )}
                          </div>

                          {cur && (
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUpgradeId(cur.id);
                                  setTab("upgrade");
                                }}
                                className="flex-1 rounded-xl border border-amber-400/35 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                              >
                                Mejorar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUnequip(slot)}
                                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-semibold text-slate-300 hover:bg-white/10"
                              >
                                Quitar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Filtros de Mochila */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">
                      Tu Mochila ({filteredInventory.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ["all", "Todo"],
                          ["weapon", "Armas"],
                          ["armor", "Armaduras"],
                          ["relic", "Reliquias"],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFilter(val)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            filter === val
                              ? "border-cyan-400 bg-cyan-500/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredInventory.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-black/30 p-8 text-center">
                      <p className="text-sm font-semibold text-slate-300">No tienes piezas en esta categoría.</p>
                      <button
                        type="button"
                        onClick={() => setTab("craft")}
                        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-black"
                      >
                        <Wrench className="h-4 w-4" /> Fabricar con Dax
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredInventory.map((item) => {
                        const rarity = getRarityMeta(item.rarity);
                        const curEquipped = equipped[item.type] || null;
                        const itemPow = Number(calculateItemPower(item as never));
                        const eqPow = curEquipped ? Number(calculateItemPower(curEquipped as never)) : 0;
                        const delta = itemPow - eqPow;
                        const badges = formatStatBadges(item);
                        const dismantleVal =
                          ((DISMANTLE_RATES as Record<string, number>)[item.rarity] || 25) +
                          (item.upgradeLevel || 0) * 15;

                        return (
                          <div
                            key={item.id}
                            className={`flex flex-col justify-between rounded-2xl border p-4 ${rarity.border} bg-[#0a1528]`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black/50">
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
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-sm font-bold text-white">{item.name}</span>
                                      {(item.upgradeLevel || 0) > 0 && (
                                        <span className="rounded bg-amber-400 px-1 font-mono text-[10px] font-black text-black">
                                          +{item.upgradeLevel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 text-[10px]">
                                      <span className={`font-bold ${rarity.color}`}>{rarity.name}</span>
                                      <span className="text-slate-400">· {SLOT_LABELS[item.type]}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Comparativa rápida de poder */}
                                <span
                                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-0.5 font-mono text-[11px] font-black ${
                                    delta > 0
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : delta < 0
                                        ? "bg-rose-500/20 text-rose-300"
                                        : "bg-white/10 text-slate-300"
                                  }`}
                                >
                                  {delta > 0 ? <ArrowUp className="h-3 w-3" /> : delta < 0 ? <ArrowDown className="h-3 w-3" /> : null}
                                  {delta > 0 ? `+${delta}` : delta} PWR
                                </span>
                              </div>

                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {badges.map((b) => (
                                  <span
                                    key={b.label}
                                    className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-100"
                                  >
                                    {b.display}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="mt-4 flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleEquip(item)}
                                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:brightness-110"
                              >
                                <Check className="h-4 w-4" /> Equipar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUpgradeId(item.id);
                                  setTab("upgrade");
                                }}
                                className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                                title="Mejorar en el Taller de Dax"
                              >
                                <Hammer className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismantle(item)}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-2.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                                title={`Desmontar por +${dismantleVal} Polvo Estelar`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="font-mono">+{dismantleVal}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 2: MEJORAR CON DAX ==================== */}
            {tab === "upgrade" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.15fr]">
                {/* Selector de pieza */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">
                      Elige una pieza
                    </h3>
                    {onOpenAdvancedForge && (
                      <button
                        type="button"
                        onClick={onOpenAdvancedForge}
                        className="text-[11px] font-bold text-cyan-300 hover:underline"
                      >
                        Forja avanzada (Gemas) →
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {allItemsForUpgrade.length === 0 ? (
                      <div className="rounded-2xl border border-white/10 bg-black/30 p-5 text-center text-xs text-slate-400">
                        Aún no tienes piezas para mejorar. Ve a Fabricar para crear tu primera arma con Dax.
                      </div>
                    ) : (
                      allItemsForUpgrade.map(({ item, isEquipped }) => {
                        const selected = activeUpgradeEntry?.item.id === item.id;
                        const rarity = getRarityMeta(item.rarity);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedUpgradeId(item.id)}
                            className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition ${
                              selected
                                ? "border-amber-400 bg-amber-500/15"
                                : "border-white/10 bg-[#0a1528] hover:border-white/25"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              {slotIcon(item.type)}
                              <div>
                                <div className="text-sm font-bold text-white">{item.name}</div>
                                <div className="flex items-center gap-2 text-[10px]">
                                  <span className={rarity.color}>{rarity.name}</span>
                                  {isEquipped && (
                                    <span className="rounded bg-cyan-500/20 px-1.5 text-cyan-300">
                                      Equipada
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <span className="rounded-lg bg-black/40 px-2 py-1 font-mono text-xs font-black text-amber-300">
                              +{item.upgradeLevel || 0}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Banco de mejora de Dax */}
                {activeUpgradeEntry && (() => {
                  const cur = activeUpgradeEntry.item;
                  const lv = cur.upgradeLevel || 0;
                  const isMax = lv >= UPGRADE_CONFIG.maxLevel;
                  const step = UPGRADE_CONFIG.levels[lv];
                  const nextPreview = { ...cur, upgradeLevel: lv + 1 };
                  const curStats = formatStatBadges(cur);
                  const nextStats = formatStatBadges(nextPreview);

                  return (
                    <div className="flex flex-col justify-between rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#111c33] to-[#081020] p-5">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-200">
                            Banco de Refinado
                          </span>
                          <span className="font-mono text-sm font-black text-amber-300">
                            +{lv} {isMax ? "(MÁX)" : `→ +${lv + 1}`}
                          </span>
                        </div>
                        <h4 className="mt-3 text-xl font-black text-white">{cur.name}</h4>
                        <p className="text-xs text-slate-300">
                          {isMax
                            ? "Esta pieza ya alcanzó la perfección máxima de los Arquitectos."
                            : `Próximo rango: ${step?.title || `+${lv + 1}`}`}
                        </p>

                        <div className="mt-4 space-y-2 rounded-2xl border border-white/10 bg-black/35 p-3.5">
                          {curStats.map((st, idx) => {
                            const nxt = nextStats[idx];
                            return (
                              <div key={st.label} className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-300">{st.label}</span>
                                <div className="flex items-center gap-2 font-mono">
                                  <span className="text-slate-200">{st.display}</span>
                                  {!isMax && nxt && (
                                    <>
                                      <span className="text-slate-500">→</span>
                                      <span className="font-black text-emerald-300">{nxt.display}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {!isMax && step && (
                        <div className="mt-5 space-y-3">
                          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs">
                            <span className="text-slate-300">Probabilidad de éxito</span>
                            <span
                              className={`font-mono font-black ${
                                step.successRate >= 0.85 ? "text-emerald-300" : "text-amber-300"
                              }`}
                            >
                              {Math.round(step.successRate * 100)}%
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isWorking || polvo < step.cost}
                            onClick={handleRefine}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 py-3.5 text-sm font-black uppercase tracking-wider text-black shadow-lg transition hover:brightness-110 disabled:opacity-45"
                          >
                            <Hammer className="h-5 w-5" />
                            <span>
                              {isWorking
                                ? "Dax está forjando..."
                                : `Mejorar con Dax (${step.cost} ✦)`}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ==================== TAB 3: FABRICAR CON DAX ==================== */}
            {tab === "craft" && (
              <div className="space-y-4">
                {craftedItem && (
                  <div className="flex flex-col items-center justify-between gap-3 rounded-3xl border-2 border-cyan-300/60 bg-gradient-to-r from-cyan-950/60 via-[#0e1c36] to-violet-950/60 p-4 sm:flex-row">
                    <div className="flex items-center gap-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-cyan-300/60 bg-black/50">
                        {getItemImageUrl(craftedItem) ? (
                          <img
                            src={getItemImageUrl(craftedItem)!}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Sparkles className="h-6 w-6 text-cyan-200" />
                        )}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                          ¡Nueva Pieza Fabricada!
                        </div>
                        <div className="text-base font-black text-white">{craftedItem.name}</div>
                        <div className={`text-xs font-bold ${getRarityMeta(craftedItem.rarity).color}`}>
                          {getRarityMeta(craftedItem.rarity).name} · {SLOT_LABELS[craftedItem.type]}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEquip(craftedItem)}
                      className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-black sm:w-auto"
                    >
                      Equipar ahora
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {CRAFT_BLUEPRINTS.map((bp) => {
                    const affordable = polvo >= bp.cost;
                    return (
                      <div
                        key={bp.id}
                        className={`flex flex-col justify-between rounded-3xl border bg-gradient-to-br p-5 ${bp.accent}`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-black/35">
                              {bp.icon === "bundle" ? (
                                <Sparkles className="h-5 w-5 text-amber-300" />
                              ) : (
                                slotIcon(bp.icon)
                              )}
                            </div>
                            <span className="rounded-xl bg-black/40 px-2.5 py-1 font-mono text-xs font-black text-amber-300">
                              {bp.cost} ✦
                            </span>
                          </div>
                          <h4 className="mt-3 text-lg font-black text-white">{bp.title}</h4>
                          <p className="mt-1 text-xs text-slate-200/85">{bp.subtitle}</p>
                          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-cyan-200/90">
                            {bp.odds}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!affordable || isWorking}
                          onClick={() => handleCraft(bp.id, bp.cost)}
                          className="mt-4 w-full rounded-2xl bg-white px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-950 transition hover:bg-cyan-200 disabled:opacity-40"
                        >
                          {isWorking ? "Ensamblando..." : affordable ? "Fabricar ahora" : "Polvo insuficiente"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
