export type EscobaSuit = "Fuego" | "Agua" | "Tierra" | "Aire";

export interface EscobaCard {
  id: string;
  suit: EscobaSuit;
  /** Valor numérico para sumar 15 (1..10: 8=Acólito, 9=Guardián, 10=Soberano). */
  value: number;
  label: string;
}

export interface EscobaRoundScore {
  cards: number;
  fuego: number;
  sevens: number;
  hasSevenFuego: boolean;
  escobas: number;
  totalPoints: number;
  breakdown: string[];
}

export const ESCOBA_SUIT_META: Record<
  EscobaSuit,
  { symbol: string; title: string; colorClass: string; borderClass: string }
> = {
  Fuego: {
    symbol: "🔥",
    title: "Soles",
    colorClass: "text-amber-300",
    borderClass: "border-amber-400/50 bg-amber-950/35",
  },
  Agua: {
    symbol: "💧",
    title: "Mareas",
    colorClass: "text-sky-300",
    borderClass: "border-sky-400/50 bg-sky-950/35",
  },
  Tierra: {
    symbol: "🌿",
    title: "Cristales",
    colorClass: "text-emerald-300",
    borderClass: "border-emerald-400/50 bg-emerald-950/35",
  },
  Aire: {
    symbol: "💨",
    title: "Plumas",
    colorClass: "text-violet-300",
    borderClass: "border-violet-400/50 bg-violet-950/35",
  },
};

const SUITS: EscobaSuit[] = ["Fuego", "Agua", "Tierra", "Aire"];

function cardLabel(value: number): string {
  if (value === 8) return "Sota";
  if (value === 9) return "Cab.";
  if (value === 10) return "Rey";
  return String(value);
}

export function createEscobaDeck(): EscobaCard[] {
  const deck: EscobaCard[] = [];
  for (const suit of SUITS) {
    for (let value = 1; value <= 10; value++) {
      deck.push({
        id: `${suit}_${value}`,
        suit,
        value,
        label: cardLabel(value),
      });
    }
  }
  return deck;
}

export function shuffleEscobaDeck(
  deck: EscobaCard[],
  rng: () => number = Math.random
): EscobaCard[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Encuentra todos los subconjuntos de cartas en la mesa que junto a `playedCard` suman exactamente 15.
 */
export function findCapturesForCard(
  playedCard: EscobaCard,
  table: EscobaCard[]
): EscobaCard[][] {
  const target = 15 - playedCard.value;
  if (target <= 0) return [];
  const results: EscobaCard[][] = [];

  function backtrack(idx: number, sum: number, picked: EscobaCard[]) {
    if (sum === target && picked.length > 0) {
      results.push([...picked]);
      return;
    }
    if (sum >= target || idx >= table.length) return;
    for (let i = idx; i < table.length; i++) {
      const card = table[i];
      if (sum + card.value <= target) {
        picked.push(card);
        backtrack(i + 1, sum + card.value, picked);
        picked.pop();
      }
    }
  }

  backtrack(0, 0, []);
  return results;
}

export interface EscobaBotMove {
  card: EscobaCard;
  capture: EscobaCard[] | null;
  isEscoba: boolean;
}

/**
 * Elige la mejor jugada para el bot Oráculo:
 * prioriza Escoba > 7 de Fuego > capturar sietes > más cartas de Fuego > mayor cantidad de cartas.
 */
export function chooseBotEscobaMove(
  hand: EscobaCard[],
  table: EscobaCard[]
): EscobaBotMove {
  let bestMove: EscobaBotMove | null = null;
  let bestScore = -1;

  for (const card of hand) {
    const combos = findCapturesForCard(card, table);
    for (const combo of combos) {
      const isEscoba = combo.length === table.length;
      const all = [card, ...combo];
      const hasSevenFuego = all.some((c) => c.suit === "Fuego" && c.value === 7);
      const sevens = all.filter((c) => c.value === 7).length;
      const fuegoCount = all.filter((c) => c.suit === "Fuego").length;
      const score =
        (isEscoba ? 100 : 0) +
        (hasSevenFuego ? 45 : 0) +
        sevens * 14 +
        fuegoCount * 7 +
        all.length * 3;
      if (score > bestScore) {
        bestScore = score;
        bestMove = { card, capture: combo, isEscoba };
      }
    }
  }

  if (bestMove) return bestMove;

  // Sin capturas: descartar la carta más baja y que no sea de Fuego ni 7 si es posible
  const sorted = [...hand].sort((a, b) => {
    const weight = (c: EscobaCard) =>
      (c.suit === "Fuego" && c.value === 7 ? 30 : 0) +
      (c.value === 7 ? 15 : 0) +
      (c.suit === "Fuego" ? 6 : 0) +
      c.value;
    return weight(a) - weight(b);
  });
  return { card: sorted[0], capture: null, isEscoba: false };
}

export function calculateEscobaRoundScores(
  playerPile: EscobaCard[],
  playerEscobas: number,
  botPile: EscobaCard[],
  botEscobas: number
): { player: EscobaRoundScore; bot: EscobaRoundScore } {
  const summarize = (pile: EscobaCard[], escobas: number): EscobaRoundScore => ({
    cards: pile.length,
    fuego: pile.filter((c) => c.suit === "Fuego").length,
    sevens: pile.filter((c) => c.value === 7).length,
    hasSevenFuego: pile.some((c) => c.suit === "Fuego" && c.value === 7),
    escobas,
    totalPoints: escobas,
    breakdown: escobas > 0 ? [`+${escobas} Escoba${escobas > 1 ? "s" : ""}`] : [],
  });

  const player = summarize(playerPile, playerEscobas);
  const bot = summarize(botPile, botEscobas);

  if (player.cards > bot.cards) {
    player.totalPoints += 1;
    player.breakdown.push("+1 Mayoría de cartas");
  } else if (bot.cards > player.cards) {
    bot.totalPoints += 1;
    bot.breakdown.push("+1 Mayoría de cartas");
  }

  if (player.fuego > bot.fuego) {
    player.totalPoints += 1;
    player.breakdown.push("+1 Mayoría de Soles (Fuego)");
  } else if (bot.fuego > player.fuego) {
    bot.totalPoints += 1;
    bot.breakdown.push("+1 Mayoría de Soles (Fuego)");
  }

  if (player.hasSevenFuego) {
    player.totalPoints += 1;
    player.breakdown.push("+1 El 7 de Fuego (Siete Astral)");
  } else if (bot.hasSevenFuego) {
    bot.totalPoints += 1;
    bot.breakdown.push("+1 El 7 de Fuego (Siete Astral)");
  }

  if (player.sevens > bot.sevens) {
    player.totalPoints += 1;
    player.breakdown.push("+1 Mayoría de Sietes");
  } else if (bot.sevens > player.sevens) {
    bot.totalPoints += 1;
    bot.breakdown.push("+1 Mayoría de Sietes");
  }

  return { player, bot };
}
