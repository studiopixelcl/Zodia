import { describe, expect, it } from "vitest";
import {
  canUnlockTreeNode,
  computeTreeBonuses,
  getAvailableTreePoints,
  getTotalTreePoints,
} from "../tree-of-life";
import { resolveElementalReaction } from "../reactions";
import {
  evaluateEquippedSets,
  getPetEggBonus,
  getPetEggStage,
  isPetIncubatorUnlocked,
} from "../pet-incubator";

describe("Zelios Bloque 4 · Árbol de la Vida", () => {
  it("calcula puntos totales y disponibles correctamente", () => {
    expect(getTotalTreePoints(3, 2)).toBe(5);
    expect(getAvailableTreePoints(3, 2, ["cuerpo_1", "zodia_1"])).toBe(3);
  });

  it("exige prerequisitos antes de desbloquear nodos avanzados", () => {
    expect(canUnlockTreeNode("zodia_2", [], 5).ok).toBe(false);
    expect(canUnlockTreeNode("zodia_2", ["zodia_1"], 1).ok).toBe(false);
    expect(canUnlockTreeNode("zodia_2", ["zodia_1"], 2).ok).toBe(true);
  });

  it("suma bonificaciones de stats incluyendo regeneración de Zodia", () => {
    const bonuses = computeTreeBonuses(["cuerpo_1", "zodia_1", "zodia_2", "vinculo_1"]);
    expect(bonuses.hp).toBe(16);
    expect(bonuses.matk).toBe(5);
    expect(bonuses.maxPulso).toBe(1);
    expect(bonuses.zodiaRegen).toBe(1);
    expect(bonuses.spd).toBe(4);
    expect(bonuses.dodge).toBe(8);
  });
});

describe("Zelios Bloque 4 · Reacciones Elementales", () => {
  it("resuelve reacciones simétricas entre dos elementos distintos", () => {
    expect(resolveElementalReaction("Fuego", "Agua")?.id).toBe("vaporizacion");
    expect(resolveElementalReaction("Agua", "Fuego")?.id).toBe("vaporizacion");
    expect(resolveElementalReaction("Aire", "Fuego")?.bonusDamage).toBe(14);
    expect(resolveElementalReaction("Tierra", "Agua")?.id).toBe("raices");
    expect(resolveElementalReaction("Fuego", "Fuego")).toBeNull();
    expect(resolveElementalReaction(undefined, "Fuego")).toBeNull();
  });
});

describe("Zelios Bloque 4 · Incubadora y Sets", () => {
  it("desbloquea la mascota al nivel 2 o al purificar 1 Casa", () => {
    expect(isPetIncubatorUnlocked(1, 0)).toBe(false);
    expect(isPetIncubatorUnlocked(2, 0)).toBe(true);
    expect(isPetIncubatorUnlocked(1, 1)).toBe(true);
  });

  it("evoluciona Huevo -> Cría -> Compañero y escala bonos", () => {
    expect(getPetEggStage(null, false)).toBe("locked");
    expect(getPetEggStage({ element: "Fuego", name: "Sol", feeds: 1 }, true)).toBe("egg");
    expect(getPetEggStage({ element: "Fuego", name: "Sol", feeds: 3 }, true)).toBe("hatchling");
    expect(getPetEggStage({ element: "Fuego", name: "Sol", feeds: 6 }, true)).toBe("companion");
    expect(getPetEggBonus({ element: "Fuego", name: "Sol", feeds: 6 }, true).hp).toBe(22);
  });

  it("detecta piezas coincidentes de sets equipados", () => {
    const sets = evaluateEquippedSets({
      weapon: { name: "Espada Solar" },
      armor: { name: "Manto de Llama" },
    });
    expect(sets[0]?.set.id).toBe("set_solar");
    expect(sets[0]?.matchedPieces).toBe(2);
  });
});
