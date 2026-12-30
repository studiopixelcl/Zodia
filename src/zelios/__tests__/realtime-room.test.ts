import { describe, expect, it } from "vitest";
import {
  applyRoomAction,
  createInitialRoomState,
  joinRoomUnit,
} from "../../../workers/zelios-realtime/src/room-logic";
import {
  signRoomTicket,
  verifyRoomTicket,
  type RoomTicketPayload,
} from "../../../workers/zelios-realtime/src/ticket";

function makePlayer(sub: string, element: "Fuego" | "Agua" | "Aire" | "Tierra", spd = 30): RoomTicketPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub,
    name: `Hero_${sub}`,
    sign: "Aries",
    element,
    level: 3,
    maxHp: 120,
    atk: 26,
    matk: 28,
    pdef: 10,
    mdef: 10,
    spd,
    maxZodia: 6,
    zodiaRegen: 2,
    roomCode: "ZEL-TEST1",
    iat: now,
    exp: now + 600,
  };
}

describe("zelios-realtime · Tickets HMAC-SHA256", () => {
  it("firma y verifica tickets válidos y rechaza expirados o alterados", async () => {
    const secret = "test_secret_123456";
    const p = makePlayer("u1", "Fuego");
    const token = await signRoomTicket(p, secret);
    const verified = await verifyRoomTicket(token, secret, "ZEL-TEST1");
    expect(verified?.sub).toBe("u1");

    expect(await verifyRoomTicket(token, secret, "ZEL-OTHER")).toBeNull();
    expect(await verifyRoomTicket(token, "wrong_secret", "ZEL-TEST1")).toBeNull();

    const expired = await signRoomTicket({ ...p, exp: Math.floor(Date.now() / 1000) - 5 }, secret);
    expect(await verifyRoomTicket(expired, secret, "ZEL-TEST1")).toBeNull();
  });
});

describe("zelios-realtime · Motor Autoritativo de Sala", () => {
  it("gestiona 1v1, orden de turnos, movimiento, reacciones elementales y victoria", () => {
    const p1 = makePlayer("u1", "Fuego", 40);
    const p2 = makePlayer("u2", "Agua", 25);
    const state = createInitialRoomState("ZEL-TEST1", p1, "1v1", "none");
    expect(joinRoomUnit(state, p2).ok).toBe(true);
    expect(applyRoomAction(state, "u1", { type: "start" }).ok).toBe(true);
    expect(state.activeUnitId).toBe("u1");

    // No puede actuar fuera de turno
    expect(applyRoomAction(state, "u2", { type: "end_turn" }).ok).toBe(false);

    // Moverse hacia el centro
    expect(applyRoomAction(state, "u1", { type: "move", to: { x: 2, y: 2 } }).ok).toBe(true);
    // Acercamos manualmente para validar reacción Vaporización (Fuego + Agua)
    const u1 = state.units.find((u) => u.id === "u1")!;
    const u2 = state.units.find((u) => u.id === "u2")!;
    u1.pos = { x: 3, y: 3 };
    u2.pos = { x: 4, y: 3 };
    u2.lastElementHit = "Agua";

    const atkRes = applyRoomAction(state, "u1", {
      type: "attack",
      targetId: "u2",
      damageKind: "elemental",
    });
    expect(atkRes.ok).toBe(true);
    expect(atkRes.reaction?.name).toBe("Vaporización");
    expect(atkRes.reaction?.bonusDamage).toBe(12);

    expect(applyRoomAction(state, "u1", { type: "end_turn" }).ok).toBe(true);
    expect(state.activeUnitId).toBe("u2");
  });

  it("permite modo Raid 4 jugadores vs Jefe Supremo con turno automático del Jefe", () => {
    const host = makePlayer("h1", "Aire", 32);
    const state = createInitialRoomState("ZEL-RAID1", host, "raid", "tormenta_solar");
    expect(applyRoomAction(state, "h1", { type: "start" }).ok).toBe(true);
    const boss = state.units.find((u) => u.isBoss);
    expect(boss).toBeDefined();
    expect(state.activeUnitId).toBe("h1");
    expect(applyRoomAction(state, "h1", { type: "end_turn" }).ok).toBe(true);
    // Después del turno del jefe vuelve al jugador h1
    expect(state.activeUnitId).toBe("h1");
  });
});
