import type { GameAction, MatchState } from "@/src/types/game";
import {
  areEnemies,
  getAbilityTargets,
  getActiveUnit,
  getAvailableMoves,
  getBasicAttackTargets,
  getUnitAt,
  previewAbility,
  previewBasicAttack,
} from "./engine";
import { manhattan } from "./utils";

/**
 * IA táctica determinista opcional para demostración o modo Live Auto-Batalla.
 * Evalúa habilidades y movimiento sin usar azar.
 */
export function chooseAiAction(state: MatchState): GameAction | null {
  if (state.phase !== "active") return null;
  const active = getActiveUnit(state);
  if (!active || !active.alive || active.isDecoy) return null;

  // 1. Buscar la mejor habilidad disponible.
  let bestAbility: { action: GameAction; score: number } | null = null;

  for (const idx of [0, 1] as const) {
    const targets = getAbilityTargets(state, active.id, idx);
    for (const target of targets) {
      const preview = previewAbility(state, active.id, idx, target);
      if (!preview.valid) continue;
      let score = 0;

      if (preview.estimatedDamage) score += preview.estimatedDamage * 2;
      if (preview.estimatedHeal) {
        const ally = getUnitAt(state, target);
        if (ally && ally.hp < ally.maxHp * 0.85) {
          score += preview.estimatedHeal * 1.8;
        }
      }
      if (preview.estimatedShield) score += preview.estimatedShield * 1.4;
      if (preview.pushPreview?.collision) score += 12;
      if (preview.resonanceBonus) score += 8;

      // Incentivar habilidades tácticas de soporte/control aunque no tengan daño directo.
      if (active.sign === "leo" && idx === 1) {
        const t = getUnitAt(state, target);
        if (t && t.status.focusTurns === 0) score += 16;
      }
      if (active.sign === "capricornio" && idx === 0 && active.shield < 12) {
        const t = getUnitAt(state, target);
        if (t && t.id === active.id) score += 18;
      }
      if (active.sign === "geminis" && idx === 0) {
        score += 10;
      }
      if (active.sign === "piscis" && idx === 0) {
        score += 12;
      }

      if (score > 0 && (!bestAbility || score > bestAbility.score)) {
        bestAbility = {
          action: { type: "ability", unitId: active.id, abilityIndex: idx, target },
          score,
        };
      }
    }
  }

  if (bestAbility && bestAbility.score >= 12) {
    return bestAbility.action;
  }

  // 1.5. Ataque básico gratuito (0 pulso) si hay enemigo al alcance.
  const attackTargets = getBasicAttackTargets(state, active.id);
  if (attackTargets.length > 0) {
    let bestTarget = attackTargets[0];
    let bestDmg = -1;
    for (const target of attackTargets) {
      const prev = previewBasicAttack(state, active.id, target);
      if (prev.valid && (prev.estimatedDamage ?? 0) > bestDmg) {
        bestDmg = prev.estimatedDamage ?? 0;
        bestTarget = target;
      }
    }
    return { type: "attack", unitId: active.id, target: bestTarget };
  }

  // 2. Acercarse al enemigo más cercano si hay deriva.
  const moves = getAvailableMoves(state, active.id);
  const enemies = state.units.filter((u) => u.alive && !u.isDecoy && areEnemies(active, u));
  if (moves.length > 0 && enemies.length > 0) {
    let bestMove = moves[0];
    let bestDist = Infinity;

    for (const pos of moves) {
      const minEnemyDist = Math.min(...enemies.map((e) => manhattan(pos, e.pos)));
      const idealDist = active.sign === "leo" || active.sign === "capricornio" ? 1 : 2;
      const penalty = Math.abs(minEnemyDist - idealDist);
      if (penalty < bestDist) {
        bestDist = penalty;
        bestMove = pos;
      }
    }

    const currentMin = Math.min(...enemies.map((e) => manhattan(active.pos, e.pos)));
    const newMin = Math.min(...enemies.map((e) => manhattan(bestMove, e.pos)));
    if (newMin < currentMin) {
      return { type: "move", unitId: active.id, to: bestMove };
    }
  }

  return { type: "end_turn", unitId: active.id };
}
