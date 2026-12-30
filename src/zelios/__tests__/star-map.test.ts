import { describe, expect, it } from "vitest";
import {
  ZELIOS_STAR_MAP,
  formatDamageCategory,
  getElementalMatchup,
  getUnlockedSpellSlots,
} from "../star-map";
import { buildPlayerZeliosUnit } from "../adapter";

describe("Zelios Bloque 3 — Mapa Estelar, Energía Zodia y Ranuras", () => {
  it("expone las 12 Casas Zodiacales con 5 capítulos jugables activos", () => {
    expect(ZELIOS_STAR_MAP).toHaveLength(12);
    const active = ZELIOS_STAR_MAP.filter((h) => h.chapterId !== null);
    expect(active).toHaveLength(5);
  });

  it("desbloquea ranuras de hechizo progresivamente (2 -> 3 -> 4)", () => {
    expect(getUnlockedSpellSlots(1)).toBe(2);
    expect(getUnlockedSpellSlots(2)).toBe(2);
    expect(getUnlockedSpellSlots(3)).toBe(3);
    expect(getUnlockedSpellSlots(4)).toBe(3);
    expect(getUnlockedSpellSlots(5)).toBe(4);
    expect(getUnlockedSpellSlots(10)).toBe(4);

    const lv1 = buildPlayerZeliosUnit({ name: "Mave", sign: "Aries", element: "Fuego", level: 1, equipped: {}, inventory: [], equippedSkills: [], consumables: {} });
    const lv5 = buildPlayerZeliosUnit({ name: "Mave", sign: "Aries", element: "Fuego", level: 5, equipped: {}, inventory: [], equippedSkills: [], consumables: {} });
    expect(lv1.skills).toHaveLength(2);
    expect(lv1.zodiaRegen).toBe(1);
    expect(lv5.skills).toHaveLength(4);
    expect(lv5.zodiaRegen).toBeGreaterThanOrEqual(2);
    expect(lv5.maxPulso).toBeGreaterThan(lv1.maxPulso);
  });

  it("elimina la categoría mágica genérica y respeta ventajas elementales", () => {
    expect(formatDamageCategory("physical")).toBe("Físico");
    expect(formatDamageCategory("elemental")).toBe("Elemental");
    expect(formatDamageCategory("magical")).toBe("Elemental");
    expect(getElementalMatchup("Fuego", "Tierra").multiplier).toBeGreaterThan(1);
    expect(getElementalMatchup("Tierra", "Fuego").multiplier).toBeLessThan(1);
  });
});
