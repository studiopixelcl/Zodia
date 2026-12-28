import { manhattan } from "@/src/game/utils";
import {
  canUseSkill,
  getActiveUnit,
  getAvailableMoves,
  getBasicAttackTargets,
  getElementalAdvantage,
  getSkillTargets,
  getTileEffect,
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
  let lowestRatio = 0.82;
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
 * IA táctica mejorada para el Imperio y el modo Auto-Batalla de Dax / Jugador.
 * Evalúa: soporte a aliados heridos, ventaja elemental (+35%), nodos Zodia Puro,
 * placaje para tanques y distancia óptima para tiradores/magos.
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

    let bestTarget: BoardPos | null = null;
    let bestScore = -Infinity;
    for (const pos of targets) {
      const occ = getUnitAt(state, pos);
      if (!occ || occ.team === unit.team) continue;
      const adv = getElementalAdvantage(unit.element, occ.element);
      const advBonus = adv === "super" ? 45 : adv === "resist" ? -25 : 0;
      const bossFocus = occ.isPlayerHero ? 18 : 0;
      const score = 200 - occ.hp + advBonus + bossFocus;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = pos;
      }
    }
    if (bestTarget && bestScore > 15) {
      return { type: "skill", unitId: unit.id, skillIndex: idx, target: bestTarget };
    }
  }

  // 2. Ataque básico gratuito (0 pulso, 1x/turno) priorizando ventaja elemental y baja vida
  const basicTargets = getBasicAttackTargets(state, unit);
  if (basicTargets.length > 0) {
    let bestPos = basicTargets[0];
    let bestScore = -Infinity;
    for (const pos of basicTargets) {
      const occ = getUnitAt(state, pos);
      if (!occ) continue;
      const adv = getElementalAdvantage(unit.element, occ.element);
      const score = 180 - occ.hp + (adv === "super" ? 35 : adv === "resist" ? -20 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestPos = pos;
      }
    }
    return { type: "attack", unitId: unit.id, target: bestPos };
  }

  // 3. Moverse tácticamente (respetando BFS, evitando corrupción y buscando Zodia Puro / distancia óptima)
  const opponent = getClosestOpponent(state, unit);
  if (opponent && !unit.isPillar && unit.deriva > 0) {
    const moves = getAvailableMoves(state, unit);
    if (moves.length > 0) {
      const isTank = unit.tackle >= 24;
      const desiredDist = isTank ? 1 : Math.max(1, unit.basicAttackRange - 1);
      let bestMove: BoardPos | null = null;
      let bestMoveScore = -Infinity;
      const curDist = manhattan(unit.pos, opponent.pos);

      for (const pos of moves) {
        const d = manhattan(pos, opponent.pos);
        const tile = getTileEffect(state, pos);
        const pureBonus = tile?.kind === "zodia_pure" ? 18 : 0;
        const corruptPenalty =
          unit.team === "zelios" && tile?.kind === "zodia_corrupt" ? -25 : 0;
        const distScore = (curDist - Math.abs(d - desiredDist)) * 12;
        const score = distScore + pureBonus + corruptPenalty;
        if (score > bestMoveScore && d < curDist) {
          bestMoveScore = score;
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
