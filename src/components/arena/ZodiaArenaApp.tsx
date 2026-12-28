"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Sparkles, Trophy } from "lucide-react";
import type { BoardPos, GameMode, MatchState } from "@/src/types/game";
import {
  applyAction,
  areEnemies,
  createInitialMatch,
  getAbilityTargets,
  getActiveUnit,
  getAvailableMoves,
  getBasicAttackTargets,
  getUnitAt,
  previewAbility,
  previewBasicAttack,
} from "@/src/game/engine";
import { chooseAiAction } from "@/src/game/ai";
import { SIGNS } from "@/src/game/signs";
import {
  createGiftEvent,
  createLiveBridge,
  parseChatCommand,
  type LiveBridgeAdapter,
  type LiveBridgeSnapshot,
} from "@/src/lib/live-bridge";
import { ArenaCanvas, type InteractionMode } from "./ArenaCanvas";
import { MatchHud } from "./MatchHud";
import { UnitActionBar } from "./UnitActionBar";
import { LiveOverlayPanel } from "./LiveOverlayPanel";
import { ArenaHelpModal } from "./ArenaHelpModal";
import { playArenaSfx } from "@/src/game/arena-sfx";

export function ZodiaArenaApp({
  embedded = false,
  playerName,
}: {
  embedded?: boolean;
  playerName?: string;
} = {}) {
  const [match, setMatch] = useState<MatchState>(() => createInitialMatch({ mode: "duo" }));
  const [mode, setMode] = useState<InteractionMode>("move");
  const [hoveredTile, setHoveredTile] = useState<BoardPos | null>(null);
  const [livePanelOpen, setLivePanelOpen] = useState<boolean>(!embedded);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [autoSpeed, setAutoSpeed] = useState<1 | 2 | 3>(1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [turnTimerEnabled, setTurnTimerEnabled] = useState<boolean>(false);
  const [turnTimerDuration, setTurnTimerDuration] = useState<15 | 30 | 45 | 60>(30);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const soundEnabledRef = useRef<boolean>(true);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [scores, setScores] = useState<{ solaris: number; astral: number }>({
    solaris: 0,
    astral: 0,
  });
  const [restartCountdown, setRestartCountdown] = useState<number | null>(null);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [toastSeqVisible, setToastSeqVisible] = useState<number>(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const scoredMatchIdRef = useRef<string | null>(null);

  const bridgeRef = useRef<LiveBridgeAdapter | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<LiveBridgeSnapshot>({
    mode: "mock",
    status: "connected",
    endpoint: "local://mock-queue",
    receivedCount: 0,
    dedupedCount: 0,
    queuedCount: 0,
    droppedCount: 0,
    reconnectAttempt: 0,
  });

  // Read optional URL params for OBS Browser Source (?obs=1, ?transparent=1, ?mode=ffa)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("obs") === "1" || params.get("hud") === "0") {
      setLivePanelOpen(false);
    }
    if (params.get("transparent") === "1" || params.get("chroma") === "1") {
      setTransparentBg(true);
    }
    if (params.get("mode") === "ffa") {
      setMatch(createInitialMatch({ mode: "ffa" }));
    }
  }, []);

  useEffect(() => {
    if (embedded) return;
    document.body.classList.toggle("obs-transparent", transparentBg);
    return () => {
      document.body.classList.remove("obs-transparent");
    };
  }, [transparentBg, embedded]);

  // Connect decoupled Live Bridge once on client mount
  useEffect(() => {
    const bridge = createLiveBridge();
    bridgeRef.current = bridge;

    const unsub = bridge.onEvent((event) => {
      setMatch((prev) => applyAction(prev, { type: "live_event", event }).state);
      setBridgeStatus(bridge.getStatus());
      playArenaSfx("live", soundEnabledRef.current);
    });

    bridge.connect().then(() => {
      setBridgeStatus(bridge.getStatus());
    });

    return () => {
      unsub();
      bridge.disconnect();
    };
  }, []);

  // Auto-hide Live banner toast after 3.4s
  useEffect(() => {
    if (!match.activeBanner) return;
    const seq = match.activeBanner.seq;
    setToastSeqVisible(seq);
    const timer = window.setTimeout(() => {
      setToastSeqVisible((curr) => (curr === seq ? 0 : curr));
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [match.activeBanner]);

  // Transient error/action hint
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const activeUnit = useMemo(() => getActiveUnit(match), [match]);

  const reachableMoves = useMemo(() => {
    if (!activeUnit || mode !== "move") return [];
    return getAvailableMoves(match, activeUnit.id);
  }, [match, activeUnit, mode]);

  const abilityTargets = useMemo(() => {
    if (!activeUnit || mode === "move") return [];
    if (mode === "attack") return getBasicAttackTargets(match, activeUnit.id);
    const idx: 0 | 1 = mode === "ability-0" ? 0 : 1;
    return getAbilityTargets(match, activeUnit.id, idx);
  }, [match, activeUnit, mode]);

  const selectedPreview = useMemo(() => {
    if (!activeUnit || !hoveredTile || mode === "move") return null;
    if (mode === "attack") return previewBasicAttack(match, activeUnit.id, hoveredTile);
    const idx: 0 | 1 = mode === "ability-0" ? 0 : 1;
    return previewAbility(match, activeUnit.id, idx, hoveredTile);
  }, [match, activeUnit, hoveredTile, mode]);

  const handleReset = useCallback((nextMode?: GameMode) => {
    setMatch((prev) =>
      applyAction(prev, {
        type: "reset",
        mode: nextMode ?? prev.mode,
        seed: prev.seed + 1,
      }).state
    );
    setMode("move");
    setHoveredTile(null);
  }, []);

  const handleEndTurn = useCallback(() => {
    setMatch((prev) => {
      const result = applyAction(prev, { type: "end_turn", unitId: prev.activeUnitId });
      if (result.ok) playArenaSfx("turn", soundEnabled);
      return result.ok ? result.state : prev;
    });
    setMode("move");
    setHoveredTile(null);
  }, [soundEnabled]);

  const handleSelectMode = useCallback((nextMode: InteractionMode) => {
    setMode((curr) => (curr === nextMode && nextMode !== "move" ? "move" : nextMode));
  }, []);

  const handleSelectTile = useCallback(
    (pos: BoardPos) => {
      if (match.phase !== "active" || !activeUnit) return;

      const playResultSfx = (prevFxLen: number, nextState: MatchState) => {
        const latestFx = nextState.fx.slice(prevFxLen);
        const topLog = nextState.actionLog[0];
        if (nextState.phase === "finished") {
          playArenaSfx("victory", soundEnabled);
        } else if (topLog?.tone === "ko") {
          playArenaSfx("ko", soundEnabled);
        } else if (latestFx.some((f) => f.kind === "resonance" || f.kind === "decoy")) {
          playArenaSfx("heavy", soundEnabled);
        } else if (latestFx.some((f) => f.kind === "damage")) {
          playArenaSfx("hit", soundEnabled);
        } else if (latestFx.some((f) => f.kind === "heal")) {
          playArenaSfx("heal", soundEnabled);
        } else if (latestFx.some((f) => f.kind === "shield" || f.kind === "cover")) {
          playArenaSfx("shield", soundEnabled);
        } else {
          playArenaSfx("cast", soundEnabled);
        }
      };

      if (mode === "move") {
        // Clic inteligente: si tocas un enemigo directamente, ejecuta Ataque Básico si está en rango.
        const occupant = getUnitAt(match, pos);
        if (occupant && areEnemies(activeUnit, occupant)) {
          const attackTargets = getBasicAttackTargets(match, activeUnit.id);
          if (attackTargets.some((t) => t.x === pos.x && t.y === pos.y)) {
            const res = applyAction(match, { type: "attack", unitId: activeUnit.id, target: pos });
            if (res.ok) {
              playResultSfx(match.fx.length, res.state);
              setMatch(res.state);
              return;
            }
          } else {
            setFeedback(
              activeUnit.basicAttackUsed
                ? "Ya usaste tu ataque básico en este turno."
                : "Enemigo fuera de alcance para ataque básico."
            );
            return;
          }
        }

        const res = applyAction(match, { type: "move", unitId: activeUnit.id, to: pos });
        if (res.ok) {
          setMatch(res.state);
          playArenaSfx("move", soundEnabled);
        } else if (res.error) {
          setFeedback(res.error);
        }
        return;
      }

      if (mode === "attack") {
        const res = applyAction(match, { type: "attack", unitId: activeUnit.id, target: pos });
        if (res.ok) {
          playResultSfx(match.fx.length, res.state);
          setMatch(res.state);
          setMode("move");
        } else if (res.error) {
          setFeedback(res.error);
        }
        return;
      }

      const idx: 0 | 1 = mode === "ability-0" ? 0 : 1;
      const res = applyAction(match, {
        type: "ability",
        unitId: activeUnit.id,
        abilityIndex: idx,
        target: pos,
      });
      if (res.ok) {
        playResultSfx(match.fx.length, res.state);
        setMatch(res.state);
        setMode("move");
      } else if (res.error) {
        setFeedback(res.error);
      }
    },
    [match, activeUnit, mode, soundEnabled]
  );

  const handleSimulateCommand = useCallback((raw: string, sender: string) => {
    const parsed = parseChatCommand(raw, sender);
    if (!parsed) {
      setFeedback("Comando no reconocido. Usa !leo, !capricornio, !geminis, !piscis o !clima solar.");
      return;
    }
    bridgeRef.current?.emitMock(parsed);
  }, []);

  const handleSimulateGift = useCallback((gift: "rosa" | "corazon" | "galaxia", sender: string) => {
    const ev = createGiftEvent(gift, sender);
    if (ev) {
      bridgeRef.current?.emitMock(ev);
    }
  }, []);

  // Record session win score & trigger victory fanfare once per finished match
  useEffect(() => {
    if (match.phase !== "finished" || scoredMatchIdRef.current === match.id) return;
    scoredMatchIdRef.current = match.id;
    playArenaSfx("victory", soundEnabled);
    if (match.mode === "duo" && (match.winnerTeam === "solaris" || match.winnerTeam === "astral")) {
      const winner = match.winnerTeam;
      setScores((prev) => ({ ...prev, [winner]: prev[winner] + 1 }));
    }
  }, [match.phase, match.id, match.mode, match.winnerTeam, soundEnabled]);

  // Auto-restart after 5s when Auto-Batalla is enabled (ideal for continuous TikTok Live streams)
  useEffect(() => {
    if (!autoPlay || match.phase !== "finished") {
      setRestartCountdown(null);
      return;
    }
    setRestartCountdown(5);
    const interval = window.setInterval(() => {
      setRestartCountdown((curr) => {
        if (curr === null) return null;
        if (curr <= 1) {
          window.clearInterval(interval);
          handleReset();
          return null;
        }
        return curr - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [autoPlay, match.phase, handleReset]);

  // Optional Turn Timer (resets on every turn change, pauses when Help modal is open)
  useEffect(() => {
    if (!turnTimerEnabled || match.phase !== "active" || autoPlay) {
      setTurnSecondsLeft(null);
      return;
    }
    setTurnSecondsLeft(turnTimerDuration);
  }, [turnTimerEnabled, turnTimerDuration, match.turnNumber, match.id, match.phase, autoPlay]);

  useEffect(() => {
    if (!turnTimerEnabled || match.phase !== "active" || autoPlay || helpOpen) return;
    const interval = window.setInterval(() => {
      setTurnSecondsLeft((curr) => {
        if (curr === null) return turnTimerDuration;
        if (curr === 6) {
          playArenaSfx("turn", soundEnabledRef.current);
        }
        if (curr <= 1) {
          handleEndTurn();
          return turnTimerDuration;
        }
        return curr - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [turnTimerEnabled, turnTimerDuration, match.phase, autoPlay, helpOpen, handleEndTurn]);

  // Optional deterministic Auto-Batalla loop for hands-free TikTok Live streams
  useEffect(() => {
    if (!autoPlay || match.phase !== "active") return;
    const delayMs = autoSpeed === 3 ? 300 : autoSpeed === 2 ? 550 : 950;
    const timer = window.setTimeout(() => {
      setMatch((prev) => {
        const action = chooseAiAction(prev);
        if (!action) return prev;
        return applyAction(prev, action).state;
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [autoPlay, autoSpeed, match]);

  // Keyboard shortcuts (ignored when typing inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      const key = e.key.toLowerCase();
      if (key === "h") {
        setLivePanelOpen((v) => !v);
      } else if (key === "m") {
        setMode("move");
      } else if (key === "a") {
        handleSelectMode("attack");
      } else if (key === "1") {
        handleSelectMode("ability-0");
      } else if (key === "2") {
        handleSelectMode("ability-1");
      } else if (key === "e" || key === " ") {
        e.preventDefault();
        handleEndTurn();
      } else if (key === "r") {
        handleReset();
      } else if (key === "escape") {
        setMode("move");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleEndTurn, handleReset, handleSelectMode]);

  const winnerLabel = useMemo(() => {
    if (match.phase !== "finished") return null;
    if (match.winnerUnitId) {
      const u = match.units.find((x) => x.id === match.winnerUnitId);
      return u ? `${SIGNS[u.sign].glyph} ${u.name}` : "Ganador";
    }
    if (match.winnerTeam === "solaris") return "Orden Solar (Leo + Piscis)";
    if (match.winnerTeam === "astral") return "Eje Astral (Capricornio + Géminis)";
    return "Empate Astral";
  }, [match]);

  return (
    <main
      className={`relative flex w-full flex-col gap-2.5 p-2.5 sm:p-3 ${
        embedded
          ? "min-h-full lg:h-full lg:overflow-hidden"
          : "min-h-screen lg:h-screen lg:overflow-hidden"
      } ${transparentBg ? "bg-transparent" : "astral-bg"}`}
    >
      {/* Top minimal HUD */}
      <MatchHud
        state={match}
        livePanelOpen={livePanelOpen}
        autoPlay={autoPlay}
        autoSpeed={autoSpeed}
        soundEnabled={soundEnabled}
        turnTimerEnabled={turnTimerEnabled}
        turnTimerDuration={turnTimerDuration}
        transparentBg={transparentBg}
        scores={scores}
        onToggleLivePanel={() => setLivePanelOpen((v) => !v)}
        onToggleAutoPlay={() => setAutoPlay((v) => !v)}
        onCycleAutoSpeed={() => setAutoSpeed((s) => (s === 1 ? 2 : s === 2 ? 3 : 1))}
        onToggleTurnTimer={() => setTurnTimerEnabled((v) => !v)}
        onCycleTurnTimerDuration={() =>
          setTurnTimerDuration((d) => (d === 15 ? 30 : d === 30 ? 45 : d === 45 ? 60 : 15))
        }
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onOpenHelp={() => setHelpOpen(true)}
        onToggleTransparent={() => setTransparentBg((v) => !v)}
        onToggleMode={(m) => handleReset(m)}
        onReset={() => handleReset()}
      />

      {/* Main layout: locked to viewport on desktop so sidebar scroll never pushes the board */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 lg:flex-row lg:items-stretch lg:overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
          {/* Interactive 7x7 Isometric Canvas Stage */}
          <div className="relative min-h-[340px] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#060910]/45 lg:min-h-0">
            <ArenaCanvas
              state={match}
              mode={mode}
              reachableMoves={reachableMoves}
              abilityTargets={abilityTargets}
              hoveredTile={hoveredTile}
              selectedPreview={selectedPreview}
              transparentBg={transparentBg}
              onHoverTile={setHoveredTile}
              onSelectTile={handleSelectTile}
            />

            {/* Floating Live Event Banner */}
            {match.activeBanner && match.activeBanner.seq === toastSeqVisible && (
              <div
                className="animate-banner pointer-events-none absolute top-3 left-1/2 z-20 flex max-w-[92%] items-center gap-2.5 rounded-2xl border bg-[#060910]/90 px-4 py-2 shadow-2xl backdrop-blur-md"
                style={{ borderColor: `${match.activeBanner.accent}88` }}
              >
                <Sparkles
                  className="h-4 w-4 shrink-0"
                  style={{ color: match.activeBanner.accent }}
                />
                <div className="min-w-0">
                  <div
                    className="truncate text-xs font-semibold tracking-wide"
                    style={{ color: match.activeBanner.accent }}
                  >
                    {match.activeBanner.title}
                  </div>
                  <div className="truncate text-[10px] text-slate-300">
                    {match.activeBanner.subtitle}
                  </div>
                </div>
              </div>
            )}

            {/* Subtle inline feedback toast */}
            {feedback && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-amber-400/35 bg-[#090d14]/90 px-3 py-1.5 text-[11px] text-amber-200 backdrop-blur">
                {feedback}
              </div>
            )}

            {/* Victory overlay */}
            {match.phase === "finished" && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#05070b]/80 p-4 text-center backdrop-blur-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-400/15 text-cyan-300 shadow-[0_0_30px_rgba(34,211,238,0.25)]">
                  <Trophy className="h-6 w-6" />
                </div>
                <p className="mt-3 text-[11px] font-semibold tracking-[0.2em] text-cyan-300 uppercase">
                  Trama Astral Decidida
                </p>
                <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                  {winnerLabel}
                </h2>
                <p className="mt-1 text-xs text-slate-400 tabular-nums">
                  {match.roundNumber} rondas · {match.turnNumber} turnos
                </p>
                {(() => {
                  const survivor = match.units
                    .filter((u) => u.alive && !u.isDecoy)
                    .sort((a, b) => b.hp + b.shield - (a.hp + a.shield))[0];
                  if (!survivor) return null;
                  return (
                    <div className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-200">
                      MVP:{" "}
                      <strong style={{ color: SIGNS[survivor.sign].accent }}>
                        {SIGNS[survivor.sign].glyph} {survivor.name}
                      </strong>{" "}
                      ({survivor.hp} HP{survivor.shield > 0 ? ` + ${survivor.shield} esc` : ""})
                    </div>
                  );
                })()}
                {restartCountdown !== null && (
                  <p className="mt-2 text-[11px] font-medium text-cyan-300 tabular-nums">
                    Auto-reinicio en {restartCountdown}s...
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => handleReset()}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-400/20 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cyan-400/30"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Nueva Partida
                </button>
              </div>
            )}
          </div>

          {/* Active unit Trama Astral action deck */}
          <UnitActionBar
            state={match}
            activeUnit={activeUnit}
            mode={mode}
            selectedPreview={selectedPreview}
            turnTimerEnabled={turnTimerEnabled}
            turnTimerDuration={turnTimerDuration}
            turnSecondsLeft={turnSecondsLeft}
            onSelectMode={handleSelectMode}
            onEndTurn={handleEndTurn}
          />
        </div>

        {/* Toggleable Live Event Panel (key H for OBS) */}
        {livePanelOpen && (
          <div className="h-[360px] min-h-0 shrink-0 lg:h-full">
            <LiveOverlayPanel
              state={match}
              bridgeStatus={bridgeStatus}
              defaultSender={playerName}
              onSimulateCommand={handleSimulateCommand}
              onSimulateGift={handleSimulateGift}
              onClose={() => setLivePanelOpen(false)}
            />
          </div>
        )}
      </div>

      <ArenaHelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </main>
  );
}
