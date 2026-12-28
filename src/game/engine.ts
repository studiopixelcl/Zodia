import type {
  ActionPreview,
  BoardClimate,
  BoardPos,
  CombatLogEntry,
  EngineResult,
  GameAction,
  GameMode,
  LiveEvent,
  MatchState,
  SignId,
  TeamId,
  TileEffect,
  TileEffectKind,
  UnitState,
  VisualFxEvent,
} from "@/src/types/game";
import { CLIMATE_META, GIFT_META, INITIATIVE_PRIORITY, SIGN_ORDER, SIGNS } from "./signs";
import { buildTurnActionLog, MAX_ACTION_LOG_ENTRIES } from "./action-log";
import {
  BOARD_SIZE,
  chebyshev,
  clamp,
  getCrossTiles,
  getDirectionVector,
  inBounds,
  isLineOrShortDiag,
  isStraightLine,
  manhattan,
  samePos,
  stepToDirection,
} from "./utils";

const INITIAL_POSITIONS: Record<SignId, BoardPos> = {
  leo: { x: 1, y: 5 },
  piscis: { x: 5, y: 5 },
  capricornio: { x: 5, y: 1 },
  geminis: { x: 1, y: 1 },
};

const MAX_LOG_ENTRIES = 60;
const MAX_FX_ENTRIES = 24;
const MAX_EVENT_QUEUE = 18;

function cloneState(state: MatchState): MatchState {
  return {
    ...state,
    turnOrder: [...state.turnOrder],
    units: state.units.map((u) => ({
      ...u,
      pos: { ...u.pos },
      cooldowns: { ...u.cooldowns },
      status: { ...u.status },
    })),
    tiles: state.tiles.map((t) => ({ ...t, pos: { ...t.pos } })),
    signVotes: { ...state.signVotes },
    recentSupporters: { ...state.recentSupporters },
    eventQueue: [...state.eventQueue],
    activeBanner: state.activeBanner ? { ...state.activeBanner } : null,
    log: [...state.log],
    actionLog: [...state.actionLog],
    fx: [...state.fx],
  };
}

function nextSeq(state: MatchState): number {
  state.seq += 1;
  return state.seq;
}

function pushLog(
  state: MatchState,
  message: string,
  tone: CombatLogEntry["tone"] = "neutral",
  extra?: { pos?: BoardPos; sign?: SignId }
): void {
  const seq = nextSeq(state);
  state.log.unshift({
    seq,
    turn: state.turnNumber,
    message,
    tone,
    pos: extra?.pos ? { ...extra.pos } : undefined,
    sign: extra?.sign,
  });
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.length = MAX_LOG_ENTRIES;
  }
}

function pushFx(state: MatchState, fx: Omit<VisualFxEvent, "seq">): void {
  const seq = nextSeq(state);
  state.fx.push({
    ...fx,
    seq,
    pos: { ...fx.pos },
    fromPos: fx.fromPos ? { ...fx.fromPos } : undefined,
  });
  if (state.fx.length > MAX_FX_ENTRIES) {
    state.fx.splice(0, state.fx.length - MAX_FX_ENTRIES);
  }
}

export function getUnitById(state: MatchState, id: string): UnitState | undefined {
  return state.units.find((u) => u.id === id);
}

export function getUnitAt(state: MatchState, pos: BoardPos): UnitState | undefined {
  return state.units.find((u) => u.alive && samePos(u.pos, pos));
}

export function getTileEffect(
  state: MatchState,
  pos: BoardPos,
  kind: TileEffectKind
): TileEffect | undefined {
  return state.tiles.find((t) => t.kind === kind && samePos(t.pos, pos));
}

export function getTileTension(state: MatchState, pos: BoardPos): number {
  return getTileEffect(state, pos, "tension")?.intensity ?? 0;
}

export function areEnemies(a: UnitState, b: UnitState): boolean {
  if (a.id === b.id) return false;
  if (a.team === "libre" || b.team === "libre") {
    const aOwner = a.ownerId ?? a.id;
    const bOwner = b.ownerId ?? b.id;
    return aOwner !== bOwner;
  }
  return a.team !== b.team;
}

export function areAllies(a: UnitState, b: UnitState): boolean {
  if (a.id === b.id) return true;
  return !areEnemies(a, b);
}

function upsertTileEffect(
  state: MatchState,
  kind: TileEffectKind,
  pos: BoardPos,
  opts: {
    intensity?: number;
    addIntensity?: boolean;
    maxIntensity?: number;
    turnsLeft: number;
    team?: TeamId;
    sourceUnitId?: string;
    sourceSign?: SignId;
    label?: string;
  }
): TileEffect {
  const existing = getTileEffect(state, pos, kind);
  if (existing) {
    const maxI = opts.maxIntensity ?? 3;
    if (opts.addIntensity) {
      existing.intensity = clamp(existing.intensity + (opts.intensity ?? 1), 0, maxI);
    } else if (opts.intensity !== undefined) {
      existing.intensity = clamp(opts.intensity, 0, maxI);
    }
    existing.turnsLeft = Math.max(existing.turnsLeft, opts.turnsLeft);
    if (opts.team) existing.team = opts.team;
    if (opts.sourceUnitId) existing.sourceUnitId = opts.sourceUnitId;
    if (opts.sourceSign) existing.sourceSign = opts.sourceSign;
    if (opts.label) existing.label = opts.label;
    return existing;
  }

  const created: TileEffect = {
    id: `tile-${kind}-${pos.x}-${pos.y}-${nextSeq(state)}`,
    kind,
    pos: { ...pos },
    intensity: clamp(opts.intensity ?? 1, 1, opts.maxIntensity ?? 3),
    turnsLeft: opts.turnsLeft,
    team: opts.team,
    sourceUnitId: opts.sourceUnitId,
    sourceSign: opts.sourceSign,
    label: opts.label,
  };
  state.tiles.push(created);
  return created;
}

function addBoardTension(
  state: MatchState,
  pos: BoardPos,
  amount: number,
  sourceSign?: SignId
): void {
  if (!inBounds(pos, state.boardSize)) return;
  upsertTileEffect(state, "tension", pos, {
    intensity: amount,
    addIntensity: true,
    maxIntensity: 3,
    turnsLeft: 6,
    sourceSign,
  });
  state.astralWeave = clamp(state.astralWeave + amount * 3, 0, 100);
}

function removeTileEffect(state: MatchState, pos: BoardPos, kind: TileEffectKind): void {
  state.tiles = state.tiles.filter((t) => !(t.kind === kind && samePos(t.pos, pos)));
}

function teamForSign(sign: SignId, mode: GameMode): TeamId {
  if (mode === "ffa") return "libre";
  return sign === "leo" || sign === "piscis" ? "solaris" : "astral";
}

function buildUnit(sign: SignId, mode: GameMode): UnitState {
  const def = SIGNS[sign];
  const team = teamForSign(sign, mode);
  return {
    id: `unit-${sign}`,
    sign,
    name: def.name,
    team,
    isDecoy: false,
    pos: { ...INITIAL_POSITIONS[sign] },
    hp: def.maxHp,
    maxHp: def.maxHp,
    shield: 0,
    maxShield: 30,
    pulso: 3,
    maxPulso: def.maxPulso,
    deriva: def.maxDeriva,
    maxDeriva: def.maxDeriva,
    tension: 1,
    maxTension: 5,
    inertiaDir: null,
    inertiaSteps: 0,
    cooldowns: {},
    status: {
      focusTurns: 0,
      refluxTurns: 0,
      refluxAmount: 0,
      freeStepReady: false,
      derivaPenalty: 0,
    },
    alive: true,
  };
}

export function createInitialMatch(options?: {
  mode?: GameMode;
  seed?: number;
  climate?: BoardClimate;
}): MatchState {
  const mode = options?.mode ?? "duo";
  const seed = options?.seed ?? 202604;
  const units = SIGN_ORDER.map((sign) => buildUnit(sign, mode));

  // Orden determinista: pulso inicial (igual = 3) -> prioridad astral del signo.
  const turnOrder = [...units]
    .sort((a, b) => {
      if (b.pulso !== a.pulso) return b.pulso - a.pulso;
      return INITIATIVE_PRIORITY[b.sign] - INITIATIVE_PRIORITY[a.sign];
    })
    .map((u) => u.id);

  const initialTiles: TileEffect[] = [
    {
      id: "init-tension-center",
      kind: "tension",
      pos: { x: 3, y: 3 },
      intensity: 2,
      turnsLeft: 9,
    },
    {
      id: "init-tension-west",
      kind: "tension",
      pos: { x: 2, y: 3 },
      intensity: 1,
      turnsLeft: 8,
    },
    {
      id: "init-tension-east",
      kind: "tension",
      pos: { x: 4, y: 3 },
      intensity: 1,
      turnsLeft: 8,
    },
    {
      id: "init-cover-north",
      kind: "cover",
      pos: { x: 3, y: 2 },
      intensity: 1,
      turnsLeft: 5,
      label: "Obelisco",
    },
    {
      id: "init-cover-south",
      kind: "cover",
      pos: { x: 3, y: 4 },
      intensity: 1,
      turnsLeft: 5,
      label: "Obelisco",
    },
  ];

  const state: MatchState = {
    id: `zodia-${seed}`,
    seed,
    rngState: seed,
    boardSize: BOARD_SIZE,
    mode,
    phase: "active",
    turnNumber: 1,
    roundNumber: 1,
    turnOrder,
    activeUnitIndex: 0,
    activeUnitId: turnOrder[0],
    winnerTeam: null,
    winnerUnitId: null,
    climate: options?.climate ?? "despejado",
    climateTurnsLeft: options?.climate && options.climate !== "despejado" ? 4 : 0,
    astralWeave: 18,
    units,
    tiles: initialTiles,
    signVotes: { leo: 0, capricornio: 0, geminis: 0, piscis: 0 },
    recentSupporters: { leo: "", capricornio: "", geminis: "", piscis: "" },
    eventQueue: [],
    activeBanner: null,
    log: [],
    actionLog: [],
    fx: [],
    seq: 1,
  };

  const initMsg =
    mode === "duo"
      ? "Arena Trama Astral lista · Orden Solar (Leo + Piscis) vs Eje Astral (Capricornio + Géminis)."
      : "Arena Trama Astral lista · Modo Todos contra Todos (4 signos).";

  pushLog(state, initMsg, "astral");
  state.actionLog.unshift({
    id: `init-${seed}`,
    seq: state.seq,
    turn: 1,
    round: 1,
    kind: "system",
    title: "Inicio",
    summary: initMsg,
    narratorSummary:
      mode === "duo"
        ? "¡Comienza el duelo! Solar vs Astral en la arena 7×7."
        : "¡Comienza el Todos contra Todos en la arena 7×7!",
    details: [],
    tone: "astral",
  });

  return state;
}

export function getActiveUnit(state: MatchState): UnitState | undefined {
  return getUnitById(state, state.activeUnitId);
}

/** Verifica si una unidad puede caminar 1 casilla adyacente o dentro de su deriva actual. */
export function getAvailableMoves(state: MatchState, unitId: string): BoardPos[] {
  if (state.phase !== "active") return [];
  const unit = getUnitById(state, unitId);
  if (!unit || !unit.alive || unit.isDecoy || state.activeUnitId !== unit.id) return [];

  const maxBudget = unit.deriva + (unit.status.freeStepReady ? 1 : 0);
  if (maxBudget <= 0) return [];

  const moves: BoardPos[] = [];
  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const target = { x, y };
      if (samePos(target, unit.pos)) continue;
      if (getUnitAt(state, target)) continue;
      const dist = manhattan(unit.pos, target);
      if (dist <= 0 || dist > maxBudget) continue;
      moves.push(target);
    }
  }
  return moves;
}

export function getMoveCost(state: MatchState, unit: UnitState, to: BoardPos): number {
  const dist = manhattan(unit.pos, to);
  let cost = dist;
  // Paso gratis otorgado por Refracción Gemela (Géminis).
  if (unit.status.freeStepReady && dist >= 1) {
    cost = Math.max(0, cost - 1);
  }
  // Inercia direccional: avanzar en la misma línea reduce 1 de deriva si dist >= 2.
  const dir = stepToDirection(unit.pos, to);
  if (
    unit.inertiaDir &&
    dir === unit.inertiaDir &&
    isStraightLine(unit.pos, to) &&
    dist >= 2 &&
    cost > 0
  ) {
    cost -= 1;
  }
  // Verificar que el destino no exceda los recursos (la marea enemiga se aplica al entrar).
  void state;
  return Math.max(0, cost);
}

export function getBasicAttackStats(sign: SignId): {
  name: string;
  minRange: number;
  maxRange: number;
  baseDamage: number;
} {
  if (sign === "geminis" || sign === "piscis") {
    return { name: "Pulso Astral", minRange: 1, maxRange: 3, baseDamage: 9 };
  }
  return { name: "Golpe Astral", minRange: 1, maxRange: 2, baseDamage: 10 };
}

export function canBasicAttack(
  state: MatchState,
  unit: UnitState
): { ok: boolean; reason?: string } {
  if (state.phase !== "active") return { ok: false, reason: "La partida terminó." };
  if (!unit.alive || unit.isDecoy) return { ok: false, reason: "Unidad inactiva." };
  if (state.activeUnitId !== unit.id) return { ok: false, reason: "No es el turno de este signo." };
  if (unit.basicAttackUsed) return { ok: false, reason: "Ya usaste Atacar en este turno." };
  return { ok: true };
}

export function getBasicAttackTargets(state: MatchState, unitId: string): BoardPos[] {
  const unit = getUnitById(state, unitId);
  if (!unit) return [];
  if (!canBasicAttack(state, unit).ok) return [];

  const stats = getBasicAttackStats(unit.sign);
  const targets: BoardPos[] = [];
  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const pos = { x, y };
      const dist = manhattan(unit.pos, pos);
      if (dist < stats.minRange || dist > stats.maxRange) continue;
      const occupant = getUnitAt(state, pos);
      if (occupant && areEnemies(unit, occupant)) {
        targets.push(pos);
      }
    }
  }
  return targets;
}

export function previewBasicAttack(
  state: MatchState,
  unitId: string,
  target: BoardPos
): ActionPreview {
  const unit = getUnitById(state, unitId);
  if (!unit) return { valid: false, reason: "Unidad no encontrada.", pulsoCost: 0, affectedTiles: [] };
  const validTargets = getBasicAttackTargets(state, unitId);
  if (!validTargets.some((t) => samePos(t, target))) {
    return { valid: false, reason: "Objetivo fuera de alcance o inválido.", pulsoCost: 0, affectedTiles: [] };
  }
  const targetUnit = getUnitAt(state, target);
  if (!targetUnit) {
    return { valid: false, reason: "Sin objetivo.", pulsoCost: 0, affectedTiles: [] };
  }
  const stats = getBasicAttackStats(unit.sign);
  const resonanceBonus = getResonanceMultiplier(state, target, unit);
  const hasInertia = unit.inertiaSteps >= 1;
  const rawBase = stats.baseDamage + (hasInertia ? 2 : 0);
  const est = computeDamageValue(state, unit, targetUnit, rawBase, { resonance: resonanceBonus });
  return {
    valid: true,
    pulsoCost: 0,
    affectedTiles: [{ ...target }],
    estimatedDamage: est.finalDamage,
    resonanceBonus,
  };
}

export function canUseAbility(
  state: MatchState,
  unit: UnitState,
  abilityIndex: 0 | 1
): { ok: boolean; reason?: string } {
  if (state.phase !== "active") return { ok: false, reason: "La partida terminó." };
  if (!unit.alive || unit.isDecoy) return { ok: false, reason: "Unidad inactiva." };
  if (state.activeUnitId !== unit.id) return { ok: false, reason: "No es el turno de este signo." };
  const ability = SIGNS[unit.sign].abilities[abilityIndex];
  const cd = unit.cooldowns[ability.id] ?? 0;
  if (cd > 0) return { ok: false, reason: `En recarga (${cd} turno${cd > 1 ? "s" : ""}).` };
  if (unit.pulso < ability.pulsoCost) {
    return { ok: false, reason: `Requiere ${ability.pulsoCost} pulso.` };
  }
  return { ok: true };
}

function isInAbilityRange(
  origin: BoardPos,
  target: BoardPos,
  minRange: number,
  maxRange: number,
  pattern: "manhattan" | "line_or_diag"
): boolean {
  if (pattern === "line_or_diag") {
    if (!isLineOrShortDiag(origin, target)) return false;
    const dist = chebyshev(origin, target);
    return dist >= minRange && dist <= maxRange;
  }
  const dist = manhattan(origin, target);
  return dist >= minRange && dist <= maxRange;
}

export function getAbilityTargets(
  state: MatchState,
  unitId: string,
  abilityIndex: 0 | 1
): BoardPos[] {
  const unit = getUnitById(state, unitId);
  if (!unit) return [];
  const check = canUseAbility(state, unit, abilityIndex);
  if (!check.ok) return [];

  const ability = SIGNS[unit.sign].abilities[abilityIndex];
  const result: BoardPos[] = [];

  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const pos = { x, y };
      if (!isInAbilityRange(unit.pos, pos, ability.minRange, ability.maxRange, ability.pattern)) {
        continue;
      }
      const occupant = getUnitAt(state, pos);
      if (ability.targetKind === "enemy") {
        if (occupant && areEnemies(unit, occupant)) result.push(pos);
      } else if (ability.targetKind === "ally") {
        if (occupant && areAllies(unit, occupant) && !occupant.isDecoy) result.push(pos);
      } else if (ability.targetKind === "any_unit") {
        if (occupant && occupant.id !== unit.id) result.push(pos);
      } else if (ability.targetKind === "empty_tile") {
        if (!occupant) result.push(pos);
      } else {
        result.push(pos);
      }
    }
  }
  return result;
}

function getResonanceMultiplier(state: MatchState, pos: BoardPos, unit: UnitState): boolean {
  return getTileTension(state, pos) >= 3 || getTileTension(state, unit.pos) >= 3;
}

function computePushOutcome(
  state: MatchState,
  from: BoardPos,
  target: UnitState,
  distance: number
): { to: BoardPos; collision: boolean } {
  const { dx, dy } = getDirectionVector(from, target.pos);
  let current = { ...target.pos };
  let collision = false;

  for (let step = 0; step < distance; step++) {
    const next = { x: current.x + dx, y: current.y + dy };
    if (!inBounds(next, state.boardSize)) {
      collision = true;
      break;
    }
    const blockingUnit = getUnitAt(state, next);
    if (blockingUnit) {
      collision = true;
      break;
    }
    const blockingCover = getTileEffect(state, next, "cover");
    if (blockingCover) {
      collision = true;
      break;
    }
    current = next;
  }

  return { to: current, collision };
}

function computeDamageValue(
  state: MatchState,
  attacker: UnitState,
  defender: UnitState,
  base: number,
  options?: { resonance?: boolean; ignoreCover?: boolean }
): { finalDamage: number; mitigatedByCover: boolean; mitigatedByTide: boolean; triggeredFocus: boolean } {
  let dmg = base;

  // Clima solar simétrico (+2 daño para todos).
  if (state.climate === "solar") {
    dmg += 2;
  }

  // Resonancia astral en casilla tension >= 3 (+25%).
  if (options?.resonance) {
    dmg = Math.round(dmg * 1.25);
  }

  // Pasiva Leo: Corona de Ceniza (+2 daño si blanco tiene foco o en línea recta ≤ 2).
  if (
    attacker.sign === "leo" &&
    !attacker.isDecoy &&
    (defender.status.focusTurns > 0 ||
      (isStraightLine(attacker.pos, defender.pos) && manhattan(attacker.pos, defender.pos) <= 2))
  ) {
    dmg += 2;
  }

  // Foco solar en el defensor (+4 daño).
  const triggeredFocus = defender.status.focusTurns > 0;
  if (triggeredFocus) {
    dmg += 4;
  }

  // Cobertura mineral de Capricornio (-35%).
  const coverTile = getTileEffect(state, defender.pos, "cover");
  const mitigatedByCover = !options?.ignoreCover && Boolean(coverTile);
  if (mitigatedByCover) {
    dmg = Math.round(dmg * 0.65);
  }

  // Marea aliada de Piscis (-30%).
  const tideTile = getTileEffect(state, defender.pos, "tide");
  const mitigatedByTide = Boolean(
    tideTile &&
      tideTile.team &&
      (tideTile.team === defender.team || tideTile.sourceUnitId === defender.id)
  );
  if (mitigatedByTide) {
    dmg = Math.round(dmg * 0.7);
  }

  return {
    finalDamage: Math.max(1, dmg),
    mitigatedByCover,
    mitigatedByTide,
    triggeredFocus,
  };
}

export function previewAbility(
  state: MatchState,
  unitId: string,
  abilityIndex: 0 | 1,
  target: BoardPos
): ActionPreview {
  const unit = getUnitById(state, unitId);
  if (!unit) return { valid: false, reason: "Unidad no encontrada.", pulsoCost: 0, affectedTiles: [] };

  const ability = SIGNS[unit.sign].abilities[abilityIndex];
  const validTargets = getAbilityTargets(state, unitId, abilityIndex);
  const valid = validTargets.some((t) => samePos(t, target));
  if (!valid) {
    return { valid: false, reason: "Objetivo fuera de alcance o inválido.", pulsoCost: ability.pulsoCost, affectedTiles: [] };
  }

  const affectedTiles =
    ability.aoeShape === "cross" ? getCrossTiles(target, state.boardSize) : [{ ...target }];
  const resonanceBonus = getResonanceMultiplier(state, target, unit);
  const targetUnit = getUnitAt(state, target);

  if (ability.id === "embestida-cenit" && targetUnit) {
    const hasInertia = unit.inertiaSteps >= 1;
    const base = hasInertia ? 18 : 14;
    const pushDist = hasInertia ? 2 : 1;
    const push = computePushOutcome(state, unit.pos, targetUnit, pushDist);
    const est = computeDamageValue(state, unit, targetUnit, base + (push.collision ? 6 : 0), {
      resonance: resonanceBonus,
    });
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles: push.to && !samePos(push.to, target) ? [target, push.to] : [target],
      pushPreview: { unitId: targetUnit.id, from: targetUnit.pos, to: push.to, collision: push.collision },
      estimatedDamage: est.finalDamage,
      resonanceBonus,
    };
  }

  if (ability.id === "tributo-de-basalto" && targetUnit) {
    const shieldBonus = Math.round(unit.shield * 0.4);
    const est = computeDamageValue(state, unit, targetUnit, 11 + shieldBonus, {
      resonance: resonanceBonus,
    });
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles,
      estimatedDamage: est.finalDamage,
      estimatedShield: getTileTension(state, target) >= 1 ? 6 : 0,
      resonanceBonus,
    };
  }

  if (ability.id === "transposicion-polar" && targetUnit) {
    const isEnemy = areEnemies(unit, targetUnit);
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles: [unit.pos, targetUnit.pos],
      swapPreview: { unitId: unit.id, targetId: targetUnit.id },
      estimatedDamage: isEnemy
        ? computeDamageValue(state, unit, targetUnit, 9, { resonance: resonanceBonus }).finalDamage
        : undefined,
      estimatedShield: !isEnemy ? (resonanceBonus ? 8 : 6) : undefined,
      resonanceBonus,
    };
  }

  if (ability.id === "marea-velada") {
    const enemyHit = affectedTiles.some((p) => {
      const u = getUnitAt(state, p);
      return u && areEnemies(unit, u);
    });
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles,
      estimatedDamage: enemyHit ? (resonanceBonus ? 8 : 6) : undefined,
      resonanceBonus,
    };
  }

  if (ability.id === "reflujo-lunar" && targetUnit) {
    const onTide = Boolean(getTileEffect(state, targetUnit.pos, "tide"));
    const baseHeal = onTide ? 18 : 14;
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles,
      estimatedHeal: resonanceBonus ? Math.round(baseHeal * 1.25) : baseHeal,
      estimatedShield: getTileTension(state, targetUnit.pos) >= 2 ? 5 : 0,
      resonanceBonus,
    };
  }

  if (ability.id === "bastion-de-laja") {
    return {
      valid: true,
      pulsoCost: ability.pulsoCost,
      affectedTiles,
      estimatedShield: targetUnit && areAllies(unit, targetUnit) ? (resonanceBonus ? 13 : 10) : 0,
      resonanceBonus,
    };
  }

  return {
    valid: true,
    pulsoCost: ability.pulsoCost,
    affectedTiles,
    resonanceBonus,
  };
}

function gainShield(state: MatchState, unit: UnitState, amount: number, reason?: string): void {
  if (!unit.alive || amount <= 0) return;
  const before = unit.shield;
  unit.shield = clamp(unit.shield + amount, 0, unit.maxShield);
  const gained = unit.shield - before;
  if (gained > 0) {
    pushFx(state, {
      kind: "shield",
      pos: unit.pos,
      value: `+${gained}`,
      color: "#34d399",
    });
    if (reason) {
      pushLog(state, `${unit.name} gana +${gained} escudo (${reason}).`, "shield", {
        pos: unit.pos,
        sign: unit.sign,
      });
    }
  }
}

function healUnit(state: MatchState, unit: UnitState, amount: number, reason?: string): void {
  if (!unit.alive || unit.isDecoy || amount <= 0) return;
  const before = unit.hp;
  unit.hp = clamp(unit.hp + amount, 0, unit.maxHp);
  const healed = unit.hp - before;
  if (healed > 0) {
    unit.lastHealSeq = nextSeq(state);
    pushFx(state, {
      kind: "heal",
      pos: unit.pos,
      value: `+${healed}`,
      color: "#2dd4bf",
    });
    if (reason) {
      pushLog(state, `${unit.name} recupera +${healed} HP (${reason}).`, "heal", {
        pos: unit.pos,
        sign: unit.sign,
      });
    }
  }
}

function detonateDecoy(state: MatchState, decoy: UnitState): void {
  const blast = getCrossTiles(decoy.pos, state.boardSize);
  addBoardTension(state, decoy.pos, 1, "geminis");
  pushFx(state, {
    kind: "decoy",
    pos: decoy.pos,
    value: "ECO!",
    color: "#a78bfa",
  });
  pushLog(state, "El Eco Parpadeante detona en cruz (6 daño y +1 tensión).", "astral", {
    pos: decoy.pos,
    sign: "geminis",
  });

  for (const tile of blast) {
    if (samePos(tile, decoy.pos)) continue;
    const victim = getUnitAt(state, tile);
    if (victim && areEnemies(decoy, victim)) {
      applyDamage(state, decoy, victim, 6, { label: "detonación de Eco" });
    }
  }
}

function applyDamage(
  state: MatchState,
  attacker: UnitState | null,
  defender: UnitState,
  rawDamage: number,
  opts?: { label?: string; resonance?: boolean; ignoreCover?: boolean; isFlat?: boolean }
): number {
  if (!defender.alive) return 0;

  let amount = rawDamage;
  let triggeredFocus = false;
  let mitigatedNote = "";

  if (!opts?.isFlat && attacker) {
    const calc = computeDamageValue(state, attacker, defender, rawDamage, {
      resonance: opts?.resonance,
      ignoreCover: opts?.ignoreCover,
    });
    amount = calc.finalDamage;
    triggeredFocus = calc.triggeredFocus;
    if (calc.mitigatedByCover) mitigatedNote += " · cobertura";
    if (calc.mitigatedByTide) mitigatedNote += " · marea";
  }

  // Foco Solar otorga +1 pulso al primer atacante y luego baja 1 turno de duración.
  if (triggeredFocus && attacker && !attacker.isDecoy) {
    attacker.pulso = clamp(attacker.pulso + 1, 0, attacker.maxPulso);
    defender.status.focusTurns = Math.max(0, defender.status.focusTurns - 1);
  }

  const absorbed = Math.min(defender.shield, amount);
  defender.shield -= absorbed;
  const hpLoss = Math.max(0, amount - absorbed);
  defender.hp = Math.max(0, defender.hp - hpLoss);
  defender.lastHitSeq = nextSeq(state);

  pushFx(state, {
    kind: "damage",
    pos: defender.pos,
    value: `-${amount}`,
    color: attacker ? SIGNS[attacker.sign].accent : "#fb7185",
  });

  pushLog(
    state,
    `${defender.name} recibe ${amount} daño${opts?.label ? ` (${opts.label})` : ""}${
      absorbed > 0 ? ` [${absorbed} absorb.]` : ""
    }${mitigatedNote}.`,
    "damage",
    { pos: defender.pos, sign: defender.sign }
  );

  // Pasiva Capricornio: Estrato Vivo (35% del daño directo recibido se convierte en escudo persistente).
  if (defender.sign === "capricornio" && !defender.isDecoy && defender.alive && amount > 0) {
    const converted = Math.max(1, Math.round(amount * 0.35));
    gainShield(state, defender, converted, "Estrato Vivo");
  }

  // Pasiva Piscis/Reflujo: recibir golpe estando sobre Marea detona curación retardada.
  if (
    defender.alive &&
    defender.status.refluxTurns > 0 &&
    getTileEffect(state, defender.pos, "tide")
  ) {
    const amountHeal = defender.status.refluxAmount;
    defender.status.refluxTurns = 0;
    defender.status.refluxAmount = 0;
    healUnit(state, defender, amountHeal, "Reflujo en Marea");
  }

  if (defender.hp <= 0) {
    defender.alive = false;
    pushLog(state, `${defender.name} cae fuera de la Trama Astral.`, "ko", {
      pos: defender.pos,
      sign: defender.sign,
    });
    if (defender.isDecoy) {
      detonateDecoy(state, defender);
    }
    checkWinner(state);
  }

  return amount;
}

function checkWinner(state: MatchState): boolean {
  const livingHeroes = state.units.filter((u) => u.alive && !u.isDecoy);
  if (livingHeroes.length === 0) {
    state.phase = "finished";
    return true;
  }

  if (state.mode === "ffa") {
    if (livingHeroes.length === 1) {
      state.phase = "finished";
      state.winnerUnitId = livingHeroes[0].id;
      state.winnerTeam = "libre";
      pushLog(state, `¡Victoria astral para ${livingHeroes[0].name}!`, "astral", {
        sign: livingHeroes[0].sign,
      });
      return true;
    }
    return false;
  }

  const teamsAlive = new Set(livingHeroes.map((u) => u.team));
  if (teamsAlive.size === 1) {
    const winnerTeam = [...teamsAlive][0];
    state.phase = "finished";
    state.winnerTeam = winnerTeam;
    const label = winnerTeam === "solaris" ? "Orden Solar (Leo + Piscis)" : "Eje Astral (Capricornio + Géminis)";
    pushLog(state, `¡Victoria de ${label}!`, "astral");
    return true;
  }
  return false;
}

function executeMove(state: MatchState, unitId: string, to: BoardPos): EngineResult {
  const unit = getUnitById(state, unitId);
  if (!unit || !unit.alive || unit.isDecoy) {
    return { state, ok: false, error: "Unidad inválida." };
  }
  if (state.phase !== "active" || state.activeUnitId !== unit.id) {
    return { state, ok: false, error: "No es el turno de esta unidad." };
  }
  if (!inBounds(to, state.boardSize)) {
    return { state, ok: false, error: "Casilla fuera del tablero." };
  }
  if (samePos(unit.pos, to)) {
    return { state, ok: false, error: "La unidad ya está en esa casilla." };
  }
  if (getUnitAt(state, to)) {
    return { state, ok: false, error: "La casilla está ocupada." };
  }

  const moves = getAvailableMoves(state, unitId);
  if (!moves.some((m) => samePos(m, to))) {
    return { state, ok: false, error: "Deriva insuficiente para llegar a esa casilla." };
  }

  const cost = getMoveCost(state, unit, to);
  if (cost > unit.deriva) {
    return { state, ok: false, error: "Deriva insuficiente." };
  }

  const origin = { ...unit.pos };
  const dir = stepToDirection(origin, to);
  const dist = manhattan(origin, to);

  if (unit.status.freeStepReady) {
    unit.status.freeStepReady = false;
  }

  unit.deriva = Math.max(0, unit.deriva - cost);
  unit.pos = { ...to };

  // Inercia direccional: desplazarse 2+ en línea recta carga inercia.
  if (isStraightLine(origin, to) && dist >= 2 && dir) {
    unit.inertiaDir = dir;
    unit.inertiaSteps = clamp(unit.inertiaSteps + 1, 1, 2);
  } else if (dir && unit.inertiaDir === dir) {
    unit.inertiaSteps = clamp(unit.inertiaSteps + 1, 1, 2);
  } else {
    unit.inertiaDir = dir;
    unit.inertiaSteps = 0;
  }

  // Absorber parte de la tensión de la casilla de llegada.
  const tileTension = getTileTension(state, to);
  if (tileTension >= 1) {
    unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
  }

  // Entrar a Marea enemiga reduce deriva en 1 (efecto táctico de Piscis).
  const tide = getTileEffect(state, to, "tide");
  if (tide && tide.team && tide.team !== unit.team && tide.sourceUnitId !== unit.id) {
    unit.deriva = Math.max(0, unit.deriva - 1);
    unit.status.derivaPenalty = 1;
    pushFx(state, { kind: "tide", pos: to, value: "-1 DER", color: "#2dd4bf" });
    pushLog(state, `${unit.name} pisa Marea hostil y pierde 1 deriva.`, "neutral", {
      pos: to,
      sign: unit.sign,
    });
  } else {
    pushLog(
      state,
      `${unit.name} deriva a (${to.x + 1},${to.y + 1})${unit.inertiaSteps >= 1 ? " · Inercia activa" : ""}.`,
      "neutral",
      { pos: to, sign: unit.sign }
    );
  }

  return { state, ok: true };
}

function executeAbility(
  state: MatchState,
  unitId: string,
  abilityIndex: 0 | 1,
  target: BoardPos
): EngineResult {
  const unit = getUnitById(state, unitId);
  if (!unit) return { state, ok: false, error: "Unidad no encontrada." };

  const preview = previewAbility(state, unitId, abilityIndex, target);
  if (!preview.valid) {
    return { state, ok: false, error: preview.reason ?? "Acción inválida." };
  }

  const ability = SIGNS[unit.sign].abilities[abilityIndex];
  const resonance = Boolean(preview.resonanceBonus);

  unit.pulso -= ability.pulsoCost;
  if (ability.cooldown > 0) {
    unit.cooldowns[ability.id] = ability.cooldown;
  }

  if (resonance) {
    pushFx(state, { kind: "resonance", pos: target, value: "RESONANCIA!", color: "#22d3ee" });
    pushLog(state, "Resonancia Astral amplifica la habilidad (+25%).", "astral", { pos: target });
    // Consume la tensión alta de la casilla detonada (baja a 1).
    const tTile = getTileEffect(state, target, "tension");
    if (tTile && tTile.intensity >= 3) tTile.intensity = 1;
    const oTile = getTileEffect(state, unit.pos, "tension");
    if (oTile && oTile.intensity >= 3) oTile.intensity = 1;
  }

  const targetUnit = getUnitAt(state, target);

  switch (ability.id) {
    case "embestida-cenit": {
      if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };
      const hasInertia = unit.inertiaSteps >= 1;
      const base = hasInertia ? 18 : 14;
      const pushDist = hasInertia ? 2 : 1;
      const push = computePushOutcome(state, unit.pos, targetUnit, pushDist);

      pushLog(
        state,
        `${unit.name} lanza Embestida Cenit sobre ${targetUnit.name}${hasInertia ? " (con inercia)" : ""}.`,
        "astral",
        { pos: target, sign: "leo" }
      );

      applyDamage(state, unit, targetUnit, base, { label: "Embestida Cenit", resonance });
      if (targetUnit.alive) {
        targetUnit.status.focusTurns = Math.max(targetUnit.status.focusTurns, 2);
        if (!samePos(push.to, targetUnit.pos)) {
          const from = { ...targetUnit.pos };
          targetUnit.pos = { ...push.to };
          pushFx(state, {
            kind: "push",
            fromPos: from,
            pos: push.to,
            value: "EMPUJE",
            color: "#f97316",
          });
        }
        if (push.collision) {
          addBoardTension(state, targetUnit.pos, 1, "leo");
          applyDamage(state, unit, targetUnit, 6, {
            label: "impacto de borde/obstáculo",
            resonance: false,
            isFlat: true,
          });
        }
      }
      unit.inertiaSteps = 0;
      addBoardTension(state, target, 1, "leo");
      unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
      break;
    }

    case "senal-de-perigeo": {
      if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };
      targetUnit.status.focusTurns = Math.max(targetUnit.status.focusTurns, 2);
      pushFx(state, { kind: "focus", pos: target, value: "FOCO", color: "#fbbf24" });
      for (const tile of getCrossTiles(target, state.boardSize)) {
        addBoardTension(state, tile, tile.x === target.x && tile.y === target.y ? 2 : 1, "leo");
      }
      unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
      pushLog(
        state,
        `${unit.name} marca a ${targetUnit.name} con Foco Solar y enciende la Trama en cruz.`,
        "astral",
        { pos: target, sign: "leo" }
      );
      break;
    }

    case "bastion-de-laja": {
      upsertTileEffect(state, "cover", target, {
        intensity: 1,
        turnsLeft: 3,
        team: unit.team,
        sourceUnitId: unit.id,
        sourceSign: "capricornio",
        label: "Bastión",
      });
      pushFx(state, { kind: "cover", pos: target, value: "BASTIÓN", color: "#10b981" });
      pushLog(state, `${unit.name} alza un Bastión de Laja (-35% daño).`, "shield", {
        pos: target,
        sign: "capricornio",
      });
      if (targetUnit && areAllies(unit, targetUnit)) {
        const shieldAmt = resonance ? 13 : 10;
        gainShield(state, targetUnit, shieldAmt, "Bastión de Laja");
      }
      break;
    }

    case "tributo-de-basalto": {
      if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };
      const bonusFromShield = Math.round(unit.shield * 0.4);
      const consumedShield = Math.min(unit.shield, 5);
      unit.shield -= consumedShield;
      pushLog(
        state,
        `${unit.name} golpea con Tributo de Basalto (+${bonusFromShield} por escudo).`,
        "damage",
        { pos: target, sign: "capricornio" }
      );
      applyDamage(state, unit, targetUnit, 11 + bonusFromShield, {
        label: "Tributo de Basalto",
        resonance,
      });
      const drained = getTileTension(state, target);
      if (drained >= 1) {
        removeTileEffect(state, target, "tension");
        gainShield(state, unit, 6, "drenaje de tensión");
      }
      break;
    }

    case "eco-parpadeante": {
      const decoyId = `decoy-${nextSeq(state)}`;
      const decoy: UnitState = {
        id: decoyId,
        sign: "geminis",
        name: "Eco Astral",
        team: unit.team,
        isDecoy: true,
        ownerId: unit.id,
        pos: { ...target },
        hp: 10,
        maxHp: 10,
        shield: 0,
        maxShield: 10,
        pulso: 0,
        maxPulso: 0,
        deriva: 0,
        maxDeriva: 0,
        tension: 0,
        maxTension: 2,
        inertiaDir: null,
        inertiaSteps: 0,
        cooldowns: {},
        lifespanTurns: 2,
        status: {
          focusTurns: 0,
          refluxTurns: 0,
          refluxAmount: 0,
          freeStepReady: false,
          derivaPenalty: 0,
        },
        alive: true,
      };
      state.units.push(decoy);
      // Pasiva Refracción Gemela: paso gratis + tensión en origen.
      unit.status.freeStepReady = true;
      addBoardTension(state, unit.pos, 1, "geminis");
      pushFx(state, { kind: "decoy", pos: target, value: "ECO", color: "#a78bfa" });
      pushLog(
        state,
        `${unit.name} invoca un Eco Parpadeante en (${target.x + 1},${target.y + 1}) y gana paso gratis.`,
        "astral",
        { pos: target, sign: "geminis" }
      );
      break;
    }

    case "transposicion-polar": {
      if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };
      const unitOrigin = { ...unit.pos };
      const targetOrigin = { ...targetUnit.pos };
      unit.pos = targetOrigin;
      targetUnit.pos = unitOrigin;
      unit.status.freeStepReady = true;

      addBoardTension(state, unitOrigin, 1, "geminis");
      addBoardTension(state, targetOrigin, 1, "geminis");

      pushFx(state, {
        kind: "swap",
        fromPos: unitOrigin,
        pos: targetOrigin,
        value: "⇄",
        color: "#38bdf8",
      });

      if (areEnemies(unit, targetUnit)) {
        pushLog(state, `${unit.name} intercambia posición con ${targetUnit.name}.`, "astral", {
          pos: targetOrigin,
          sign: "geminis",
        });
        applyDamage(state, unit, targetUnit, 9, { label: "Transposición Polar", resonance });
      } else {
        const amt = resonance ? 8 : 6;
        pushLog(state, `${unit.name} transpone a su aliado ${targetUnit.name}.`, "shield", {
          pos: unitOrigin,
          sign: "geminis",
        });
        gainShield(state, targetUnit, amt, "Transposición Polar");
      }
      break;
    }

    case "marea-velada": {
      const tiles = getCrossTiles(target, state.boardSize);
      for (const tile of tiles) {
        upsertTileEffect(state, "tide", tile, {
          intensity: 1,
          turnsLeft: 3,
          team: unit.team,
          sourceUnitId: unit.id,
          sourceSign: "piscis",
          label: "Marea",
        });
        const occupant = getUnitAt(state, tile);
        if (occupant && areEnemies(unit, occupant)) {
          applyDamage(state, unit, occupant, 6, { label: "Marea Velada", resonance });
          occupant.status.derivaPenalty = 1;
        }
      }
      pushFx(state, { kind: "tide", pos: target, value: "MAREA", color: "#2dd4bf" });
      pushLog(state, `${unit.name} despliega una Marea Velada en cruz (3 turnos).`, "astral", {
        pos: target,
        sign: "piscis",
      });
      break;
    }

    case "reflujo-lunar": {
      if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };
      const onTide = Boolean(getTileEffect(state, targetUnit.pos, "tide"));
      const baseHeal = onTide ? 18 : 14;
      const totalHeal = resonance ? Math.round(baseHeal * 1.25) : baseHeal;
      targetUnit.status.refluxTurns = 2;
      targetUnit.status.refluxAmount = Math.max(targetUnit.status.refluxAmount, totalHeal);
      targetUnit.status.focusTurns = 0;

      if (getTileTension(state, targetUnit.pos) >= 2) {
        gainShield(state, targetUnit, 5, "Reflujo Resonante");
      }
      pushFx(state, { kind: "heal", pos: targetUnit.pos, value: `REFLUJO ${totalHeal}`, color: "#60a5fa" });
      pushLog(
        state,
        `${unit.name} deja Reflujo Lunar (${totalHeal} HP retardado) en ${targetUnit.name} y limpia Foco.`,
        "heal",
        { pos: targetUnit.pos, sign: "piscis" }
      );
      break;
    }
  }

  return { state, ok: true };
}

function tickBoardEffects(state: MatchState): void {
  const remaining: TileEffect[] = [];
  for (const tile of state.tiles) {
    tile.turnsLeft -= 1;
    if (tile.turnsLeft > 0) {
      remaining.push(tile);
    }
  }
  state.tiles = remaining;

  // Decoys envejecen al finalizar cada ronda.
  for (const unit of state.units) {
    if (unit.isDecoy && unit.alive && unit.lifespanTurns !== undefined) {
      unit.lifespanTurns -= 1;
      if (unit.lifespanTurns <= 0) {
        unit.alive = false;
        detonateDecoy(state, unit);
      }
    }
  }

  // Clima de tablero vuelve a despejado al agotarse.
  if (state.climate !== "despejado") {
    state.climateTurnsLeft -= 1;
    if (state.climateTurnsLeft <= 0) {
      state.climate = "despejado";
      pushLog(state, "El clima regresa a Cielo Obsidiana.", "live");
    }
  }
}

function startUnitTurn(state: MatchState, unit: UnitState): void {
  const def = SIGNS[unit.sign];

  // Reducir cooldowns de la unidad.
  for (const key of Object.keys(unit.cooldowns)) {
    if (unit.cooldowns[key] > 0) {
      unit.cooldowns[key] -= 1;
    }
  }

  // Regenerar recursos Trama Astral.
  const tensionBonus = getTileTension(state, unit.pos) >= 1 ? 1 : 0;
  unit.pulso = clamp(unit.pulso + def.basePulsoRegen + tensionBonus, 0, unit.maxPulso);
  unit.deriva = Math.max(1, unit.maxDeriva - unit.status.derivaPenalty);
  unit.status.derivaPenalty = 0;
  unit.status.freeStepReady = false;
  unit.basicAttackUsed = false;

  // Clima Aurora: +1 tensión simétrica.
  if (state.climate === "aurora") {
    unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
  }

  // Clima Bruma: +2 HP simétrico.
  if (state.climate === "bruma") {
    healUnit(state, unit, 2, "Bruma Pelágica");
  }

  // Detonar Reflujo Lunar al inicio del turno del receptor.
  if (unit.status.refluxTurns > 0) {
    const heal = unit.status.refluxAmount;
    unit.status.refluxTurns = 0;
    unit.status.refluxAmount = 0;
    healUnit(state, unit, heal, "Reflujo Lunar");
  }

  // Reducir marcas temporales.
  if (unit.status.focusTurns > 0) {
    unit.status.focusTurns -= 1;
  }
}

function executeEndTurn(state: MatchState, unitId: string): EngineResult {
  if (state.phase !== "active") return { state, ok: false, error: "La partida terminó." };
  const current = getUnitById(state, unitId);
  if (!current || state.activeUnitId !== unitId) {
    return { state, ok: false, error: "No es el turno de esta unidad." };
  }

  // Pasiva Piscis: terminar turno en Marea restaura +3 HP, +1 pulso y refuerza la marea.
  if (current.alive && current.sign === "piscis" && !current.isDecoy) {
    if (getTileEffect(state, current.pos, "tide")) {
      healUnit(state, current, 3, "Corriente de Fondo");
      current.pulso = clamp(current.pulso + 1, 0, current.maxPulso);
      addBoardTension(state, current.pos, 1, "piscis");
    }
  }

  // Buscar siguiente unidad viva en turnOrder.
  const total = state.turnOrder.length;
  let wrapped = false;
  let nextIdx = state.activeUnitIndex;

  for (let i = 1; i <= total; i++) {
    const candidateIdx = (state.activeUnitIndex + i) % total;
    if (candidateIdx <= state.activeUnitIndex) wrapped = true;
    const candidate = getUnitById(state, state.turnOrder[candidateIdx]);
    if (candidate && candidate.alive && !candidate.isDecoy) {
      nextIdx = candidateIdx;
      break;
    }
  }

  if (wrapped) {
    state.roundNumber += 1;
    tickBoardEffects(state);
    if (checkWinner(state)) return { state, ok: true };
  }

  state.turnNumber += 1;
  state.activeUnitIndex = nextIdx;
  state.activeUnitId = state.turnOrder[nextIdx];

  const nextUnit = getUnitById(state, state.activeUnitId);
  if (nextUnit && nextUnit.alive) {
    startUnitTurn(state, nextUnit);
    pushLog(state, `Turno de ${nextUnit.name} (Ronda ${state.roundNumber}).`, "neutral", {
      pos: nextUnit.pos,
      sign: nextUnit.sign,
    });
  }

  return { state, ok: true };
}

/**
 * Aplica un evento del modo Live / simulador con reglas amigables y simétricas
 * (nunca pay-to-win ni bloqueo injusto).
 */
export function applyLiveEvent(state: MatchState, event: LiveEvent): MatchState {
  const next = cloneState(state);
  next.eventQueue.unshift(event);
  if (next.eventQueue.length > MAX_EVENT_QUEUE) {
    next.eventQueue.length = MAX_EVENT_QUEUE;
  }

  const seq = nextSeq(next);

  if (event.type === "gift" && event.gift) {
    const meta = GIFT_META[event.gift];
    next.climate = meta.climate;
    next.climateTurnsLeft = 3;

    // Todos los regalos generan un efecto visual + clima simétrico amigable.
    if (event.gift === "galaxia") {
      addBoardTension(next, { x: 3, y: 3 }, 1);
      addBoardTension(next, { x: 1, y: 3 }, 1);
      addBoardTension(next, { x: 5, y: 3 }, 1);
    } else if (event.gift === "rosa") {
      addBoardTension(next, { x: 3, y: 1 }, 1);
      addBoardTension(next, { x: 3, y: 5 }, 1);
    } else if (event.gift === "corazon") {
      next.astralWeave = clamp(next.astralWeave + 6, 0, 100);
    }

    pushFx(next, {
      kind: "gift",
      pos: { x: 3, y: 3 },
      value: `${meta.symbol} ${meta.label.toUpperCase()}`,
      color: meta.color,
    });

    next.activeBanner = {
      id: event.id,
      title: `${meta.label} · ${CLIMATE_META[meta.climate].name}`,
      subtitle: meta.description,
      sender: event.sender,
      accent: meta.color,
      kind: "gift",
      seq,
    };

    pushLog(
      next,
      `${event.sender} envió ${meta.label}: clima cambiado a ${CLIMATE_META[meta.climate].name} (efecto simétrico).`,
      "live"
    );
    return next;
  }

  if (event.command === "vote_sign" && event.sign) {
    const signDef = SIGNS[event.sign];
    next.signVotes[event.sign] = (next.signVotes[event.sign] ?? 0) + 1;
    next.recentSupporters[event.sign] = event.sender;
    const unit = next.units.find((u) => u.sign === event.sign && !u.isDecoy);
    if (unit) {
      unit.featuredSupporter = event.sender;
    }

    // Cada 3 votos de un signo, la Trama Astral vibra simétricamente en el centro.
    if (next.signVotes[event.sign] % 3 === 0) {
      addBoardTension(next, { x: 3, y: 3 }, 1, event.sign);
      pushFx(next, {
        kind: "resonance",
        pos: { x: 3, y: 3 },
        value: `OVACIÓN ${signDef.glyph}`,
        color: signDef.accent,
      });
    } else if (unit && unit.alive) {
      pushFx(next, {
        kind: "focus",
        pos: unit.pos,
        value: `${signDef.glyph} +1`,
        color: signDef.accent,
      });
    }

    next.activeBanner = {
      id: event.id,
      title: `¡Apoyo para ${signDef.name}!`,
      subtitle: `${event.sender} usó ${event.raw} · ${next.signVotes[event.sign]} voto(s)`,
      sender: event.sender,
      accent: signDef.accent,
      kind: "chat",
      seq,
    };

    pushLog(
      next,
      `${event.sender} apoya a ${signDef.name} (${event.raw}).`,
      "live",
      { sign: event.sign }
    );
    return next;
  }

  if (event.command === "climate_pulse" && event.climate) {
    const cMeta = CLIMATE_META[event.climate];
    next.climate = event.climate;
    next.climateTurnsLeft = event.climate === "despejado" ? 0 : 3;
    next.activeBanner = {
      id: event.id,
      title: `Clima: ${cMeta.name}`,
      subtitle: cMeta.effect,
      sender: event.sender,
      accent: cMeta.accent,
      kind: "climate",
      seq,
    };
    pushLog(next, `${event.sender} activó ${cMeta.name}.`, "live");
    return next;
  }

  next.activeBanner = {
    id: event.id,
    title: event.sender,
    subtitle: event.message,
    sender: event.sender,
    accent: "#22d3ee",
    kind: "resonance",
    seq,
  };
  pushLog(next, `${event.sender}: ${event.message}`, "live");
  return next;
}

function appendActionLog(
  prevState: MatchState,
  nextState: MatchState,
  action: GameAction
): void {
  const prevTopSeq = prevState.log[0]?.seq ?? 0;
  // state.log is newest-first; harvest newly emitted entries in chronological order.
  const freshChrono = nextState.log
    .filter((entry) => entry.seq > prevTopSeq)
    .reverse();

  const grouped = buildTurnActionLog(prevState, nextState, action, freshChrono);
  if (!grouped) return;
  nextState.actionLog.unshift(grouped);
  if (nextState.actionLog.length > MAX_ACTION_LOG_ENTRIES) {
    nextState.actionLog.length = MAX_ACTION_LOG_ENTRIES;
  }
}

function executeBasicAttack(state: MatchState, unitId: string, target: BoardPos): EngineResult {
  const unit = getUnitById(state, unitId);
  if (!unit) return { state, ok: false, error: "Unidad no encontrada." };
  const check = canBasicAttack(state, unit);
  if (!check.ok) return { state, ok: false, error: check.reason ?? "No puedes atacar ahora." };

  const preview = previewBasicAttack(state, unitId, target);
  if (!preview.valid) return { state, ok: false, error: preview.reason ?? "Objetivo inválido." };

  const targetUnit = getUnitAt(state, target);
  if (!targetUnit) return { state, ok: false, error: "Sin objetivo." };

  const stats = getBasicAttackStats(unit.sign);
  const resonance = Boolean(preview.resonanceBonus);
  const hasInertia = unit.inertiaSteps >= 1;
  const rawBase = stats.baseDamage + (hasInertia ? 2 : 0);

  unit.basicAttackUsed = true;
  if (hasInertia) unit.inertiaSteps = 0;

  if (resonance) {
    pushFx(state, { kind: "resonance", pos: target, value: "RESONANCIA!", color: "#22d3ee" });
    pushLog(state, "Resonancia Astral amplifica el ataque básico (+25%).", "astral", { pos: target });
    const tTile = getTileEffect(state, target, "tension");
    if (tTile && tTile.intensity >= 3) tTile.intensity = 1;
    const oTile = getTileEffect(state, unit.pos, "tension");
    if (oTile && oTile.intensity >= 3) oTile.intensity = 1;
  }

  pushLog(
    state,
    `${unit.name} ataca con ${stats.name} a ${targetUnit.name}${hasInertia ? " (con inercia)" : ""}.`,
    "damage",
    { pos: target, sign: unit.sign }
  );

  applyDamage(state, unit, targetUnit, rawBase, { label: stats.name, resonance });
  addBoardTension(state, target, 1, unit.sign);
  unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
  return { state, ok: true };
}

/**
 * Función pura y determinista del motor de turnos.
 * No accede a DOM, window ni Math.random.
 */
export function applyAction(state: MatchState, action: GameAction): EngineResult {
  if (action.type === "reset") {
    return {
      state: createInitialMatch({
        mode: action.mode ?? state.mode,
        seed: action.seed ?? state.seed + 1,
      }),
      ok: true,
    };
  }

  if (action.type === "live_event") {
    const next = applyLiveEvent(state, action.event);
    appendActionLog(state, next, action);
    return { state: next, ok: true };
  }

  const next = cloneState(state);
  let result: EngineResult;

  if (action.type === "move") {
    result = executeMove(next, action.unitId, action.to);
  } else if (action.type === "attack") {
    result = executeBasicAttack(next, action.unitId, action.target);
  } else if (action.type === "ability") {
    result = executeAbility(next, action.unitId, action.abilityIndex, action.target);
  } else if (action.type === "end_turn") {
    result = executeEndTurn(next, action.unitId);
  } else {
    return { state, ok: false, error: "Acción no soportada." };
  }

  if (result.ok) {
    appendActionLog(state, result.state, action);
  }
  return result;
}
