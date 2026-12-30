"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Coins,
  Egg,
  Flame,
  Lock,
  Network,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import { getTodayDateString } from "@/src/components/astral/rpg/rpg-data";
import { ElementIcon } from "@/src/components/ui/ElementIcon";
import {
  TREE_BRANCH_META,
  TREE_OF_LIFE_NODES,
  canUnlockTreeNode,
  computeTreeBonuses,
  getAvailableTreePoints,
  getTotalTreePoints,
  type TreeBranch,
} from "@/src/zelios/tree-of-life";
import { ELEMENTAL_REACTIONS_GUIDE } from "@/src/zelios/reactions";
import {
  PET_FEED_COST_POLVO,
  ZELIOS_GATHERING_MISSIONS,
  evaluateEquippedSets,
  getPetEggBonus,
  getPetEggStage,
  isPetIncubatorUnlocked,
  type ZeliosPetEggState,
} from "@/src/zelios/pet-incubator";
import type { ZeliosElement } from "@/src/zelios/types";

interface RealCompanionRow {
  userId: string;
  name: string;
  sign: string;
  element: string;
  level: number;
  maxHouseCleared: number;
  pvpRank: string;
  planTier?: string;
  photo?: string | null;
}

interface SavedFriendCompanion {
  userId: string;
  name: string;
  sign: string;
  element: string;
  level: number;
  bondLevel: number;
  addedAt: string;
}

interface ZeliosProgressionModalProps {
  isOpen: boolean;
  initialTab?: "tree" | "pet" | "friends";
  hero: Record<string, unknown>;
  onClose: () => void;
  onUpdateHero: (updatedHero: Record<string, unknown>) => void;
}

const ELEMENTS: ZeliosElement[] = ["Fuego", "Tierra", "Aire", "Agua"];

export function ZeliosProgressionModal({
  isOpen,
  initialTab = "tree",
  hero,
  onClose,
  onUpdateHero,
}: ZeliosProgressionModalProps) {
  const [tab, setTab] = useState<"tree" | "pet" | "friends">(initialTab);
  const [selectedEggElem, setSelectedEggElem] = useState<ZeliosElement>(
    (hero?.element as ZeliosElement) || "Aire"
  );
  const [eggName, setEggName] = useState("Nexo Astral");
  const [notice, setNotice] = useState<string | null>(null);
  const [players, setPlayers] = useState<RealCompanionRow[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setNotice(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || tab !== "friends") return;
    let active = true;
    setLoadingPlayers(true);
    apiFetch("/api/rpg/companions")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.companions && Array.isArray(data.companions)) {
          setPlayers(data.companions);
        }
      })
      .catch(() => {
        // Offline / local dev fallback
      })
      .finally(() => {
        if (active) setLoadingPlayers(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const heroLevel = Math.max(1, Number(hero?.level || 1));
  const clearedCount = Array.isArray(hero?.zeliosClearedChapters)
    ? hero.zeliosClearedChapters.length
    : 0;
  const polvo = Number(hero?.polvoEstelar || 0);
  const unlockedNodes = Array.isArray(hero?.zeliosTreeNodes)
    ? hero.zeliosTreeNodes.map(String)
    : [];
  const totalPts = getTotalTreePoints(heroLevel, clearedCount);
  const availablePts = getAvailableTreePoints(heroLevel, clearedCount, unlockedNodes);
  const treeBonuses = computeTreeBonuses(unlockedNodes);

  const eggUnlocked = isPetIncubatorUnlocked(heroLevel, clearedCount);
  const egg = (hero?.zeliosPetEgg as ZeliosPetEggState | null | undefined) || null;
  const eggStage = getPetEggStage(egg, eggUnlocked);
  const eggBonus = getPetEggBonus(egg, eggUnlocked);

  const today = getTodayDateString();
  const gatheringClaims = (hero?.zeliosGatheringClaims && typeof hero.zeliosGatheringClaims === "object"
    ? (hero.zeliosGatheringClaims as Record<string, string>)
    : {}) as Record<string, string>;
  const activeSets = evaluateEquippedSets(
    hero?.equipped as Record<string, Record<string, unknown> | null> | undefined
  );

  const savedFriends = Array.isArray(hero?.zeliosFriendCompanions)
    ? (hero.zeliosFriendCompanions as SavedFriendCompanion[])
    : [];

  const handleUnlockNode = (nodeId: string) => {
    const check = canUnlockTreeNode(nodeId, unlockedNodes, availablePts);
    if (!check.ok) {
      setNotice(check.reason || "No se puede desbloquear todavía.");
      return;
    }
    const nextNodes = Array.from(new Set([...unlockedNodes, nodeId]));
    onUpdateHero({ ...hero, zeliosTreeNodes: nextNodes });
    setNotice("Nodo desbloqueado. Tus stats en Zelios se actualizarán en el próximo combate.");
  };

  const handleResetTree = () => {
    if (unlockedNodes.length === 0) return;
    onUpdateHero({ ...hero, zeliosTreeNodes: [] });
    setNotice("Árbol de la Vida reiniciado. Recuperaste todos tus puntos.");
  };

  const handleStartIncubation = () => {
    if (!eggUnlocked) return;
    const cleanName = eggName.trim().slice(0, 24) || "Nexo Astral";
    const nextEgg: ZeliosPetEggState = {
      element: selectedEggElem,
      name: cleanName,
      feeds: 0,
      lastFeedDate: null,
    };
    onUpdateHero({ ...hero, zeliosPetEgg: nextEgg });
    setNotice(`¡Huevo de ${selectedEggElem} (${cleanName}) iniciado! Aliméntalo para eclosionarlo.`);
  };

  const handleFeedEgg = () => {
    if (!egg || !eggUnlocked) return;
    if (polvo < PET_FEED_COST_POLVO) {
      setNotice(`Necesitas ${PET_FEED_COST_POLVO} Polvo Estelar para alimentar a ${egg.name}.`);
      return;
    }
    const nextFeeds = egg.feeds + 1;
    const nextEgg: ZeliosPetEggState = {
      ...egg,
      feeds: nextFeeds,
      lastFeedDate: today,
    };
    onUpdateHero({
      ...hero,
      polvoEstelar: polvo - PET_FEED_COST_POLVO,
      zeliosPetEgg: nextEgg,
    });
    setNotice(
      nextFeeds === 3
        ? `¡${egg.name} ha eclosionado en Cría! Bono activo en combate.`
        : nextFeeds === 6
          ? `¡${egg.name} evolucionó a Compañero fiel! Bono máximo activo.`
          : `${egg.name} alimentado (${nextFeeds}/6).`
    );
  };

  const handleClaimGathering = (missionId: string, polvoReward: number, expReward: number) => {
    if (gatheringClaims[missionId] === today) return;
    const nextClaims = { ...gatheringClaims, [missionId]: today };
    onUpdateHero({
      ...hero,
      polvoEstelar: polvo + polvoReward,
      exp: Number(hero?.exp || 0) + expReward,
      zeliosGatheringClaims: nextClaims,
    });
    setNotice(`Recolección completada: +${polvoReward} Polvo Estelar · +${expReward} EXP.`);
  };

  const handleToggleFriend = (p: RealCompanionRow) => {
    const exists = savedFriends.some((f) => f.userId === p.userId);
    const nextFriends = exists
      ? savedFriends.filter((f) => f.userId !== p.userId)
      : [
          ...savedFriends.slice(0, 5),
          {
            userId: p.userId,
            name: p.name,
            sign: p.sign,
            element: p.element,
            level: p.level,
            bondLevel: 1,
            addedAt: today,
          },
        ];
    onUpdateHero({ ...hero, zeliosFriendCompanions: nextFriends });
    setNotice(
      exists
        ? `${p.name} eliminado de tus compañeros.`
        : `${p.name} añadido como compañero (Nv. de Vínculo 1).`
    );
  };

  const branches: TreeBranch[] = ["cuerpo", "zodia", "vinculo"];

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#071020] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0a172e] px-4 py-3.5 sm:px-6">
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-white sm:text-lg">
              Progresión Profunda · Zelios
            </h2>
            <p className="text-[11px] text-slate-300">
              Árbol de la Vida, Reacciones Elementales, Mascota, Sets y Compañeros reales.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-200 sm:inline-flex">
              <Coins className="h-3.5 w-3.5" /> {polvo}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Pestañas */}
        <div className="flex gap-1.5 border-b border-white/10 bg-[#060d1a] px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setTab("tree")}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
              tab === "tree"
                ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
          >
            <Network className="h-4 w-4" /> Árbol ({availablePts} pts)
          </button>
          <button
            type="button"
            onClick={() => setTab("pet")}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
              tab === "pet"
                ? "border-violet-400/60 bg-violet-500/20 text-violet-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
          >
            <Egg className="h-4 w-4" /> Mascota & Sets
          </button>
          <button
            type="button"
            onClick={() => setTab("friends")}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
              tab === "friends"
                ? "border-amber-400/60 bg-amber-500/20 text-amber-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
          >
            <Users className="h-4 w-4" /> Compañeros ({savedFriends.length})
          </button>
        </div>

        {notice && (
          <div className="mx-4 mt-3 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-100 sm:mx-6">
            {notice}
          </div>
        )}

        {/* Contenido */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {tab === "tree" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="space-y-0.5 text-xs text-slate-300">
                  <div>
                    Puntos disponibles: <strong className="text-cyan-300">{availablePts}</strong> /{" "}
                    {totalPts} (Nv.{heroLevel} + {clearedCount} Casas)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Bonos activos: +{treeBonuses.hp} HP · +{treeBonuses.patk} Fís · +
                    {treeBonuses.matk} Elem · +{treeBonuses.maxPulso} Zodia · +
                    {treeBonuses.zodiaRegen}/t Regen · +{treeBonuses.spd} VEL
                  </div>
                </div>
                <button
                  type="button"
                  disabled={unlockedNodes.length === 0}
                  onClick={handleResetTree}
                  className="min-h-[38px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40"
                >
                  Reiniciar puntos
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {branches.map((branch) => {
                  const meta = TREE_BRANCH_META[branch];
                  const nodes = TREE_OF_LIFE_NODES.filter((n) => n.branch === branch);
                  return (
                    <div
                      key={branch}
                      className="space-y-2.5 rounded-2xl border border-white/10 bg-[#050c18]/90 p-3.5"
                    >
                      <div>
                        <h3 className={`text-sm font-black uppercase tracking-wide ${meta.accent}`}>
                          {meta.label}
                        </h3>
                        <p className="text-[11px] text-slate-400">{meta.subtitle}</p>
                      </div>

                      <div className="space-y-2">
                        {nodes.map((node) => {
                          const owned = unlockedNodes.includes(node.id);
                          const check = canUnlockTreeNode(node.id, unlockedNodes, availablePts);
                          return (
                            <button
                              key={node.id}
                              type="button"
                              disabled={owned || !check.ok}
                              onClick={() => handleUnlockNode(node.id)}
                              className={`w-full rounded-xl border p-3 text-left transition ${
                                owned
                                  ? "border-emerald-400/45 bg-emerald-500/15"
                                  : check.ok
                                    ? "border-cyan-400/40 bg-cyan-500/10 hover:border-cyan-300"
                                    : "border-white/10 bg-white/[0.02] opacity-60"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">{node.name}</span>
                                <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${owned ? "border-emerald-400/40 text-emerald-200" : meta.badgeClass}`}>
                                  {owned ? "Activo" : `${node.cost} pt`}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-slate-300">{node.shortDesc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Guía rápida de Reacciones Elementales */}
              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                  <Sparkles className="h-4 w-4" /> Reacciones Elementales (activas en combate)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {ELEMENTAL_REACTIONS_GUIDE.map((rx) => (
                    <div
                      key={rx.name}
                      className="rounded-xl border border-white/10 bg-[#081224] p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-1 font-bold text-white">
                        <span>{rx.name}</span>
                        <span className="font-mono text-cyan-300">+{rx.bonusDamage}</span>
                      </div>
                      <p className="mt-0.5 text-slate-400">
                        {rx.elements[0]} + {rx.elements[1]} · {rx.effectText}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "pet" && (
            <>
              {/* Incubadora desbloqueable */}
              <div className="rounded-2xl border border-violet-400/35 bg-gradient-to-br from-violet-950/45 to-[#071122] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-violet-200">
                      <Egg className="h-4 w-4" /> Incubadora de Mascota Astral
                    </h3>
                    <p className="text-[11px] text-slate-300">{eggBonus.label}</p>
                  </div>
                  <span className="rounded-full border border-violet-400/40 bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-violet-100">
                    {eggStage === "locked"
                      ? "Bloqueada"
                      : eggStage === "egg"
                        ? "Huevo"
                        : eggStage === "hatchling"
                          ? "Cría"
                          : "Compañero"}
                  </span>
                </div>

                {!eggUnlocked ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-slate-300">
                    <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                    Se desbloquea al alcanzar <strong>Nivel 2</strong> o purificar{" "}
                    <strong>1 Casa</strong> del Mapa Estelar.
                  </div>
                ) : !egg ? (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {ELEMENTS.map((el) => (
                        <button
                          key={el}
                          type="button"
                          onClick={() => setSelectedEggElem(el)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                            selectedEggElem === el
                              ? "border-violet-300 bg-violet-500/25 text-white"
                              : "border-white/10 bg-white/5 text-slate-300"
                          }`}
                        >
                          <ElementIcon element={el} size={16} /> {el}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={eggName}
                        onChange={(e) => setEggName(e.target.value)}
                        maxLength={24}
                        placeholder="Nombre de tu mascota"
                        className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white outline-none focus:border-violet-400"
                      />
                      <button
                        type="button"
                        onClick={handleStartIncubation}
                        className="min-h-[40px] rounded-xl bg-violet-400 px-4 text-xs font-black text-black"
                      >
                        Iniciar Incubación
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3">
                    <div className="flex items-center gap-2.5">
                      <ElementIcon element={egg.element} size={28} />
                      <div>
                        <div className="text-sm font-bold text-white">{egg.name}</div>
                        <div className="text-[11px] text-slate-300">
                          Progreso: {egg.feeds}/6 alimentaciones ({egg.element})
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={polvo < PET_FEED_COST_POLVO}
                      onClick={handleFeedEgg}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-xs font-black text-black disabled:opacity-40"
                    >
                      <Flame className="h-3.5 w-3.5" /> Alimentar ({PET_FEED_COST_POLVO} ✦)
                    </button>
                  </div>
                )}
              </div>

              {/* Sets de equipo */}
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
                  Sets de Equipo Activos ({activeSets.length})
                </h3>
                {activeSets.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-slate-400">
                    Equipa piezas con afinidad elemental (Solar, Telúrico, Éter o Abisal) en el Taller de Dax para activar bonos de conjunto.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeSets.map(({ set, matchedPieces }) => (
                      <div
                        key={set.id}
                        className="rounded-xl border border-cyan-400/30 bg-[#081224] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-white">
                          <span>{set.name}</span>
                          <span className="font-mono text-cyan-300">{matchedPieces}/3 piezas</span>
                        </div>
                        <p className={`mt-1 text-[11px] ${matchedPieces >= 2 ? "text-emerald-300" : "text-slate-400"}`}>
                          2p: {set.twoPiece}
                        </p>
                        <p className={`text-[11px] ${matchedPieces >= 3 ? "text-emerald-300" : "text-slate-400"}`}>
                          3p: {set.threePiece}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Misiones de Recolección por material */}
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Misiones de Recolección Diarias
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ZELIOS_GATHERING_MISSIONS.map((m) => {
                    const claimed = gatheringClaims[m.id] === today;
                    return (
                      <div
                        key={m.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-[#081224] p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                              <ElementIcon element={m.element} size={16} /> {m.material}
                            </span>
                            <span className="font-mono text-[10px] text-amber-300">
                              +{m.polvoReward} ✦ · +{m.expReward} EXP
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{m.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={claimed}
                          onClick={() => handleClaimGathering(m.id, m.polvoReward, m.expReward)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-cyan-500/20 text-xs font-bold text-cyan-100 hover:bg-cyan-500/30 disabled:bg-emerald-500/15 disabled:text-emerald-200"
                        >
                          {claimed ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Recolectado hoy
                            </>
                          ) : (
                            "Recolectar"
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === "friends" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
                Invita perfiles reales de jugadores de Zodia como compañeros sincronizados: su nivel refleja el progreso real de su dueño y el <strong>Nivel de Vínculo</strong> crece al compartir partidas (y futuras salas Co-op / Raids).
              </div>

              {loadingPlayers ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Cargando jugadores reales…
                </p>
              ) : players.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                  Aún no hay otros perfiles RPG disponibles o estás en entorno local sin D1.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {players.map((p) => {
                    const saved = savedFriends.find((f) => f.userId === p.userId);
                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#081224] p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black/50">
                            {p.photo ? (
                              <img src={p.photo} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <ElementIcon element={p.element} size={22} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{p.name}</div>
                            <div className="text-[11px] text-slate-400">
                              Nv.{p.level} · {p.sign} · {p.element}
                              {saved ? ` · Vínculo Nv.${saved.bondLevel}` : ""}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFriend(p)}
                          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-bold ${
                            saved
                              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "border-amber-400/45 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25"
                          }`}
                        >
                          {saved ? (
                            "Añadido"
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" /> Añadir
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
