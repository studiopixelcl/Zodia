import { describe, expect, it } from "vitest";
import {
  applyAction,
  createInitialMatch,
  getAbilityTargets,
  getAvailableMoves,
  getTileEffect,
  getTileTension,
  getUnitById,
} from "../engine";
import { chooseAiAction } from "../ai";
import { createGiftEvent, parseChatCommand } from "@/src/lib/live-bridge";

describe("Zodia Arena · Motor Trama Astral", () => {
  it("inicializa una partida 7x7 determinista con los 4 signos fundadores", () => {
    const a = createInitialMatch({ mode: "duo", seed: 1234 });
    const b = createInitialMatch({ mode: "duo", seed: 1234 });

    expect(a.boardSize).toBe(7);
    expect(a.units).toHaveLength(4);
    expect(a.turnOrder).toEqual(["unit-geminis", "unit-leo", "unit-piscis", "unit-capricornio"]);
    expect(a).toEqual(b);
    expect(getTileTension(a, { x: 3, y: 3 })).toBe(2);
  });

  it("aplica deriva e inercia al mover en línea recta ≥ 2 casillas", () => {
    const state = createInitialMatch({ mode: "duo" });
    const geminis = getUnitById(state, "unit-geminis")!;
    const moves = getAvailableMoves(state, geminis.id);
    expect(moves.length).toBeGreaterThan(0);

    // Géminis inicia en (1,1); mover en línea recta a (1,3) => distancia 2, activa inercia hacia el sur.
    const moved = applyAction(state, {
      type: "move",
      unitId: geminis.id,
      to: { x: 1, y: 3 },
    });
    expect(moved.ok).toBe(true);
    const updated = getUnitById(moved.state, geminis.id)!;
    expect(updated.pos).toEqual({ x: 1, y: 3 });
    expect(updated.inertiaDir).toBe("s");
    expect(updated.inertiaSteps).toBe(1);
    expect(updated.deriva).toBe(2);
  });

  it("permite a Géminis invocar Eco Parpadeante con paso gratis (Refracción Gemela)", () => {
    const state = createInitialMatch({ mode: "duo" });
    const targets = getAbilityTargets(state, "unit-geminis", 0);
    expect(targets.some((p) => p.x === 2 && p.y === 1)).toBe(true);

    const res = applyAction(state, {
      type: "ability",
      unitId: "unit-geminis",
      abilityIndex: 0,
      target: { x: 2, y: 1 },
    });
    expect(res.ok).toBe(true);
    const geminis = getUnitById(res.state, "unit-geminis")!;
    expect(geminis.status.freeStepReady).toBe(true);
    expect(res.state.units.some((u) => u.isDecoy && u.alive)).toBe(true);
    expect(getTileTension(res.state, { x: 1, y: 1 })).toBeGreaterThanOrEqual(1);
  });

  it("permite a Leo empujar e infligir Foco Solar + daño por colisión", () => {
    let state = createInitialMatch({ mode: "duo" });
    // Colocar a Capricornio contra el borde y a Leo enfrente en su turno.
    state.activeUnitId = "unit-leo";
    state.activeUnitIndex = state.turnOrder.indexOf("unit-leo");
    const leo = state.units.find((u) => u.id === "unit-leo")!;
    const capri = state.units.find((u) => u.id === "unit-capricornio")!;
    leo.pos = { x: 5, y: 0 };
    capri.pos = { x: 6, y: 0 };
    leo.pulso = 4;

    const hpBefore = capri.hp;
    const res = applyAction(state, {
      type: "ability",
      unitId: "unit-leo",
      abilityIndex: 0,
      target: { x: 6, y: 0 },
    });

    expect(res.ok).toBe(true);
    const updatedCapri = getUnitById(res.state, "unit-capricornio")!;
    expect(updatedCapri.hp).toBeLessThan(hpBefore);
    expect(updatedCapri.status.focusTurns).toBe(2);
    // Pasiva de Capricornio: Estrato Vivo convierte daño en escudo persistente.
    expect(updatedCapri.shield).toBeGreaterThan(0);
  });

  it("permite a Piscis crear Marea y activar Reflujo Lunar con curación retardada", () => {
    const state = createInitialMatch({ mode: "duo" });
    state.activeUnitId = "unit-piscis";
    state.activeUnitIndex = state.turnOrder.indexOf("unit-piscis");
    const piscis = state.units.find((u) => u.id === "unit-piscis")!;
    piscis.pulso = 4;
    piscis.hp = 40;
    piscis.status.focusTurns = 2;

    // 1. Crear Marea sobre sí mismo (alcance 1..4: usar casilla adyacente (4,5) cubre (5,5) en cruz).
    const tideRes = applyAction(state, {
      type: "ability",
      unitId: "unit-piscis",
      abilityIndex: 0,
      target: { x: 4, y: 5 },
    });
    expect(tideRes.ok).toBe(true);
    expect(getTileEffect(tideRes.state, { x: 5, y: 5 }, "tide")).toBeDefined();

    // 2. Aplicar Reflujo Lunar sobre sí mismo (limpia Foco y prepara curación retardada 18 sobre Marea).
    const refluxRes = applyAction(tideRes.state, {
      type: "ability",
      unitId: "unit-piscis",
      abilityIndex: 1,
      target: { x: 5, y: 5 },
    });
    expect(refluxRes.ok).toBe(true);
    const updatedPiscis = getUnitById(refluxRes.state, "unit-piscis")!;
    expect(updatedPiscis.status.focusTurns).toBe(0);
    expect(updatedPiscis.status.refluxAmount).toBe(18);

    // 3. Avanzar hasta el próximo turno de Piscis para verificar la detonación del Reflujo.
    let loop = refluxRes.state;
    for (let i = 0; i < 4; i++) {
      const end = applyAction(loop, { type: "end_turn", unitId: loop.activeUnitId });
      expect(end.ok).toBe(true);
      loop = end.state;
    }
    const afterReflux = getUnitById(loop, "unit-piscis")!;
    expect(afterReflux.hp).toBeGreaterThan(40);
  });

  it("permite a Géminis intercambiar posición mediante Transposición Polar", () => {
    const state = createInitialMatch({ mode: "duo" });
    const geminis = state.units.find((u) => u.id === "unit-geminis")!;
    const leo = state.units.find((u) => u.id === "unit-leo")!;
    geminis.pos = { x: 2, y: 2 };
    leo.pos = { x: 2, y: 4 };
    geminis.pulso = 4;

    const res = applyAction(state, {
      type: "ability",
      unitId: "unit-geminis",
      abilityIndex: 1,
      target: { x: 2, y: 4 },
    });
    expect(res.ok).toBe(true);
    expect(getUnitById(res.state, "unit-geminis")!.pos).toEqual({ x: 2, y: 4 });
    expect(getUnitById(res.state, "unit-leo")!.pos).toEqual({ x: 2, y: 2 });
  });

  it("aplica eventos Live simétricos (comandos de chat y regalos) sin pay-to-win", () => {
    let state = createInitialMatch({ mode: "duo" });
    const voteEv = parseChatCommand("!leo", "Maverick", { timestamp: 1000, id: "ev-1" })!;
    state = applyAction(state, { type: "live_event", event: voteEv }).state;
    expect(state.signVotes.leo).toBe(1);
    expect(state.recentSupporters.leo).toBe("Maverick");
    expect(state.activeBanner?.sender).toBe("Maverick");

    const giftEv = createGiftEvent("galaxia", "Estrella_Live", { timestamp: 2000, id: "ev-2" })!;
    state = applyAction(state, { type: "live_event", event: giftEv }).state;
    expect(state.climate).toBe("aurora");
    expect(state.climateTurnsLeft).toBe(3);
    expect(state.eventQueue).toHaveLength(2);
  });

  it("la IA determinista devuelve acciones válidas sin errores", () => {
    let state = createInitialMatch({ mode: "duo", seed: 777 });
    for (let i = 0; i < 6; i++) {
      const action = chooseAiAction(state);
      expect(action).not.toBeNull();
      const res = applyAction(state, action!);
      expect(res.ok).toBe(true);
      state = res.state;
    }
  });

  it("agrupa efectos atómicos en un solo TurnActionLog con vista Detallado y Narrador Live", () => {
    const state = createInitialMatch({ mode: "duo", seed: 55 });
    state.activeUnitId = "unit-leo";
    state.activeUnitIndex = state.turnOrder.indexOf("unit-leo");
    const leo = state.units.find((u) => u.id === "unit-leo")!;
    const capri = state.units.find((u) => u.id === "unit-capricornio")!;
    leo.pos = { x: 5, y: 0 };
    capri.pos = { x: 6, y: 0 };
    leo.pulso = 4;
    // Cargar tensión nivel 3 bajo Capricornio para disparar Resonancia + choque + Estrato Vivo.
    state.tiles.push({
      id: "test-res-tile",
      kind: "tension",
      pos: { x: 6, y: 0 },
      intensity: 3,
      turnsLeft: 5,
    });

    const countBefore = state.actionLog.length;
    const rawLogBefore = state.log.length;

    const res = applyAction(state, {
      type: "ability",
      unitId: "unit-leo",
      abilityIndex: 0,
      target: { x: 6, y: 0 },
    });

    expect(res.ok).toBe(true);
    // Se generaron varios logs atómicos, pero SOLO 1 entrada agrupada TurnActionLog.
    expect(res.state.log.length - rawLogBefore).toBeGreaterThanOrEqual(4);
    expect(res.state.actionLog.length).toBe(countBefore + 1);

    const top = res.state.actionLog[0];
    expect(top.kind).toBe("ability");
    expect(top.actorSign).toBe("leo");
    expect(top.summary).toContain("Embestida Cenit");
    expect(top.summary).toContain("Capricornio");
    expect(top.narratorSummary).toContain("¡Leo");
    expect(top.narratorSummary).toContain("choque");
    expect(top.details.some((d) => d.label.includes("Resonancia"))).toBe(true);
    expect(top.details.some((d) => d.label.includes("Estrato Vivo"))).toBe(true);
    expect(top.details.some((d) => d.label.includes("choque"))).toBe(true);
  });

  it("mantiene actionLog en orden cronológico inverso incluyendo eventos Live", () => {
    let state = createInitialMatch({ mode: "duo", seed: 99 });
    const moveRes = applyAction(state, {
      type: "move",
      unitId: "unit-geminis",
      to: { x: 1, y: 3 },
    });
    expect(moveRes.ok).toBe(true);
    state = moveRes.state;

    const giftEv = createGiftEvent("rosa", "Solarix", { timestamp: 3000, id: "g-1" })!;
    state = applyAction(state, { type: "live_event", event: giftEv }).state;

    expect(state.actionLog[0].kind).toBe("live");
    expect(state.actionLog[0].narratorSummary).toContain("Solarix");
    expect(state.actionLog[1].kind).toBe("move");
    expect(state.actionLog[1].actorSign).toBe("geminis");
    expect(state.actionLog[2].kind).toBe("system");
    expect(state.actionLog[0].seq).toBeGreaterThan(state.actionLog[1].seq);
  });

  it("permite a cualquier signo ejecutar un ataque básico gratuito (0 pulso) una vez por turno", () => {
    const state = createInitialMatch({ mode: "duo", seed: 7 });
    state.activeUnitId = "unit-piscis";
    state.activeUnitIndex = state.turnOrder.indexOf("unit-piscis");
    const piscis = state.units.find((u) => u.id === "unit-piscis")!;
    const capri = state.units.find((u) => u.id === "unit-capricornio")!;
    piscis.pulso = 0; // Incluso sin pulso, debe poder atacar
    piscis.pos = { x: 3, y: 5 };
    capri.pos = { x: 3, y: 2 }; // distancia 3 (alcance de Piscis)

    const hpBefore = capri.hp;
    const attackRes = applyAction(state, {
      type: "attack",
      unitId: "unit-piscis",
      target: { x: 3, y: 2 },
    });
    expect(attackRes.ok).toBe(true);
    expect(getUnitById(attackRes.state, "unit-capricornio")!.hp).toBeLessThan(hpBefore);
    expect(getUnitById(attackRes.state, "unit-piscis")!.basicAttackUsed).toBe(true);

    // No permite atacar dos veces en el mismo turno
    const secondTry = applyAction(attackRes.state, {
      type: "attack",
      unitId: "unit-piscis",
      target: { x: 3, y: 2 },
    });
    expect(secondTry.ok).toBe(false);
    expect(attackRes.state.actionLog[0].summary).toContain("Ataque");
  });
});
