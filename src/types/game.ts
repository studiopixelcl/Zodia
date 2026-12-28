export type SignId = "leo" | "capricornio" | "geminis" | "piscis";

export type ElementId = "fuego" | "tierra" | "aire" | "agua";

export type TeamId = "solaris" | "astral" | "libre";

export type GameMode = "duo" | "ffa";

export type BoardClimate = "despejado" | "solar" | "bruma" | "aurora";

export type Direction = "n" | "s" | "e" | "o";

export interface BoardPos {
  x: number;
  y: number;
}

export interface AbilityDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  pulsoCost: number;
  minRange: number;
  maxRange: number;
  cooldown: number;
  targetKind: "enemy" | "ally" | "any_unit" | "empty_tile" | "any_tile";
  pattern: "manhattan" | "line_or_diag";
  aoeRadius?: number;
  aoeShape?: "single" | "cross";
}

export interface PassiveDefinition {
  id: string;
  name: string;
  description: string;
}

export interface SignDefinition {
  id: SignId;
  name: string;
  glyph: string;
  element: ElementId;
  role: string;
  accent: string;
  accentSoft: string;
  glow: string;
  maxHp: number;
  maxPulso: number;
  basePulsoRegen: number;
  maxDeriva: number;
  passive: PassiveDefinition;
  abilities: [AbilityDefinition, AbilityDefinition];
}

export interface UnitStatus {
  /** Marca solar de Leo: amplifica daño recibido y da +1 pulso al primer atacante. */
  focusTurns: number;
  /** Curación retardada de Piscis: detona al inicio del turno o al recibir golpe sobre marea. */
  refluxTurns: number;
  refluxAmount: number;
  /** Bonus temporal de Géminis: siguiente movimiento cuesta 0 de deriva. */
  freeStepReady: boolean;
  /** Reducción de deriva temporal por entrar en marea hostil. */
  derivaPenalty: number;
}

export interface UnitState {
  id: string;
  sign: SignId;
  name: string;
  team: TeamId;
  isDecoy: boolean;
  ownerId?: string;
  pos: BoardPos;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  /** Recurso Trama Astral: acción y prioridad de turno. */
  pulso: number;
  maxPulso: number;
  /** Recurso Trama Astral: movimiento con inercia direccional. */
  deriva: number;
  maxDeriva: number;
  /** Recurso Trama Astral: carga resonante canalizada por la unidad. */
  tension: number;
  maxTension: number;
  inertiaDir: Direction | null;
  inertiaSteps: number;
  /** Cooldowns por id de habilidad (turnos propios restantes). */
  cooldowns: Record<string, number>;
  /** Turnos restantes si es un Eco/Señuelo. */
  lifespanTurns?: number;
  status: UnitStatus;
  alive: boolean;
  /** Etiqueta de último espectador que apoyó a esta unidad. */
  featuredSupporter?: string;
  /** Marca si la unidad ya usó su ataque básico (0 pulso) en este turno. */
  basicAttackUsed?: boolean;
  /** Marca de animación determinista (timestamp lógico / seq). */
  lastHitSeq?: number;
  lastHealSeq?: number;
}

export type TileEffectKind = "tension" | "cover" | "tide" | "focus_node";

export interface TileEffect {
  id: string;
  kind: TileEffectKind;
  pos: BoardPos;
  /** Nivel de intensidad (para tension: 1..3). */
  intensity: number;
  /** Turnos globales restantes; undefined o <= 0 para persistente. */
  turnsLeft: number;
  /** Equipo beneficiado (para marea / cobertura). */
  team?: TeamId;
  sourceUnitId?: string;
  sourceSign?: SignId;
  label?: string;
}

export type GiftKind = "rosa" | "corazon" | "galaxia";

export type LiveCommandKind =
  | "vote_sign"
  | "climate_pulse"
  | "board_resonance"
  | "cheer";

export interface LiveEvent {
  id: string;
  type: "chat_command" | "gift" | "system";
  sender: string;
  /** Comando original ("!leo", "!geminis", etc.) o etiqueta del regalo. */
  raw: string;
  command?: LiveCommandKind;
  sign?: SignId;
  gift?: GiftKind;
  climate?: BoardClimate;
  message: string;
  timestamp: number;
}

export interface LiveVisualBanner {
  id: string;
  title: string;
  subtitle: string;
  sender: string;
  accent: string;
  kind: "gift" | "chat" | "climate" | "resonance";
  seq: number;
}

export interface CombatLogEntry {
  seq: number;
  turn: number;
  message: string;
  tone: "neutral" | "damage" | "heal" | "shield" | "astral" | "live" | "ko";
  pos?: BoardPos;
  sign?: SignId;
}

export type ActionLogKind = "ability" | "move" | "turn" | "live" | "system" | "ko";

export interface TurnActionDetail {
  label: string;
  tone: CombatLogEntry["tone"];
}

export interface TurnActionLog {
  id: string;
  seq: number;
  turn: number;
  round: number;
  kind: ActionLogKind;
  actorName?: string;
  actorSign?: SignId;
  actorTeam?: TeamId;
  title: string;
  /** Resumen en 1 línea para vista Detallado. */
  summary: string;
  /** Frase corta y ágil para lectura rápida en stream (Narrador Live). */
  narratorSummary: string;
  /** Desglose secundario compacto de efectos atómicos de la misma jugada. */
  details: TurnActionDetail[];
  tone: CombatLogEntry["tone"];
}

export interface VisualFxEvent {
  seq: number;
  kind: "damage" | "heal" | "shield" | "push" | "swap" | "tide" | "cover" | "decoy" | "resonance" | "focus" | "gift";
  pos: BoardPos;
  fromPos?: BoardPos;
  value?: string;
  color: string;
}

export interface MatchState {
  id: string;
  seed: number;
  rngState: number;
  boardSize: number;
  mode: GameMode;
  phase: "active" | "finished";
  turnNumber: number;
  roundNumber: number;
  turnOrder: string[];
  activeUnitIndex: number;
  activeUnitId: string;
  winnerTeam: TeamId | null;
  winnerUnitId: string | null;
  climate: BoardClimate;
  climateTurnsLeft: number;
  /** Tensión global acumulada en la Trama Astral (0..100). */
  astralWeave: number;
  units: UnitState[];
  tiles: TileEffect[];
  /** Apoyo acumulado por signo desde el chat (solo visual/resonancia simétrica). */
  signVotes: Record<SignId, number>;
  recentSupporters: Record<SignId, string>;
  eventQueue: LiveEvent[];
  activeBanner: LiveVisualBanner | null;
  log: CombatLogEntry[];
  actionLog: TurnActionLog[];
  fx: VisualFxEvent[];
  seq: number;
}

export type GameAction =
  | { type: "move"; unitId: string; to: BoardPos }
  | { type: "attack"; unitId: string; target: BoardPos }
  | { type: "ability"; unitId: string; abilityIndex: 0 | 1; target: BoardPos }
  | { type: "end_turn"; unitId: string }
  | { type: "live_event"; event: LiveEvent }
  | { type: "reset"; mode?: GameMode; seed?: number };

export interface ActionPreview {
  valid: boolean;
  reason?: string;
  pulsoCost: number;
  affectedTiles: BoardPos[];
  pushPreview?: { unitId: string; from: BoardPos; to: BoardPos; collision: boolean };
  swapPreview?: { unitId: string; targetId: string };
  estimatedDamage?: number;
  estimatedHeal?: number;
  estimatedShield?: number;
  resonanceBonus?: boolean;
}

export interface EngineResult {
  state: MatchState;
  ok: boolean;
  error?: string;
}
