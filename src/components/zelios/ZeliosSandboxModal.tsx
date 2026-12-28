"use client";

import React, { useState } from "react";
import { FlaskConical, Play, Plus, Trash2, X } from "lucide-react";
import { ViewportPortal } from "@/src/components/ui/ViewportPortal";
import { ZODIAC_HERO_CLASSES } from "@/src/components/astral/rpg/rpg-data";
import { ZELIOS_SANDBOX_ENEMY_TEMPLATES } from "@/src/zelios/chapters";
import type { BoardPos, ZeliosChapter, ZeliosTileKind } from "@/src/zelios/types";

export interface SandboxLaunchConfig {
  chapter: ZeliosChapter;
  heroOverride: Record<string, unknown>;
  includeDax: boolean;
  controlAllTeams: boolean;
}

interface ZeliosSandboxModalProps {
  isOpen: boolean;
  baseHero: Record<string, unknown>;
  onClose: () => void;
  onLaunch: (config: SandboxLaunchConfig) => void;
}

type MapPreset = "abierto" | "pilares" | "trinchera" | "laberinto";

function buildPresetTiles(
  preset: MapPreset,
  size: number
): Array<{ kind: ZeliosTileKind; pos: BoardPos; intensity?: number; persistent?: boolean; label?: string }> {
  const tiles: Array<{ kind: ZeliosTileKind; pos: BoardPos; intensity?: number; persistent?: boolean; label?: string }> = [];
  const mid = Math.floor(size / 2);

  if (preset === "pilares") {
    tiles.push(
      { kind: "cover", pos: { x: mid - 1, y: mid }, persistent: true, label: "Pilar" },
      { kind: "cover", pos: { x: mid + 1, y: mid - 1 }, persistent: true, label: "Pilar" },
      { kind: "zodia_pure", pos: { x: mid, y: mid }, intensity: 2, persistent: true }
    );
  } else if (preset === "trinchera") {
    for (let x = 1; x < size - 1; x++) {
      if (x === mid) continue;
      tiles.push({ kind: "cover", pos: { x, y: mid }, persistent: true, label: "Muro" });
    }
    tiles.push(
      { kind: "zodia_pure", pos: { x: mid, y: mid + 1 }, intensity: 2, persistent: true },
      { kind: "zodia_corrupt", pos: { x: mid, y: mid - 1 }, persistent: true }
    );
  } else if (preset === "laberinto") {
    tiles.push(
      { kind: "cover", pos: { x: 2, y: 2 }, persistent: true },
      { kind: "cover", pos: { x: 2, y: 3 }, persistent: true },
      { kind: "cover", pos: { x: size - 3, y: mid }, persistent: true },
      { kind: "cover", pos: { x: size - 3, y: mid + 1 }, persistent: true },
      { kind: "cover", pos: { x: mid, y: 2 }, persistent: true },
      { kind: "zodia_pure", pos: { x: mid, y: mid }, intensity: 3, persistent: true }
    );
  } else {
    tiles.push(
      { kind: "zodia_pure", pos: { x: mid, y: mid }, intensity: 2, persistent: true },
      { kind: "zodia_corrupt", pos: { x: mid + 1, y: 1 }, persistent: true }
    );
  }
  return tiles;
}

export function ZeliosSandboxModal({
  isOpen,
  baseHero,
  onClose,
  onLaunch,
}: ZeliosSandboxModalProps) {
  const signs = Object.keys(ZODIAC_HERO_CLASSES);
  const [boardSize, setBoardSize] = useState<7 | 8 | 9>(8);
  const [preset, setPreset] = useState<MapPreset>("pilares");
  const [sign, setSign] = useState<string>(String(baseHero?.sign || "Libra"));
  const [level, setLevel] = useState<number>(Math.max(1, Math.min(10, Number(baseHero?.level || 3))));
  const [includeDax, setIncludeDax] = useState(true);
  const [controlAllTeams, setControlAllTeams] = useState(false);
  const [selectedEnemyIds, setSelectedEnemyIds] = useState<string[]>([
    "bestia_1",
    "kormin_sombra",
  ]);

  if (!isOpen) return null;

  const toggleAddEnemy = (id: string) => {
    if (selectedEnemyIds.length >= 4) return;
    setSelectedEnemyIds((prev) => [...prev, id]);
  };

  const removeEnemyAt = (idx: number) => {
    setSelectedEnemyIds((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleStart = () => {
    const cls = (ZODIAC_HERO_CLASSES as Record<string, { element: string }>)[sign] || {
      element: "Fuego",
    };
    const enemySpots: BoardPos[] = [
      { x: Math.min(boardSize - 2, 4), y: 1 },
      { x: Math.min(boardSize - 1, 5), y: 2 },
      { x: 2, y: 1 },
      { x: Math.min(boardSize - 1, 6), y: 1 },
    ];
    const ids = selectedEnemyIds.length > 0 ? selectedEnemyIds : ["bestia_1"];
    const enemies = ids.map((tplId, idx) => {
      const tpl =
        ZELIOS_SANDBOX_ENEMY_TEMPLATES.find((e) => e.id === tplId) ||
        ZELIOS_SANDBOX_ENEMY_TEMPLATES[0];
      return {
        ...tpl,
        id: `sbx_${tpl.id}_${idx}`,
        pos: { ...enemySpots[idx % enemySpots.length] },
      };
    });

    const spawnTiles: BoardPos[] = [
      { x: 1, y: boardSize - 2 },
      { x: 2, y: boardSize - 2 },
      { x: 3, y: boardSize - 2 },
      { x: 1, y: boardSize - 1 },
      { x: 2, y: boardSize - 1 },
    ];

    const chapter: ZeliosChapter = {
      id: "sandbox",
      number: 0,
      title: `Laboratorio (${boardSize}×${boardSize} · ${preset})`,
      location: "Entorno de Pruebas de Zelios",
      excerpt: "Simulación libre para probar hechizos, LdV, placaje y composiciones.",
      difficulty: "Normal",
      recommendedLevel: level,
      accent: "#a78bfa",
      boardSize,
      playerSpawnTiles: spawnTiles,
      enemies,
      initialTiles: buildPresetTiles(preset, boardSize),
      rewards: { exp: 0, polvoEstelar: 0, dropChance: 0 },
    };

    onLaunch({
      chapter,
      heroOverride: {
        ...baseHero,
        name: `${String(baseHero?.name || "Zelio")} (Prueba)`,
        sign,
        element: cls.element,
        level,
      },
      includeDax,
      controlAllTeams,
    });
  };

  return (
    <ViewportPortal>
      <div className="arena-scope fixed inset-0 z-[99995] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5">
        <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-violet-400/40 bg-[#080d1f] text-slate-100 shadow-2xl">
          <div className="flex items-center justify-between border-b border-violet-500/20 bg-gradient-to-r from-[#1a1033] to-[#0a162d] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-400/50 bg-violet-500/20 text-violet-200">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-white sm:text-lg">
                  Entorno de Pruebas · Sandbox Zelios
                </h2>
                <p className="text-xs text-violet-200/80">
                  No gasta consumibles ni altera tu progreso real de Crónicas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-rose-500/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="slim-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            {/* Mapa y Obstáculos */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  Tamaño del Tablero
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([7, 8, 9] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setBoardSize(sz)}
                      className={`rounded-xl border py-2 text-xs font-black ${
                        boardSize === sz
                          ? "border-violet-400 bg-violet-500/25 text-white"
                          : "border-white/10 bg-black/30 text-slate-300"
                      }`}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  Distribución de Obstáculos
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["abierto", "Abierto"],
                      ["pilares", "Pilares"],
                      ["trinchera", "Trinchera"],
                      ["laberinto", "Laberinto"],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreset(id)}
                      className={`rounded-xl border py-1.5 text-xs font-bold ${
                        preset === id
                          ? "border-cyan-400 bg-cyan-500/25 text-white"
                          : "border-white/10 bg-black/30 text-slate-300"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Personaje */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  Héroe de Prueba (12 Signos)
                </span>
                <span className="font-mono text-xs font-bold text-cyan-300">Nivel {level}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={sign}
                  onChange={(e) => setSign(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0b152a] px-3 py-2 text-xs font-bold text-white"
                >
                  {signs.map((s) => (
                    <option key={s} value={s}>
                      {s} ({(ZODIAC_HERO_CLASSES as Record<string, { element: string }>)[s]?.element})
                    </option>
                  ))}
                </select>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value))}
                  className="accent-cyan-400"
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={includeDax}
                    onChange={(e) => setIncludeDax(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Incluir a Dax (Aliado Arquitecto)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-violet-200">
                  <input
                    type="checkbox"
                    checked={controlAllTeams}
                    onChange={(e) => setControlAllTeams(e.target.checked)}
                    className="accent-violet-400"
                  />
                  Controlar ambos bandos manualmente
                </label>
              </div>
            </div>

            {/* Enemigos activos */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
                  Enemigos en Arena ({selectedEnemyIds.length}/4)
                </span>
              </div>
              <div className="mb-3 flex flex-wrap gap-2">
                {selectedEnemyIds.map((id, idx) => {
                  const e = ZELIOS_SANDBOX_ENEMY_TEMPLATES.find((x) => x.id === id);
                  return (
                    <span
                      key={`${id}_${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-100"
                    >
                      <span>{e?.glyph || "◈"} {e?.name || id}</span>
                      <button
                        type="button"
                        onClick={() => removeEnemyAt(idx)}
                        className="text-rose-300 hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {ZELIOS_SANDBOX_ENEMY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={selectedEnemyIds.length >= 4}
                    onClick={() => toggleAddEnemy(tpl.id)}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-200 hover:border-rose-400/40 disabled:opacity-40"
                  >
                    <span className="truncate">
                      {tpl.isBoss ? "♛ " : ""}
                      {tpl.name}
                    </span>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#050a16] px-5 py-3.5">
            <button
              type="button"
              onClick={handleStart}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-400 via-cyan-400 to-sky-400 py-3.5 text-sm font-black uppercase tracking-wider text-black hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Iniciar Simulación de Prueba
            </button>
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
