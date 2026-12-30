"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw, Sparkles, Trophy } from "lucide-react";
import {
  ESCOBA_SUIT_META,
  calculateEscobaRoundScores,
  chooseBotEscobaMove,
  createEscobaDeck,
  findCapturesForCard,
  shuffleEscobaDeck,
  type EscobaCard,
} from "@/src/lib/escoba-zodia";

interface TabEscobaZodiaProps {
  onBack: () => void;
}

function CardTile({
  card,
  selected,
  highlighted,
  onClick,
  disabled,
  compact,
}: {
  card: EscobaCard;
  selected?: boolean;
  highlighted?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const meta = ESCOBA_SUIT_META[card.suit];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex flex-col items-center justify-between rounded-2xl border-2 p-2 text-center transition ${
        compact ? "h-20 w-14 sm:h-24 sm:w-16" : "h-24 w-16 sm:h-28 sm:w-20"
      } ${meta.borderClass} ${
        selected
          ? "-translate-y-2 border-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.45)]"
          : highlighted
            ? "border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.4)]"
            : "hover:border-white/50"
      } ${disabled ? "opacity-60" : "active:scale-95"}`}
    >
      <span className={`self-start font-mono text-[10px] font-black ${meta.colorClass}`}>
        {card.value}
      </span>
      <span className="text-xl sm:text-2xl">{meta.symbol}</span>
      <span className="text-[10px] font-bold text-white">{card.label}</span>
    </button>
  );
}

export function TabEscobaZodia({ onBack }: TabEscobaZodiaProps) {
  const [deck, setDeck] = useState<EscobaCard[]>([]);
  const [table, setTable] = useState<EscobaCard[]>([]);
  const [playerHand, setPlayerHand] = useState<EscobaCard[]>([]);
  const [botHand, setBotHand] = useState<EscobaCard[]>([]);
  const [playerPile, setPlayerPile] = useState<EscobaCard[]>([]);
  const [botPile, setBotPile] = useState<EscobaCard[]>([]);
  const [playerEscobas, setPlayerEscobas] = useState(0);
  const [botEscobas, setBotEscobas] = useState(0);
  const [turn, setTurn] = useState<"player" | "bot">("player");
  const [lastCapturer, setLastCapturer] = useState<"player" | "bot">("player");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [pendingCombos, setPendingCombos] = useState<EscobaCard[][]>([]);
  const [phase, setPhase] = useState<"playing" | "finished">("playing");
  const [banner, setBanner] = useState("Elige una carta para sumar 15 con la mesa.");
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startNewHand = () => {
    if (botTimerRef.current) clearTimeout(botTimerRef.current);
    const shuffled = shuffleEscobaDeck(createEscobaDeck());
    setPlayerHand(shuffled.slice(0, 3));
    setBotHand(shuffled.slice(3, 6));
    setTable(shuffled.slice(6, 10));
    setDeck(shuffled.slice(10));
    setPlayerPile([]);
    setBotPile([]);
    setPlayerEscobas(0);
    setBotEscobas(0);
    setLastCapturer("player");
    setSelectedCardId(null);
    setPendingCombos([]);
    setTurn("player");
    setPhase("playing");
    setBanner("Mano repartida. Combina tu carta con la mesa para sumar 15.");
  };

  useEffect(() => {
    startNewHand();
    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
    };
  }, []);

  const finishIfEmptyOrDeal = (
    nextDeck: EscobaCard[],
    nextTable: EscobaCard[],
    nextPHand: EscobaCard[],
    nextBHand: EscobaCard[],
    nextPPile: EscobaCard[],
    nextBPile: EscobaCard[],
    nextLastCapturer: "player" | "bot",
    nextTurn: "player" | "bot"
  ) => {
    if (nextPHand.length === 0 && nextBHand.length === 0) {
      if (nextDeck.length >= 6) {
        setPlayerHand(nextDeck.slice(0, 3));
        setBotHand(nextDeck.slice(3, 6));
        setDeck(nextDeck.slice(6));
        setTable(nextTable);
        setPlayerPile(nextPPile);
        setBotPile(nextBPile);
        setTurn(nextTurn);
        setBanner("Nuevas 3 cartas repartidas.");
        return;
      }
      // Fin de mano: cartas restantes en la mesa van al último en capturar
      if (nextTable.length > 0) {
        if (nextLastCapturer === "player") {
          setPlayerPile([...nextPPile, ...nextTable]);
        } else {
          setBotPile([...nextBPile, ...nextTable]);
        }
        setTable([]);
      } else {
        setPlayerPile(nextPPile);
        setBotPile(nextBPile);
      }
      setPhase("finished");
      setBanner("¡Ronda finalizada! Revisa el desglose astral.");
      return;
    }
    setPlayerHand(nextPHand);
    setBotHand(nextBHand);
    setTable(nextTable);
    setPlayerPile(nextPPile);
    setBotPile(nextBPile);
    setTurn(nextTurn);
  };

  const playPlayerCard = (card: EscobaCard, chosenCombo: EscobaCard[] | null) => {
    const nextPHand = playerHand.filter((c) => c.id !== card.id);
    let nextTable = [...table];
    let nextPPile = [...playerPile];
    let nextCapturer = lastCapturer;

    if (chosenCombo) {
      const capturedIds = new Set(chosenCombo.map((c) => c.id));
      nextTable = table.filter((c) => !capturedIds.has(c.id));
      nextPPile = [...playerPile, card, ...chosenCombo];
      nextCapturer = "player";
      setLastCapturer("player");
      if (nextTable.length === 0) {
        setPlayerEscobas((e) => e + 1);
        setBanner(`¡ESCOBA ASTRAL! Limpiaste la mesa con ${card.label} de ${card.suit}.`);
      } else {
        setBanner(`¡Captura de 15! Ganaste ${chosenCombo.length + 1} cartas.`);
      }
    } else {
      nextTable = [...table, card];
      setBanner(`Dejaste ${card.label} de ${card.suit} sobre la mesa.`);
    }

    setSelectedCardId(null);
    setPendingCombos([]);
    finishIfEmptyOrDeal(deck, nextTable, nextPHand, botHand, nextPPile, botPile, nextCapturer, "bot");
  };

  const handleTapPlayerCard = (card: EscobaCard) => {
    if (phase !== "playing" || turn !== "player") return;
    const combos = findCapturesForCard(card, table);
    if (combos.length === 0) {
      playPlayerCard(card, null);
    } else if (combos.length === 1) {
      playPlayerCard(card, combos[0]);
    } else {
      setSelectedCardId(card.id);
      setPendingCombos(combos);
      setBanner("Tienes varias combinaciones de 15. Elige cuál capturar.");
    }
  };

  // Turno automático del Oráculo Bot
  useEffect(() => {
    if (phase !== "playing" || turn !== "bot" || botHand.length === 0) return;
    botTimerRef.current = setTimeout(() => {
      const move = chooseBotEscobaMove(botHand, table);
      const nextBHand = botHand.filter((c) => c.id !== move.card.id);
      let nextTable = [...table];
      let nextBPile = [...botPile];
      let nextCapturer = lastCapturer;

      if (move.capture) {
        const capIds = new Set(move.capture.map((c) => c.id));
        nextTable = table.filter((c) => !capIds.has(c.id));
        nextBPile = [...botPile, move.card, ...move.capture];
        nextCapturer = "bot";
        setLastCapturer("bot");
        if (move.isEscoba) {
          setBotEscobas((e) => e + 1);
          setBanner(`El Oráculo hizo ESCOBA con ${move.card.label} de ${move.card.suit}.`);
        } else {
          setBanner(`El Oráculo sumó 15 y capturó ${move.capture.length + 1} cartas.`);
        }
      } else {
        nextTable = [...table, move.card];
        setBanner(`El Oráculo soltó ${move.card.label} de ${move.card.suit} en la mesa.`);
      }

      finishIfEmptyOrDeal(
        deck,
        nextTable,
        playerHand,
        nextBHand,
        playerPile,
        nextBPile,
        nextCapturer,
        "player"
      );
    }, 650);

    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn, botHand.length, table.length, deck.length]);

  const scores = calculateEscobaRoundScores(playerPile, playerEscobas, botPile, botEscobas);
  const selectedCard = playerHand.find((c) => c.id === selectedCardId) || null;

  return (
    <div className="space-y-4 px-3 pb-24 text-slate-100 animate-fadeIn">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-white hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a Juegos
        </button>
        <button
          type="button"
          onClick={startNewHand}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-bold text-amber-200"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Nueva mano
        </button>
      </div>

      {/* Marcador compacto */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-2xl border border-cyan-400/30 bg-[#081729] p-2.5">
          <div className="text-[10px] font-bold uppercase text-cyan-300">Tú</div>
          <div className="font-mono text-sm font-black text-white">
            {playerPile.length} cartas · {playerEscobas}🧹
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0a1020] p-2.5">
          <div className="text-[10px] font-bold uppercase text-slate-400">Mazo</div>
          <div className="font-mono text-sm font-black text-amber-300">{deck.length}</div>
        </div>
        <div className="rounded-2xl border border-purple-400/30 bg-[#180d29] p-2.5">
          <div className="text-[10px] font-bold uppercase text-purple-300">Oráculo Bot</div>
          <div className="font-mono text-sm font-black text-white">
            {botPile.length} cartas · {botEscobas}🧹
          </div>
        </div>
      </div>

      {/* Banner de estado */}
      <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-center text-xs font-semibold text-amber-100">
        {banner}
      </div>

      {phase === "playing" ? (
        <>
          {/* Mesa */}
          <div className="glass-panel min-h-[150px] space-y-2.5 rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#06221c] via-[#071522] to-[#0a1020] p-4">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              <span>Mesa Astral (Suma 15)</span>
              <span className="font-mono text-slate-300">
                Oráculo: {botHand.length} cartas en mano
              </span>
            </div>

            {table.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">Mesa vacía — ¡juega una carta!</p>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                {table.map((card) => (
                  <CardTile key={card.id} card={card} compact disabled />
                ))}
              </div>
            )}
          </div>

          {/* Selector de combinaciones múltiples */}
          {selectedCard && pendingCombos.length > 1 && (
            <div className="space-y-2 rounded-2xl border border-cyan-400/40 bg-cyan-950/40 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-cyan-200">
                <span>
                  Elige qué capturar con {selectedCard.label} de {selectedCard.suit}:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId(null);
                    setPendingCombos([]);
                  }}
                  className="text-[11px] text-slate-300 underline"
                >
                  Cancelar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {pendingCombos.map((combo, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => playPlayerCard(selectedCard, combo)}
                    className="min-h-[38px] rounded-xl border border-cyan-300/60 bg-cyan-500/20 px-3 text-xs font-bold text-white hover:bg-cyan-500/35"
                  >
                    {combo.map((c) => `${c.value}${ESCOBA_SUIT_META[c.suit].symbol}`).join(" + ")}
                    {combo.length === table.length ? " (¡ESCOBA!)" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Mano del jugador */}
          <div className="glass-panel space-y-2.5 rounded-3xl border border-white/15 bg-[#071122]/90 p-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-cyan-200">
                {turn === "player" ? "Tu turno · Toca una carta" : "Turno del Oráculo…"}
              </span>
              <span className="text-[10px] text-slate-400">
                Borde dorado = captura disponible
              </span>
            </div>
            <div className="flex justify-center gap-3">
              {playerHand.map((card) => {
                const canCapture = findCapturesForCard(card, table).length > 0;
                return (
                  <CardTile
                    key={card.id}
                    card={card}
                    selected={selectedCardId === card.id}
                    highlighted={turn === "player" && canCapture}
                    disabled={turn !== "player"}
                    onClick={() => handleTapPlayerCard(card)}
                  />
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* Resultados de la mano */
        <div className="glass-panel space-y-4 rounded-3xl border border-amber-400/40 bg-gradient-to-br from-[#231908] via-[#0c1426] to-[#1a0d2e] p-5 text-center">
          <Trophy className="mx-auto h-9 w-9 text-amber-300" />
          <h3 className="mystic-font text-2xl font-bold text-white">
            {scores.player.totalPoints > scores.bot.totalPoints
              ? "¡Victoria Astral!"
              : scores.player.totalPoints < scores.bot.totalPoints
                ? "Gana el Oráculo"
                : "¡Empate Cósmico!"}
          </h3>

          <div className="grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
            <div className="rounded-2xl border border-cyan-400/35 bg-cyan-950/30 p-3.5 text-xs">
              <div className="flex items-center justify-between font-black text-cyan-200">
                <span>Tú</span>
                <span className="font-mono text-base text-white">
                  {scores.player.totalPoints} pts
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                {scores.player.cards} cartas · {scores.player.fuego} Soles · {scores.player.sevens} sietes
              </p>
              <ul className="mt-1.5 space-y-0.5 text-[11px] text-emerald-300">
                {scores.player.breakdown.map((b) => (
                  <li key={b}>• {b}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-purple-400/35 bg-purple-950/30 p-3.5 text-xs">
              <div className="flex items-center justify-between font-black text-purple-200">
                <span>Oráculo Bot</span>
                <span className="font-mono text-base text-white">
                  {scores.bot.totalPoints} pts
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                {scores.bot.cards} cartas · {scores.bot.fuego} Soles · {scores.bot.sevens} sietes
              </p>
              <ul className="mt-1.5 space-y-0.5 text-[11px] text-amber-200">
                {scores.bot.breakdown.map((b) => (
                  <li key={b}>• {b}</li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={startNewHand}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 text-sm font-black uppercase tracking-wider text-black"
          >
            <Sparkles className="h-4 w-4" /> Repartir Nueva Mano
          </button>
        </div>
      )}
    </div>
  );
}
