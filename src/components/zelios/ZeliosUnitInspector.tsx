"use client";

import React from "react";
import { Eye, EyeOff, Shield, Sparkles, Sword, X, Zap } from "lucide-react";
import { ViewportPortal } from "@/src/components/ui/ViewportPortal";
import { getElementRelations, getElementalAdvantage } from "@/src/zelios/engine";
import { ElementIcon } from "@/src/components/ui/ElementIcon";
import type { ZeliosUnit } from "@/src/zelios/types";

interface ZeliosUnitInspectorProps {
  unit: ZeliosUnit | null;
  activeUnit?: ZeliosUnit;
  onClose: () => void;
}

const ELEM_BADGE: Record<string, string> = {
  Fuego: "border-orange-400/50 bg-orange-500/15 text-orange-200",
  Tierra: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
  Aire: "border-cyan-400/50 bg-cyan-500/15 text-cyan-200",
  Agua: "border-blue-400/50 bg-blue-500/15 text-blue-200",
};

export function ZeliosUnitInspector({ unit, activeUnit, onClose }: ZeliosUnitInspectorProps) {
  if (!unit) return null;

  const rel = getElementRelations(unit.element);
  const vsActive =
    activeUnit && activeUnit.id !== unit.id && activeUnit.team !== unit.team
      ? getElementalAdvantage(activeUnit.element, unit.element)
      : null;

  const statuses: string[] = [];
  if (unit.status.overloadTurns > 0) statuses.push(`Sobrecarga (+25% daño) · ${unit.status.overloadTurns}T`);
  if (unit.status.defBreakTurns > 0) statuses.push(`Defensa rota (-30%) · ${unit.status.defBreakTurns}T`);
  if (unit.status.slowTurns > 0) statuses.push(`Ralentizado (-1 deriva) · ${unit.status.slowTurns}T`);
  if (unit.status.atkBuffTurns > 0) statuses.push(`Ataque +25% · ${unit.status.atkBuffTurns}T`);
  if (unit.status.evasionTurns > 0) statuses.push(`Evasión 50% · ${unit.status.evasionTurns}T`);
  if (unit.status.dotTurns > 0) {
    statuses.push(
      `${unit.status.dotKind === "burn" ? "Quemadura" : "Veneno"} (${unit.status.dotDamage}/T) · ${unit.status.dotTurns}T`
    );
  }
  if (unit.status.stunned) statuses.push("Interferencia (pierde pulso)");

  return (
    <ViewportPortal>
      <div
        className="arena-scope safe-modal fixed inset-0 z-[99994] flex items-center justify-center bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-400/40 bg-[#071120] text-slate-100 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#0b1b30] to-[#120d22] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 text-2xl ${
                  unit.team === "zelios"
                    ? "border-cyan-400 bg-cyan-500/15"
                    : "border-rose-400 bg-rose-500/15"
                }`}
              >
                {unit.avatarUrl ? (
                  <img src={unit.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span>{unit.glyph}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="truncate text-base font-black text-white">{unit.name}</h3>
                  {unit.isBoss && (
                    <span className="rounded-md bg-amber-400 px-1.5 py-[1px] text-[9px] font-black text-black">
                      JEFE
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                  <span>{unit.title || unit.sign}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-[1px] text-[10px] font-bold ${
                      ELEM_BADGE[unit.element] || "border-white/20 text-slate-200"
                    }`}
                  >
                    <ElementIcon element={unit.element} size={13} />
                    {unit.element}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 hover:bg-rose-500/20"
              aria-label="Cerrar ficha"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="slim-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {/* Escáner de Dax: Fortalezas y Debilidades */}
            <div className="rounded-2xl border border-cyan-500/25 bg-[#0a182c] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" /> Escáner de Dax · Afinidad Elemental
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2">
                  <div className="text-[10px] text-emerald-300">Fuerte contra (+35%)</div>
                  <div className="font-black text-white">{rel.strongAgainst}</div>
                </div>
                <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-2">
                  <div className="text-[10px] text-rose-300">Débil contra (+35% recibido)</div>
                  <div className="font-black text-white">{rel.weakAgainst}</div>
                </div>
              </div>
              {vsActive && (
                <div
                  className={`mt-2 rounded-xl border px-3 py-1.5 text-center text-xs font-bold ${
                    vsActive === "super"
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                      : vsActive === "resist"
                        ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                        : "border-white/10 bg-white/5 text-slate-300"
                  }`}
                >
                  {vsActive === "super"
                    ? `¡Tu elemento (${activeUnit?.element}) le hace +35% de daño!`
                    : vsActive === "resist"
                      ? `Cuidado: resiste tu elemento (${activeUnit?.element}) (-25% daño).`
                      : `Emparejamiento elemental neutro (${activeUnit?.element} vs ${unit.element}).`}
                </div>
              )}
            </div>

            {/* Stats principales */}
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">HP</div>
                <div className="font-mono font-black text-cyan-200">
                  {unit.hp}/{unit.maxHp}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">ESCUDO</div>
                <div className="font-mono font-black text-sky-300">{unit.shield}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">PULSO</div>
                <div className="font-mono font-black text-amber-300">
                  {unit.pulso}/{unit.maxPulso}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">PM</div>
                <div className="font-mono font-black text-emerald-300">{unit.maxDeriva} PM</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">ATQ F/M</div>
                <div className="font-mono font-bold text-white">
                  {unit.patk}/{unit.matk}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">DEF F/M</div>
                <div className="font-mono font-bold text-white">
                  {unit.pdef}/{unit.mdef}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">PLAC / HUIDA</div>
                <div className="font-mono font-bold text-amber-200">
                  {unit.tackle} / {unit.dodge}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[9px] text-slate-400">VEL / CRIT</div>
                <div className="font-mono font-bold text-white">
                  {unit.spd} / {Math.round(unit.critRate * 100)}%
                </div>
              </div>
            </div>

            {/* Estados activos */}
            {statuses.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {statuses.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}

            {/* Movimientos y Habilidades con Alcance + LdV */}
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Movimientos y Habilidades
              </div>

              {/* Ataque básico */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <Sword className="h-3.5 w-3.5 text-rose-300" /> {unit.basicAttackName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-300">
                    0P · Alc. 1–{unit.basicAttackRange}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
                  <span className="inline-flex items-center gap-1 text-cyan-300">
                    <Eye className="h-3 w-3" /> Requiere LdV
                  </span>
                  <span>· {unit.basicAttackType === "magical" ? "Mágico" : "Físico"}</span>
                  {unit.weaponName && <span className="text-amber-200">· Arma: {unit.weaponName}</span>}
                </div>
              </div>

              {/* Habilidades */}
              {unit.skills.map((sk) => {
                const needsLoS = sk.requiresLoS !== false;
                return (
                  <div key={sk.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        {sk.targetKind === "ally" ? (
                          <Shield className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <Zap className="h-3.5 w-3.5 text-amber-300" />
                        )}
                        {sk.name}
                      </span>
                      <span className="font-mono text-[10px] text-cyan-300">
                        {sk.pulsoCost}P · Alc. {sk.minRange}–{sk.maxRange}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{sk.description}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          needsLoS ? "text-cyan-300" : "text-emerald-300"
                        }`}
                      >
                        {needsLoS ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        {needsLoS ? "Requiere LdV" : "Ignora LdV"}
                      </span>
                      <span className="text-slate-400">
                        · {sk.aoeShape === "cross" ? "Área en Cruz" : "Individual"}
                      </span>
                      <span className="text-slate-400">
                        · {sk.damageType === "magical" ? "Mágico" : "Físico"}
                      </span>
                      <span className="text-slate-400">· Recarga {sk.cooldown}T</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
