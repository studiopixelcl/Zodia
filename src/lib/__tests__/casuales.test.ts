import { describe, expect, it } from "vitest";
import {
  buildTriviaChatMessage,
  pickTriviaRound,
  scoreTriviaRound,
} from "../trivia-conectar";
import {
  calculateEscobaRoundScores,
  chooseBotEscobaMove,
  createEscobaDeck,
  findCapturesForCard,
} from "../escoba-zodia";

describe("Bloque 5 · Preguntados Conectar", () => {
  it("genera rondas de 5 preguntas únicas y permite filtrar por categoría", () => {
    const round = pickTriviaRound(5, "all", () => 0.42);
    expect(round.length).toBe(5);
    expect(new Set(round.map((q) => q.id)).size).toBe(5);

    const astroOnly = pickTriviaRound(4, "astrologia", () => 0.1);
    expect(astroOnly.every((q) => q.category === "astrologia")).toBe(true);
  });

  it("puntúa preguntas de conocimiento y sociales y construye mensaje de chat", () => {
    const answers = [
      {
        questionId: "ast_1",
        selectedIndex: 1,
        isCorrect: true,
        prompt: "¿Qué grupo de signos pertenece al elemento Agua?",
        chosenLabel: "Cáncer, Escorpio, Piscis",
      },
      {
        questionId: "rom_1",
        selectedIndex: 0,
        isCorrect: true,
        prompt: "Primer encuentro ideal en un sábado por la tarde:",
        chosenLabel: "Café tranquilo y buena charla",
      },
    ];
    const score = scoreTriviaRound(answers);
    expect(score.quizCorrect).toBe(1);
    expect(score.socialAnswered).toBe(1);
    expect(score.totalScore).toBe(40);

    const msg = buildTriviaChatMessage(answers, "Maverick");
    expect(msg).toContain("40 pts");
    expect(msg).toContain("Café tranquilo y buena charla");
  });
});

describe("Bloque 5 · La Escoba Zodia", () => {
  it("crea una baraja astral única de 40 cartas (4 elementos × 1..10)", () => {
    const deck = createEscobaDeck();
    expect(deck.length).toBe(40);
    expect(new Set(deck.map((c) => c.id)).size).toBe(40);
  });

  it("encuentra combinaciones que suman 15 y detecta Escoba del bot", () => {
    const hand = [{ id: "Fuego_7", suit: "Fuego" as const, value: 7, label: "7" }];
    const table = [
      { id: "Agua_5", suit: "Agua" as const, value: 5, label: "5" },
      { id: "Aire_3", suit: "Aire" as const, value: 3, label: "3" },
    ];
    const combos = findCapturesForCard(hand[0], table);
    expect(combos.length).toBe(1);
    expect(combos[0].reduce((s, c) => s + c.value, 0)).toBe(8);

    const move = chooseBotEscobaMove(hand, table);
    expect(move.isEscoba).toBe(true);
    expect(move.capture?.length).toBe(2);
  });

  it("calcula puntajes clásicos (Escobas, Cartas, Soles, 7 de Fuego y Sietes)", () => {
    const playerPile = [
      { id: "Fuego_7", suit: "Fuego" as const, value: 7, label: "7" },
      { id: "Fuego_3", suit: "Fuego" as const, value: 3, label: "3" },
      { id: "Agua_7", suit: "Agua" as const, value: 7, label: "7" },
    ];
    const botPile = [{ id: "Tierra_2", suit: "Tierra" as const, value: 2, label: "2" }];
    const res = calculateEscobaRoundScores(playerPile, 1, botPile, 0);
    expect(res.player.totalPoints).toBe(5);
    expect(res.bot.totalPoints).toBe(0);
  });
});
