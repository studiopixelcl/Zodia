import type { RoomElement, RoomMode, RoomTicketPayload, RoomWeather } from "./ticket";

export type RoomTeam = "alpha" | "omega";
export type RoomStatus = "waiting" | "active" | "finished";

export interface RoomPos {
  x: number;
  y: number;
}

export interface RoomUnit {
  id: string;
  name: string;
  sign: string;
  element: RoomElement;
  team: RoomTeam;
  isBoss?: boolean;
  level: number;
  ready: boolean;
  pos: RoomPos;
  hp: number;
  maxHp: number;
  shield: number;
  atk: number;
  matk: number;
  pdef: number;
  mdef: number;
  spd: number;
  pm: number;
  maxPm: number;
  zodia: number;
  maxZodia: number;
  zodiaRegen: number;
  attackUsed: boolean;
  lastElementHit?: RoomElement;
  alive: boolean;
}

export interface RoomLogEntry {
  seq: number;
  turn: number;
  text: string;
  tone: "neutral" | "damage" | "reaction" | "turn" | "ko" | "victory";
}

export interface RoomState {
  code: string;
  mode: RoomMode;
  weather: RoomWeather;
  status: RoomStatus;
  boardSize: number;
  hostId: string;
  turnOrder: string[];
  activeUnitIndex: number;
  activeUnitId: string;
  roundNumber: number;
  turnNumber: number;
  winnerTeam: RoomTeam | null;
  units: RoomUnit[];
  log: RoomLogEntry[];
  seq: number;
  updatedAt: number;
}

export type ClientRoomAction =
  | { type: "configure"; mode?: RoomMode; weather?: RoomWeather }
  | { type: "set_ready"; ready: boolean }
  | { type: "switch_team"; team: RoomTeam }
  | { type: "start" }
  | { type: "move"; to: RoomPos }
  | { type: "attack"; targetId: string; damageKind?: "physical" | "elemental" }
  | { type: "end_turn" }
  | { type: "rematch" };

export interface ActionResult {
  ok: boolean;
  error?: string;
  reaction?: { name: string; bonusDamage: number; targetId: string };
}

const BOARD_SIZE = 7;

const MODE_MAX_PLAYERS: Record<RoomMode, number> = {
  "1v1": 2,
  "2v2": 4,
  "3v3": 6,
  "4v4": 8,
  coop: 4,
  raid: 4,
};

const ALPHA_SPAWNS: RoomPos[] = [
  { x: 0, y: 2 },
  { x: 0, y: 4 },
  { x: 1, y: 1 },
  { x: 1, y: 5 },
];

const OMEGA_SPAWNS: RoomPos[] = [
  { x: 6, y: 4 },
  { x: 6, y: 2 },
  { x: 5, y: 5 },
  { x: 5, y: 1 },
];

const ELEMENT_STRONG: Record<RoomElement, RoomElement> = {
  Fuego: "Tierra",
  Tierra: "Aire",
  Aire: "Agua",
  Agua: "Fuego",
};

const REACTION_TABLE: Record<string, { name: string; bonusDamage: number }> = {
  "Agua+Fuego": { name: "Vaporización", bonusDamage: 12 },
  "Fuego+Tierra": { name: "Magma", bonusDamage: 10 },
  "Aire+Fuego": { name: "Tormenta Ígnea", bonusDamage: 14 },
  "Agua+Aire": { name: "Escarcha", bonusDamage: 8 },
  "Agua+Tierra": { name: "Raíces", bonusDamage: 9 },
  "Aire+Tierra": { name: "Tormenta de Arena", bonusDamage: 10 },
};

function reactionFor(a?: RoomElement, b?: RoomElement): { name: string; bonusDamage: number } | null {
  if (!a || !b || a === b) return null;
  const key = [a, b].sort().join("+");
  return REACTION_TABLE[key] ?? null;
}

function manhattan(a: RoomPos, b: RoomPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function inBounds(pos: RoomPos): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < BOARD_SIZE && pos.y < BOARD_SIZE;
}

function addLog(state: RoomState, text: string, tone: RoomLogEntry["tone"]): void {
  state.seq += 1;
  state.log.push({ seq: state.seq, turn: state.turnNumber, text, tone });
  if (state.log.length > 40) {
    state.log = state.log.slice(-40);
  }
}

export function createInitialRoomState(
  code: string,
  host: RoomTicketPayload,
  mode: RoomMode = "1v1",
  weather: RoomWeather = "none"
): RoomState {
  const state: RoomState = {
    code,
    mode,
    weather,
    status: "waiting",
    boardSize: BOARD_SIZE,
    hostId: host.sub,
    turnOrder: [],
    activeUnitIndex: 0,
    activeUnitId: "",
    roundNumber: 1,
    turnNumber: 1,
    winnerTeam: null,
    units: [],
    log: [],
    seq: 0,
    updatedAt: Date.now(),
  };
  joinRoomUnit(state, host);
  addLog(state, `Sala ${code} creada por ${host.name}.`, "neutral");
  return state;
}

function pickSpawn(state: RoomState, team: RoomTeam): RoomPos {
  const list = team === "alpha" ? ALPHA_SPAWNS : OMEGA_SPAWNS;
  for (const pos of list) {
    if (!state.units.some((u) => u.pos.x === pos.x && u.pos.y === pos.y)) {
      return { ...pos };
    }
  }
  return { x: team === "alpha" ? 0 : 6, y: 3 };
}

export function joinRoomUnit(state: RoomState, player: RoomTicketPayload): ActionResult {
  const existing = state.units.find((u) => u.id === player.sub);
  if (existing) {
    existing.name = player.name;
    existing.sign = player.sign;
    existing.element = player.element;
    existing.level = player.level;
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (state.status !== "waiting") {
    return { ok: false, error: "La partida ya está en curso." };
  }

  const maxPlayers = MODE_MAX_PLAYERS[state.mode];
  const humanCount = state.units.filter((u) => !u.isBoss).length;
  if (humanCount >= maxPlayers) {
    return { ok: false, error: `Sala llena (${maxPlayers} jugadores máx.).` };
  }

  const isRaidOrCoop = state.mode === "raid" || state.mode === "coop";
  const alphaCount = state.units.filter((u) => u.team === "alpha").length;
  const omegaCount = state.units.filter((u) => u.team === "omega").length;
  const team: RoomTeam = isRaidOrCoop ? "alpha" : alphaCount <= omegaCount ? "alpha" : "omega";

  const maxPm = state.weather === "viento_eter" ? 4 : 3;
  const unit: RoomUnit = {
    id: player.sub,
    name: player.name.slice(0, 28),
    sign: player.sign,
    element: player.element,
    team,
    level: Math.max(1, player.level),
    ready: player.sub === state.hostId,
    pos: pickSpawn(state, team),
    hp: Math.max(60, Math.min(400, player.maxHp)),
    maxHp: Math.max(60, Math.min(400, player.maxHp)),
    shield: 0,
    atk: Math.max(12, Math.min(80, player.atk)),
    matk: Math.max(12, Math.min(80, player.matk)),
    pdef: Math.max(4, Math.min(45, player.pdef)),
    mdef: Math.max(4, Math.min(45, player.mdef)),
    spd: Math.max(10, Math.min(99, player.spd)),
    pm: maxPm,
    maxPm: 3,
    zodia: 3,
    maxZodia: Math.max(4, Math.min(10, player.maxZodia)),
    zodiaRegen: Math.max(1, Math.min(5, player.zodiaRegen)),
    attackUsed: false,
    alive: true,
  };

  state.units.push(unit);
  state.updatedAt = Date.now();
  addLog(state, `${unit.name} (${unit.element}) se unió al equipo ${team === "alpha" ? "Zelios" : "Eclipse"}.`, "neutral");
  return { ok: true };
}

function spawnRaidBoss(state: RoomState): void {
  const playersCount = Math.max(1, state.units.filter((u) => u.team === "alpha").length);
  const avgLevel =
    state.units.reduce((sum, u) => sum + u.level, 0) / Math.max(1, state.units.length);
  const bossHp = Math.round(180 + playersCount * 95 + avgLevel * 18);

  state.units.push({
    id: "boss_soberano_astral",
    name: state.mode === "raid" ? "Jefe Supremo · Kormin Prime" : "Guardián del Eclipse",
    sign: "Escorpio",
    element: "Fuego",
    team: "omega",
    isBoss: true,
    level: Math.max(3, Math.round(avgLevel + 1)),
    ready: true,
    pos: { x: 5, y: 3 },
    hp: bossHp,
    maxHp: bossHp,
    shield: 24,
    atk: Math.round(24 + avgLevel * 1.8),
    matk: Math.round(26 + avgLevel * 2.0),
    pdef: 12,
    mdef: 12,
    spd: 28,
    pm: 3,
    maxPm: 3,
    zodia: 6,
    maxZodia: 6,
    zodiaRegen: 2,
    attackUsed: false,
    alive: true,
  });
}

function checkWinner(state: RoomState): void {
  const alphaAlive = state.units.some((u) => u.team === "alpha" && u.alive);
  const omegaAlive = state.units.some((u) => u.team === "omega" && u.alive);
  if (!alphaAlive || !omegaAlive) {
    state.status = "finished";
    state.winnerTeam = alphaAlive ? "alpha" : "omega";
    addLog(
      state,
      alphaAlive ? "¡Victoria del equipo Zelios!" : "¡Victoria del equipo Eclipse!",
      "victory"
    );
  }
}

function advanceRoomTurn(state: RoomState): void {
  if (state.status !== "active") return;
  const total = state.turnOrder.length;
  for (let i = 1; i <= total; i++) {
    const nextIdx = (state.activeUnitIndex + i) % total;
    if (nextIdx <= state.activeUnitIndex) state.roundNumber += 1;
    const nextUnit = state.units.find((u) => u.id === state.turnOrder[nextIdx]);
    if (nextUnit && nextUnit.alive) {
      state.activeUnitIndex = nextIdx;
      state.activeUnitId = nextUnit.id;
      state.turnNumber += 1;
      nextUnit.pm = nextUnit.maxPm;
      nextUnit.attackUsed = false;
      const weatherBonus = state.weather === "marea_astral" && nextUnit.element === "Agua" ? 1 : 0;
      nextUnit.zodia = Math.min(nextUnit.maxZodia, nextUnit.zodia + nextUnit.zodiaRegen + weatherBonus);
      addLog(state, `Turno de ${nextUnit.name}.`, "turn");
      return;
    }
  }
}

function performDamage(
  state: RoomState,
  attacker: RoomUnit,
  target: RoomUnit,
  kind: "physical" | "elemental"
): ActionResult {
  const isElem = kind === "elemental";
  const cost = isElem ? 2 : 0;
  if (attacker.zodia < cost) {
    return { ok: false, error: `Necesitas ${cost} de Zodia para ataque elemental.` };
  }
  const maxRange = isElem ? 4 : 2;
  if (manhattan(attacker.pos, target.pos) > maxRange) {
    return { ok: false, error: `Objetivo fuera de alcance (máx. ${maxRange} casillas).` };
  }

  attacker.zodia -= cost;
  attacker.attackUsed = true;

  const rawAtk = isElem ? attacker.matk * 1.25 : attacker.atk;
  const rawDef = isElem ? target.mdef : target.pdef;
  let elemMult = 1;
  if (ELEMENT_STRONG[attacker.element] === target.element) elemMult = 1.3;
  else if (ELEMENT_STRONG[target.element] === attacker.element) elemMult = 0.78;
  const solarBonus = state.weather === "tormenta_solar" && attacker.element === "Fuego" ? 1.15 : 1;

  const baseDmg = Math.max(6, Math.round((rawAtk - rawDef * 0.45) * elemMult * solarBonus));
  let remaining = baseDmg;
  if (target.shield > 0) {
    const abs = Math.min(target.shield, remaining);
    target.shield -= abs;
    remaining -= abs;
  }
  target.hp = Math.max(0, target.hp - remaining);

  let reactionPayload: ActionResult["reaction"];
  if (isElem) {
    const rx = reactionFor(target.lastElementHit, attacker.element);
    if (rx) {
      const solarRxBonus = state.weather === "tormenta_solar" && rx.name === "Vaporización" ? 4 : 0;
      const totalRx = rx.bonusDamage + solarRxBonus;
      target.lastElementHit = undefined;
      target.hp = Math.max(0, target.hp - totalRx);
      reactionPayload = { name: rx.name, bonusDamage: totalRx, targetId: target.id };
      addLog(
        state,
        `${attacker.name} golpea a ${target.name} (-${baseDmg}) ¡${rx.name} +${totalRx}!`,
        "reaction"
      );
    } else {
      target.lastElementHit = attacker.element;
      addLog(state, `${attacker.name} lanza ${attacker.element} sobre ${target.name} (-${baseDmg}).`, "damage");
    }
  } else {
    addLog(state, `${attacker.name} ataca a ${target.name} (-${baseDmg} físico).`, "damage");
  }

  if (target.hp <= 0) {
    target.alive = false;
    addLog(state, `${target.name} ha caído.`, "ko");
    checkWinner(state);
  }
  return { ok: true, reaction: reactionPayload };
}

function runBossAiTurn(state: RoomState): void {
  if (state.status !== "active") return;
  const boss = state.units.find((u) => u.id === state.activeUnitId && u.isBoss && u.alive);
  if (!boss) return;
  const foes = state.units.filter((u) => u.team === "alpha" && u.alive);
  if (foes.length === 0) {
    checkWinner(state);
    return;
  }
  foes.sort((a, b) => manhattan(boss.pos, a.pos) - manhattan(boss.pos, b.pos));
  const target = foes[0];

  // Acercarse hasta 2 pasos si está lejos
  let steps = Math.min(boss.pm, 2);
  while (steps > 0 && manhattan(boss.pos, target.pos) > 2) {
    const dx = Math.sign(target.pos.x - boss.pos.x);
    const dy = Math.sign(target.pos.y - boss.pos.y);
    const cand: RoomPos =
      Math.abs(target.pos.x - boss.pos.x) >= Math.abs(target.pos.y - boss.pos.y)
        ? { x: boss.pos.x + dx, y: boss.pos.y }
        : { x: boss.pos.x, y: boss.pos.y + dy };
    if (inBounds(cand) && !state.units.some((u) => u.alive && u.pos.x === cand.x && u.pos.y === cand.y)) {
      boss.pos = cand;
      boss.pm -= 1;
    } else {
      break;
    }
    steps -= 1;
  }

  if (manhattan(boss.pos, target.pos) <= 4 && boss.zodia >= 2) {
    performDamage(state, boss, target, "elemental");
  } else if (manhattan(boss.pos, target.pos) <= 2) {
    performDamage(state, boss, target, "physical");
  } else {
    addLog(state, `${boss.name} acecha y recarga energía.`, "neutral");
  }

  if (state.status === "active") {
    advanceRoomTurn(state);
  }
}

export function applyRoomAction(
  state: RoomState,
  actorId: string,
  action: ClientRoomAction
): ActionResult {
  const actor = state.units.find((u) => u.id === actorId);
  if (!actor) return { ok: false, error: "No perteneces a esta sala." };

  if (action.type === "configure") {
    if (state.status !== "waiting") return { ok: false, error: "No editable en partida." };
    if (actorId !== state.hostId) return { ok: false, error: "Solo el anfitrión configura la sala." };
    if (action.mode) state.mode = action.mode;
    if (action.weather) state.weather = action.weather;
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (action.type === "set_ready") {
    if (state.status !== "waiting") return { ok: false, error: "La partida ya comenzó." };
    actor.ready = Boolean(action.ready);
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (action.type === "switch_team") {
    if (state.status !== "waiting") return { ok: false, error: "La partida ya comenzó." };
    if (state.mode === "raid" || state.mode === "coop") {
      return { ok: false, error: "En Co-op/Raid todos luchan en el equipo Zelios." };
    }
    actor.team = action.team;
    actor.pos = pickSpawn(state, action.team);
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (action.type === "start") {
    if (state.status !== "waiting") return { ok: false, error: "La partida ya comenzó." };
    if (actorId !== state.hostId) return { ok: false, error: "Solo el anfitrión puede iniciar." };
    state.units = state.units.filter((u) => !u.isBoss);
    if (state.mode === "raid" || state.mode === "coop") {
      spawnRaidBoss(state);
    } else {
      const hasAlpha = state.units.some((u) => u.team === "alpha");
      const hasOmega = state.units.some((u) => u.team === "omega");
      if (!hasAlpha || !hasOmega) {
        return { ok: false, error: "Se necesita al menos 1 jugador en cada equipo para PvP." };
      }
    }
    const ordered = [...state.units].sort((a, b) => b.spd - a.spd || a.id.localeCompare(b.id));
    state.turnOrder = ordered.map((u) => u.id);
    state.activeUnitIndex = 0;
    state.activeUnitId = state.turnOrder[0];
    state.status = "active";
    state.roundNumber = 1;
    state.turnNumber = 1;
    state.winnerTeam = null;
    for (const u of state.units) {
      u.pm = state.weather === "viento_eter" ? 4 : u.maxPm;
      u.zodia = Math.min(u.maxZodia, 3);
      u.attackUsed = false;
      u.alive = true;
      u.hp = u.maxHp;
      u.lastElementHit = undefined;
    }
    addLog(state, `¡Combate iniciado (${state.mode.toUpperCase()})!`, "turn");
    state.updatedAt = Date.now();
    if (state.units.find((u) => u.id === state.activeUnitId)?.isBoss) {
      runBossAiTurn(state);
    }
    return { ok: true };
  }

  if (action.type === "rematch") {
    if (actorId !== state.hostId) return { ok: false, error: "Solo el anfitrión puede reiniciar." };
    state.units = state.units.filter((u) => !u.isBoss);
    state.status = "waiting";
    state.winnerTeam = null;
    state.turnOrder = [];
    state.activeUnitId = "";
    state.units.forEach((u, i) => {
      u.hp = u.maxHp;
      u.alive = true;
      u.ready = u.id === state.hostId;
      u.pos = pickSpawn({ ...state, units: state.units.slice(0, i) }, u.team);
      u.lastElementHit = undefined;
    });
    addLog(state, "Sala reiniciada para revancha.", "neutral");
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (state.status !== "active") {
    return { ok: false, error: "La partida no está activa." };
  }
  if (state.activeUnitId !== actorId) {
    return { ok: false, error: "No es tu turno." };
  }

  if (action.type === "move") {
    if (!inBounds(action.to)) return { ok: false, error: "Casilla fuera del tablero." };
    const dist = manhattan(actor.pos, action.to);
    if (dist <= 0 || dist > actor.pm) {
      return { ok: false, error: `Distancia inválida (PM restantes: ${actor.pm}).` };
    }
    if (state.units.some((u) => u.alive && u.pos.x === action.to.x && u.pos.y === action.to.y)) {
      return { ok: false, error: "Casilla ocupada." };
    }
    actor.pos = { x: action.to.x, y: action.to.y };
    actor.pm -= dist;
    state.updatedAt = Date.now();
    return { ok: true };
  }

  if (action.type === "attack") {
    if (actor.attackUsed) return { ok: false, error: "Ya atacaste en este turno." };
    const target = state.units.find((u) => u.id === action.targetId && u.alive);
    if (!target || target.team === actor.team) {
      return { ok: false, error: "Objetivo inválido." };
    }
    const result = performDamage(state, actor, target, action.damageKind || "physical");
    state.updatedAt = Date.now();
    return result;
  }

  if (action.type === "end_turn") {
    advanceRoomTurn(state);
    state.updatedAt = Date.now();
    // Si el siguiente turno es del Jefe Supremo, resolverlo de inmediato en el servidor
    runBossAiTurn(state);
    return { ok: true };
  }

  return { ok: false, error: "Acción desconocida." };
}
