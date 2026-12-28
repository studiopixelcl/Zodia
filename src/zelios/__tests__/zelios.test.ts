import { describe, expect, it } from "vitest";
import { ZODIAC_HERO_CLASSES } from "@/src/components/astral/rpg/rpg-data";
import { buildPlayerZeliosUnit } from "../adapter";
import { ZELIOS_CHAPTERS } from "../chapters";
import { ZELIOS_ARSENAL_CATALOG } from "../arsenal";
import { GACHA_COST_SINGLE, rollCompanionGacha } from "../companions";
import {
  applyZeliosAction,
  createZeliosBattle,
  getActiveUnit,
  getAvailableMoves,
  findMovePath,
  getBasicAttackTargets,
  getMoveTacklePenalty,
  getRangeFootprintTiles,
  hasLineOfSight,
} from "../engine";
import { chooseZeliosAiAction } from "../ai";

function makeMockHero(sign: string) {
  const cls = (ZODIAC_HERO_CLASSES as Record<string, { element: string }>)[sign] || {
    element: "Fuego",
  };
  return {
    name: `Zelio ${sign}`,
    sign,
    element: cls.element,
    level: 2,
    exp: 30,
    expNext: 120,
    polvoEstelar: 250,
    equipped: {},
    inventory: [],
    equippedSkills: [],
    consumables: {},
  };
}

describe("Zelios — Motor táctico e integración con Chronicles", () => {
  it("adapta los 12 signos de Chronicles en unidades Zelios válidas", () => {
    const signs = Object.keys(ZODIAC_HERO_CLASSES);
    expect(signs.length).toBe(12);

    for (const sign of signs) {
      const unit = buildPlayerZeliosUnit(makeMockHero(sign));
      expect(unit.sign).toBe(sign);
      expect(unit.maxHp).toBeGreaterThanOrEqual(80);
      expect(unit.skills.length).toBe(2);
      expect(unit.basicAttackRange).toBeGreaterThanOrEqual(2);
      expect(unit.team).toBe("zelios");
    }
  });

  it("crea los 5 capítulos de la historia con el jugador, Dax y enemigos", () => {
    expect(ZELIOS_CHAPTERS.length).toBe(5);
    const hero = makeMockHero("Libra");

    for (const chapter of ZELIOS_CHAPTERS) {
      const state = createZeliosBattle(chapter, hero, undefined, { skipSetup: true });
      expect(state.phase).toBe("active");
      expect(state.units.some((u) => u.isPlayerHero)).toBe(true);
      expect(state.units.some((u) => u.isArchitect)).toBe(true);
      expect(state.units.filter((u) => u.team === "imperio").length).toBe(
        chapter.enemies.length
      );
      expect(state.consumables.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("permite moverse con inercia, usar ataque básico de 0 pulso y finalizar turno", () => {
    const hero = makeMockHero("Aries");
    let state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero, undefined, { skipSetup: true });

    const active = getActiveUnit(state);
    expect(active).toBeDefined();
    if (!active) return;

    const moves = getAvailableMoves(state, active);
    expect(moves.length).toBeGreaterThan(0);

    // Mover hacia adelante en línea recta
    const targetMove = moves.find((m) => m.x === active.pos.x && m.y !== active.pos.y) || moves[0];
    state = applyZeliosAction(state, { type: "move", unitId: active.id, to: targetMove });
    const afterMove = getActiveUnit(state);
    expect(afterMove?.pos).toEqual(targetMove);

    // Finalizar turno avanza al siguiente combatiente
    const prevId = state.activeUnitId;
    state = applyZeliosAction(state, { type: "end_turn", unitId: active.id });
    expect(state.activeUnitId).not.toBe(prevId);
  });

  it("detecta victoria cuando cae el último enemigo y soporta uso de consumibles", () => {
    const hero = makeMockHero("Leo");
    let state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero, undefined, { skipSetup: true });

    // Poner al jugador primero con un enemigo herido en rango
    const player = state.units.find((u) => u.isPlayerHero)!;
    const enemies = state.units.filter((u) => u.team === "imperio");
    enemies[0].hp = 1;
    enemies[0].shield = 0;
    enemies[0].pos = { x: player.pos.x, y: player.pos.y - 1 };
    enemies[1].alive = false;
    state.activeUnitId = player.id;
    state.activeUnitIndex = state.turnOrder.indexOf(player.id);

    // Usar ítem inicial de Dax
    const item = state.consumables[0];
    player.hp = Math.max(10, player.maxHp - 30);
    state = applyZeliosAction(state, { type: "item", unitId: player.id, itemId: item.id });
    expect(state.itemsUsedCount).toBe(1);

    // Atacar con 0 pulso y ganar
    const targets = getBasicAttackTargets(state, state.units.find((u) => u.isPlayerHero)!);
    expect(targets.length).toBeGreaterThan(0);
    state = applyZeliosAction(state, {
      type: "attack",
      unitId: player.id,
      target: enemies[0].pos,
    });
    expect(state.phase).toBe("victory");
  });

  it("la IA elige una acción válida sin entrar en bucle", () => {
    const hero = makeMockHero("Acuario");
    let state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero, undefined, { skipSetup: true });

    for (let i = 0; i < 6; i++) {
      if (state.phase !== "active") break;
      const action = chooseZeliosAiAction(state);
      expect(action).not.toBeNull();
      if (!action) break;
      state = applyZeliosAction(state, action);
    }
    expect(state.log.length).toBeGreaterThan(1);
  });

  it("muestra el alcance completo (footprint) al seleccionar ataque o habilidad", () => {
    const hero = makeMockHero("Libra");
    const state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero);
    const active = getActiveUnit(state)!;

    const attackFootprint = getRangeFootprintTiles(state, active, "attack");
    expect(attackFootprint.length).toBeGreaterThan(0);

    const skillFootprint = getRangeFootprintTiles(state, active, "skill-0");
    expect(skillFootprint.length).toBeGreaterThan(0);

    expect(getRangeFootprintTiles(state, active, "move")).toEqual([]);
  });

  it("bloquea movimiento y Línea de Visión (LdV) detrás de obstáculos estilo Dofus/Wakfu", () => {
    const hero = makeMockHero("Libra");
    const state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero, undefined, { skipSetup: true });
    // Colocar un obstáculo justo entre (1,5) y (1,3) en (1,4)
    state.tiles.push({
      id: "test_wall",
      kind: "cover",
      pos: { x: 1, y: 4 },
      intensity: 0,
      turnsLeft: -1,
      persistent: true,
    });
    const player = state.units.find((u) => u.isPlayerHero)!;
    player.pos = { x: 1, y: 5 };
    player.deriva = 3;

    // La línea de visión hacia (1,3) debe estar bloqueada por el muro en (1,4)
    expect(hasLineOfSight(state, { x: 1, y: 5 }, { x: 1, y: 3 })).toBe(false);
    // Hacia un costado despejado (0,4) sí debe haber LdV
    expect(hasLineOfSight(state, { x: 1, y: 5 }, { x: 0, y: 4 })).toBe(true);

    // Con deriva 3 no alcanza a rodear el muro (evita teletransportarse a través del obstáculo)
    expect(findMovePath(state, player, { x: 1, y: 3 })).toEqual([]);

    // Con deriva 4, el pathfinding BFS rodea el muro sin pasar por (1,4)
    player.deriva = 4;
    const path = findMovePath(state, player, { x: 1, y: 3 });
    expect(path.length).toBe(4);
    expect(path.some((p) => p.x === 1 && p.y === 4)).toBe(false);
  });

  it("inicia en fase de posicionamiento (setup), aplica 3 PM y Placaje/Huida", () => {
    const hero = makeMockHero("Libra");
    let state = createZeliosBattle(ZELIOS_CHAPTERS[0], hero);
    expect(state.phase).toBe("setup");

    const player = state.units.find((u) => u.isPlayerHero)!;
    expect(player.maxDeriva).toBeGreaterThanOrEqual(3);
    expect(player.basicAttackRange).toBeGreaterThanOrEqual(2);

    // Iniciar combate
    state = applyZeliosAction(state, { type: "start_battle" });
    expect(state.phase).toBe("active");

    // Colocar enemigo tanque pegado con placaje alto -> cuesta +1 PM salir
    const enemy = state.units.find((u) => u.team === "imperio")!;
    const p = state.units.find((u) => u.isPlayerHero)!;
    enemy.pos = { x: p.pos.x + 1, y: p.pos.y };
    enemy.tackle = p.dodge + 10;
    expect(getMoveTacklePenalty(state, p)).toBe(1);
  });

  it("soporta el arsenal Zelios y el Gacha de compañeros con estrellas", () => {
    expect(ZELIOS_ARSENAL_CATALOG.length).toBeGreaterThanOrEqual(12);
    const hero = makeMockHero("Leo");
    hero.polvoEstelar = 500;

    const pull1 = rollCompanionGacha(hero, 1);
    expect(pull1.results.length).toBe(1);
    expect(Number(pull1.hero.polvoEstelar)).toBe(500 - GACHA_COST_SINGLE);

    const pull5 = rollCompanionGacha(pull1.hero, 5);
    expect(pull5.results.length).toBe(5);
  });
});
