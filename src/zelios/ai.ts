import { manhattan } from "@/src/game/utils";
import {
  canUseSkill,
  getActiveUnit,
  getAvailableMoves,
  getBasicAttackTargets,
  getSkillTargets,
  getUnitAt,
} from "./engine";
import type { BoardPos, ZeliosAction, ZeliosMatchState, ZeliosUnit } from "./types";

function getClosestOpponent(state: ZeliosMatchState, unit: ZeliosUnit): ZeliosUnit | null {
  let best: ZeliosUnit | null = null;
  let bestDist = Infinity;
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    const d = manhattan(unit.pos, other.pos);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

function getMostWoundedAlly(state: ZeliosMatchState, unit: ZeliosUnit): ZeliosUnit | null {
  let best: ZeliosUnit | null = null;
  let lowestRatio = 0.78;
  for (const other of state.units) {
    if (!other.alive || other.team !== unit.team) continue;
    const ratio = other.hp / other.maxHp;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      best = other;
    }
  }
  return best;
}

/**
 * IA táctica ligera para el Imperio y el modo Auto-Batalla de Dax / Jugador.
 * Prioridad: habilidad útil -> ataque básico 0 pulso -> acercarse -> finalizar turno.
 */
export function chooseZeliosAiAction(state: ZeliosMatchState): ZeliosAction | null {
  if (state.phase !== "active") return null;
  const unit = getActiveUnit(state);
  if (!unit || !unit.alive) return null;

  // 1. Revisar si conviene lanzar una habilidad (soporte o daño)
  for (const idx of [0, 1] as const) {
    const check = canUseSkill(unit, idx);
    if (!check.ok) continue;
    const skill = unit.skills[idx];
    const targets = getSkillTargets(state, unit, idx);
    if (targets.length === 0) continue;

    if (skill.targetKind === "ally") {
      const wounded = getMostWoundedAlly(state, unit);
      if (wounded && targets.some((t) => t.x === wounded.pos.x && t.y === wounded.pos.y)) {
        return { type: "skill", unitId: unit.id, skillIndex: idx, target: wounded.pos };
      }
      continue;
    }

    // Daño: elegir el objetivo con menor HP actual (o mayor prioridad si es jugador)
    let bestTarget: BoardPos | null = null;
    let bestScore = -Infinity;
    for (const pos of targets) {
      const occ = getUnitAt(state, pos);
      const score = occ && occ.team !== unit.team ? 200 - occ.hp + (occ.isPlayerHero ? 15 : 0) : 10;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = pos;
      }
    }
    if (bestTarget && bestScore > 15) {
      return { type: "skill", unitId: unit.id, skillIndex: idx, target: bestTarget };
    }
  }

  // 2. Ataque básico gratuito (0 pulso, 1x/turno)
  const basicTargets = getBasicAttackTargets(state, unit);
  if (basicTargets.length > 0) {
    let bestPos = basicTargets[0];
    let lowestHp = Infinity;
    for (const pos of basicTargets) {
      const occ = getUnitAt(state, pos);
      if (occ && occ.hp < lowestHp) {
        lowestHp = occ.hp;
        bestPos = pos;
      }
    }
    return { type: "attack", unitId: unit.id, target: bestPos };
  }

  // 3. Moverse hacia el enemigo más cercano (si aún tiene deriva)
  const opponent = getClosestOpponent(state, unit);
  if (opponent && !unit.isPillar && unit.deriva > 0) {
    const moves = getAvailableMoves(state, unit);
    if (moves.length > 0) {
      const curDist = manhattan(unit.pos, opponent.pos);
      let bestMove: BoardPos | null = null;
      let bestDist = curDist;
      for (const pos of moves) {
        const d = manhattan(pos, opponent.pos);
        // Evitar terminar pegado si el rango básico es largo (arquitectos/magos)
        const desiredDist = unit.basicAttackRange >= 3 ? 2 : 1;
        if (d < bestDist && d >= Math.min(1, desiredDist)) {
          bestDist = d;
          bestMove = pos;
        }
      }
      if (bestMove) {
        return { type: "move", unitId: unit.id, to: bestMove };
      }
    }
  }

  // 4. Terminar turno
  return { type: "end_turn", unitId: unit.id };
}
