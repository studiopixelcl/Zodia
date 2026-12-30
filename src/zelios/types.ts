export type ZeliosElement = "Fuego" | "Tierra" | "Aire" | "Agua";

export type ZeliosTeam = "zelios" | "imperio";

export type ZeliosDirection = "n" | "s" | "e" | "o";

export type ZeliosInteractionMode =
  | "move"
  | "attack"
  | "skill-0"
  | "skill-1"
  | "skill-2"
  | "skill-3"
  | "pet"
  | "item";

export interface BoardPos {
  x: number;
  y: number;
}

export interface ZeliosSkill {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  pulsoCost: number;
  minRange: number;
  maxRange: number;
  cooldown: number;
  multiplier: number;
  damageType: "physical" | "magical" | "elemental";
  targetKind: "enemy" | "ally" | "any_tile";
  aoeShape: "single" | "cross";
  /** Estilo Dofus/Wakfu: si false, el ataque/hechizo ignora la Línea de Visión (por defecto true). */
  requiresLoS?: boolean;
  hits?: number;
  critBonus?: number;
  effect?: {
    type:
      | "burn"
      | "poison"
      | "shield"
      | "shield_heal"
      | "heal"
      | "lifesteal"
      | "debuff_def"
      | "slow_atk"
      | "stun"
      | "evasion"
      | "buff_atk"
      | "push"
      | "overcharge";
    turns?: number;
    value?: number;
    dot?: number;
    heal?: number;
    shield?: number;
    ratio?: number;
    chance?: number;
  };
}

export interface ZeliosPetSkill {
  id: string;
  name: string;
  emoji: string;
  description: string;
  targetKind: "enemy" | "ally" | "self";
  element: ZeliosElement;
  power: number;
  aoeShape: "single" | "cross";
  healAmount?: number;
  shieldAmount?: number;
  tensionCost: number;
}

export interface ZeliosUnitStatus {
  /** Marca de sobrecarga / Foco: +25% daño recibido. */
  overloadTurns: number;
  /** Reducción de defensa (-30%). */
  defBreakTurns: number;
  /** Reducción de deriva (-1). */
  slowTurns: number;
  /** Aumento de ataque (+25%). */
  atkBuffTurns: number;
  /** Evasión (50% esquiva del próximo golpe). */
  evasionTurns: number;
  /** Quemadura / Veneno activo por turno. */
  dotTurns: number;
  dotDamage: number;
  dotKind?: "burn" | "poison";
  /** Aturdimiento / interferencia electromagnética (-2 pulso siguiente turno). */
  stunned: boolean;
  /** Paso gratis (0 deriva). */
  freeStepReady: boolean;
}

export interface ZeliosUnit {
  id: string;
  name: string;
  title?: string;
  sign: string;
  glyph: string;
  avatarUrl?: string;
  element: ZeliosElement;
  team: ZeliosTeam;
  isPlayerHero?: boolean;
  isBoss?: boolean;
  isArchitect?: boolean;
  isPillar?: boolean;
  accent: string;
  pos: BoardPos;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  patk: number;
  matk: number;
  pdef: number;
  mdef: number;
  spd: number;
  critRate: number;
  /** Placaje (retiene enemigos adyacentes cuerpo a cuerpo). */
  tackle: number;
  /** Huida (permite zafarse de un enemigo adyacente sin penalización de PM). */
  dodge: number;
  pulso: number;
  maxPulso: number;
  /** Regeneración automática de energía Zodia al iniciar cada turno. */
  zodiaRegen?: number;
  /** Ranuras de hechizo desbloqueadas por nivel (2 → 3 → 4). */
  unlockedSpellSlots?: number;
  /** Último elemento que impactó a la unidad (para disparar reacciones elementales). */
  lastElementHit?: ZeliosElement;
  deriva: number;
  maxDeriva: number;
  tension: number;
  maxTension: number;
  inertiaDir: ZeliosDirection | null;
  inertiaSteps: number;
  basicAttackRange: number;
  basicAttackName: string;
  basicAttackType: "physical" | "magical" | "elemental";
  weaponName?: string;
  basicAttackUsed: boolean;
  skills: ZeliosSkill[];
  cooldowns: Record<string, number>;
  petSkill?: ZeliosPetSkill | null;
  petUsedThisBattle?: boolean;
  status: ZeliosUnitStatus;
  alive: boolean;
  lastHitSeq?: number;
  lastHealSeq?: number;
}

export type ZeliosTileKind = "zodia_pure" | "zodia_corrupt" | "cover" | "tide";

export interface ZeliosTileEffect {
  id: string;
  kind: ZeliosTileKind;
  pos: BoardPos;
  intensity: number; // 1..3 for zodia_pure
  turnsLeft: number; // <=0 or undefined -> persistent until purified
  persistent?: boolean;
  team?: ZeliosTeam;
  label?: string;
}

export interface ZeliosFx {
  seq: number;
  kind: "damage" | "crit" | "heal" | "shield" | "push" | "resonance" | "reaction" | "dot" | "pet" | "item" | "ko" | "tackle";
  pos: BoardPos;
  fromPos?: BoardPos;
  element?: ZeliosElement;
  value: string;
  color: string;
}

export interface ZeliosLogEntry {
  seq: number;
  turn: number;
  message: string;
  tone: "neutral" | "damage" | "heal" | "shield" | "astral" | "corrupt" | "ko";
  actor?: string;
}

export interface ZeliosConsumableSlot {
  id: string;
  name: string;
  emoji: string;
  effect: "heal" | "pulso" | "shield" | "purify";
  value: number;
  qty: number;
  desc: string;
}

export interface ZeliosChapter {
  id: string;
  number: number;
  title: string;
  location: string;
  excerpt: string;
  difficulty: "Normal" | "Desafío" | "Jefe" | "Élite";
  recommendedLevel: number;
  accent: string;
  boardSize?: number;
  playerSpawnTiles?: BoardPos[];
  enemies: Array<{
    id: string;
    name: string;
    title: string;
    sign: string;
    glyph: string;
    element: ZeliosElement;
    accent: string;
    isBoss?: boolean;
    isPillar?: boolean;
    pos: BoardPos;
    hp: number;
    patk: number;
    matk: number;
    pdef: number;
    mdef: number;
    spd: number;
    critRate: number;
    range: number;
    skills: ZeliosSkill[];
  }>;
  initialTiles: Array<{
    kind: ZeliosTileKind;
    pos: BoardPos;
    intensity?: number;
    turnsLeft?: number;
    persistent?: boolean;
    label?: string;
  }>;
  rewards: {
    exp: number;
    polvoEstelar: number;
    dropChance: number;
  };
}

export interface ZeliosMatchState {
  id: string;
  chapterId: string;
  chapterTitle: string;
  boardSize: number;
  phase: "setup" | "active" | "victory" | "defeat";
  isSandbox?: boolean;
  controlAllTeams?: boolean;
  playerSpawnTiles: BoardPos[];
  turnNumber: number;
  roundNumber: number;
  turnOrder: string[];
  activeUnitIndex: number;
  activeUnitId: string;
  units: ZeliosUnit[];
  tiles: ZeliosTileEffect[];
  consumables: ZeliosConsumableSlot[];
  itemsUsedCount: number;
  maxItemsPerBattle: number;
  log: ZeliosLogEntry[];
  fx: ZeliosFx[];
  seq: number;
  rewardsClaimed?: boolean;
}

export interface ZeliosPreview {
  valid: boolean;
  reason?: string;
  pulsoCost: number;
  affectedTiles: BoardPos[];
  estimatedDamage?: number;
  estimatedHeal?: number;
  estimatedShield?: number;
  resonanceBonus?: boolean;
  elementalAdvantage?: "super" | "resist" | "neutral";
  tacklePenalty?: number;
}

export type ZeliosAction =
  | { type: "set_spawn"; unitId: string; to: BoardPos }
  | { type: "start_battle" }
  | { type: "move"; unitId: string; to: BoardPos }
  | { type: "attack"; unitId: string; target: BoardPos }
  | { type: "skill"; unitId: string; skillIndex: number; target: BoardPos }
  | { type: "pet"; unitId: string; target: BoardPos }
  | { type: "item"; unitId: string; itemId: string }
  | { type: "end_turn"; unitId: string };
