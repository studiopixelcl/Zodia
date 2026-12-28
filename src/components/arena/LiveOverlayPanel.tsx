"use client";

import React, { useState } from "react";
import { Radio, Send, Sparkles, Terminal, X } from "lucide-react";
import type { CombatLogEntry, LiveEvent, MatchState, TurnActionLog } from "@/src/types/game";
import type { LiveBridgeSnapshot } from "@/src/lib/live-bridge";
import { GIFT_META, SIGNS } from "@/src/game/signs";

interface LiveOverlayPanelProps {
  state: MatchState;
  bridgeStatus: LiveBridgeSnapshot;
  defaultSender?: string;
  onSimulateCommand: (raw: string, sender: string) => void;
  onSimulateGift: (gift: "rosa" | "corazon" | "galaxia", sender: string) => void;
  onClose: () => void;
}

const TONE_COLOR: Record<CombatLogEntry["tone"], string> = {
  damage: "text-amber-300",
  heal: "text-teal-300",
  shield: "text-emerald-300",
  astral: "text-cyan-300",
  live: "text-violet-300",
  ko: "text-rose-400",
  neutral: "text-slate-300",
};

const DETAIL_CHIP: Record<CombatLogEntry["tone"], string> = {
  damage: "border-amber-400/25 bg-amber-400/10 text-amber-200",
  heal: "border-teal-400/25 bg-teal-400/10 text-teal-200",
  shield: "border-emerald-400/25 bg-emerald-400/10 text-emerald-200",
  astral: "border-cyan-400/25 bg-cyan-400/10 text-cyan-200",
  live: "border-violet-400/25 bg-violet-400/10 text-violet-200",
  ko: "border-rose-400/35 bg-rose-500/15 text-rose-200",
  neutral: "border-white/10 bg-white/[0.04] text-slate-300",
};

const INITIAL_VISIBLE_PLAYS = 15;

export function LiveOverlayPanel({
  state,
  bridgeStatus,
  defaultSender,
  onSimulateCommand,
  onSimulateGift,
  onClose,
}: LiveOverlayPanelProps) {
  const [tab, setTab] = useState<"live" | "log">("live");
  const [logMode, setLogMode] = useState<"detailed" | "narrator">("detailed");
  const [showAllPlays, setShowAllPlays] = useState(false);
  const [sender, setSender] = useState(defaultSender?.trim() || "Luna_TikTok");
  const [commandInput, setCommandInput] = useState("!leo");

  const handleRunDemoBurst = () => {
    const samples: Array<{ kind: "cmd" | "gift"; value: string; who: string }> = [
      { kind: "cmd", value: "!leo", who: "Aitana_Live" },
      { kind: "cmd", value: "!piscis", who: "MareaSur" },
      { kind: "gift", value: "galaxia", who: "Astrolab" },
      { kind: "cmd", value: "!capricornio", who: "Roca_99" },
    ];
    samples.forEach((item, idx) => {
      window.setTimeout(() => {
        if (item.kind === "cmd") {
          onSimulateCommand(item.value, item.who);
        } else {
          onSimulateGift(item.value as "galaxia", item.who);
        }
      }, idx * 450);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    onSimulateCommand(commandInput.trim(), sender.trim() || "Invitado");
    setCommandInput("");
  };

  const quickCommands: Array<{ raw: string; color: string; label: string }> = [
    { raw: "!leo", color: SIGNS.leo.accent, label: `${SIGNS.leo.glyph} !leo` },
    { raw: "!capricornio", color: SIGNS.capricornio.accent, label: `${SIGNS.capricornio.glyph} !capri` },
    { raw: "!geminis", color: SIGNS.geminis.accent, label: `${SIGNS.geminis.glyph} !geminis` },
    { raw: "!piscis", color: SIGNS.piscis.accent, label: `${SIGNS.piscis.glyph} !piscis` },
  ];

  const renderEventRow = (ev: LiveEvent) => {
    const color = ev.gift
      ? GIFT_META[ev.gift].color
      : ev.sign
      ? SIGNS[ev.sign].accent
      : "#22d3ee";

    return (
      <div
        key={ev.id}
        className="flex items-start gap-2 rounded-xl border border-white/5 bg-white/[0.025] px-2.5 py-1.5 text-[11px]"
      >
        <span
          className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-slate-100">{ev.sender}</span>
            <span
              className="shrink-0 rounded px-1.5 py-[1px] text-[9px] font-medium uppercase"
              style={{ color, background: `${color}1a` }}
            >
              {ev.raw}
            </span>
          </div>
          <p className="truncate text-[10px] text-slate-400">{ev.message}</p>
        </div>
      </div>
    );
  };

  return (
    <aside className="glass-panel flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl lg:w-[304px] lg:shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Radio
            className={`h-3.5 w-3.5 ${
              bridgeStatus.status === "connected" ? "text-emerald-400" : "text-amber-300"
            }`}
          />
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-white uppercase">
              Puente Live
            </div>
            <div className="text-[9px] tracking-wider text-slate-400 uppercase">
              {bridgeStatus.mode === "mock" ? "Simulador Local (Sin Token)" : "WebSocket TikFinity"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Ocultar panel para OBS (Tecla H)"
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-white/10 text-[11px]">
        <button
          type="button"
          onClick={() => setTab("live")}
          className={`flex items-center justify-center gap-1.5 py-2 font-medium transition ${
            tab === "live"
              ? "border-b-2 border-cyan-400 text-cyan-200"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Sparkles className="h-3 w-3" /> Eventos
        </button>
        <button
          type="button"
          onClick={() => setTab("log")}
          className={`flex items-center justify-center gap-1.5 py-2 font-medium transition ${
            tab === "log"
              ? "border-b-2 border-cyan-400 text-cyan-200"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Terminal className="h-3 w-3" /> Combate
        </button>
      </div>

      {tab === "live" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">
          {/* Sender + manual command */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-2">
            <input
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="Nombre del espectador"
              className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none focus:border-cyan-400/50"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="!leo, !clima aurora..."
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none focus:border-cyan-400/50"
              />
              <button
                type="submit"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-400/15 text-cyan-200 transition hover:bg-cyan-400/25"
                title="Enviar comando simulado"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* Quick sign commands */}
          <div>
            <div className="mb-1.5 text-[9px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              Comandos rápidos
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd.raw}
                  type="button"
                  onClick={() => onSimulateCommand(cmd.raw, sender.trim() || "Invitado")}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] font-medium text-slate-100 transition hover:bg-white/[0.08]"
                  style={{ borderColor: `${cmd.color}44` }}
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>

          {/* Friendly gift simulator */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[9px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              <span>Regalos (Clima)</span>
              <span className="text-emerald-300/90 normal-case tracking-normal">Simétricos</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["rosa", "corazon", "galaxia"] as const).map((gift) => {
                const meta = GIFT_META[gift];
                return (
                  <button
                    key={gift}
                    type="button"
                    onClick={() => onSimulateGift(gift, sender.trim() || "Invitado")}
                    className="flex flex-col items-center rounded-xl border px-1.5 py-2 text-[10px] font-medium text-white transition hover:bg-white/10"
                    style={{
                      borderColor: `${meta.color}55`,
                      background: `${meta.color}12`,
                    }}
                    title={meta.description}
                  >
                    <span className="text-sm" style={{ color: meta.color }}>
                      {meta.symbol}
                    </span>
                    <span className="mt-0.5">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Event queue */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-1.5 flex items-center justify-between text-[9px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              <span>Cola reciente</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunDemoBurst}
                  className="rounded-md border border-violet-400/30 bg-violet-500/15 px-1.5 py-[1px] text-[9px] font-semibold text-violet-200 normal-case tracking-normal transition hover:bg-violet-500/25"
                  title="Simular varios comandos y regalos seguidos para probar el overlay"
                >
                  Ráfaga demo
                </button>
                <span className="tabular-nums text-slate-500">{state.eventQueue.length}</span>
              </div>
            </div>
            <div className="slim-scroll flex-1 space-y-1.5 overflow-y-auto pr-1">
              {state.eventQueue.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
                  Prueba enviar <span className="text-cyan-300">!leo</span> o una{" "}
                  <span className="text-amber-300">Rosa</span> para activar clima y banner.
                </div>
              ) : (
                state.eventQueue.map(renderEventRow)
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Toggle Detallado / Narrador Live */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <span className="text-[9px] font-semibold tracking-[0.14em] text-slate-400 uppercase tabular-nums">
              Jugadas ({state.actionLog.length})
            </span>
            <div className="inline-flex rounded-lg border border-white/10 bg-black/35 p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setLogMode("detailed")}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  logMode === "detailed"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Detallado
              </button>
              <button
                type="button"
                onClick={() => setLogMode("narrator")}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  logMode === "narrator"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Narrador Live
              </button>
            </div>
          </div>

          <div className="slim-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2">
            {(showAllPlays
              ? state.actionLog
              : state.actionLog.slice(0, INITIAL_VISIBLE_PLAYS)
            ).map((entry: TurnActionLog) => {
              const signDef = entry.actorSign ? SIGNS[entry.actorSign] : null;
              const accent =
                entry.tone === "ko"
                  ? "#fb7185"
                  : signDef
                  ? signDef.accent
                  : entry.tone === "live"
                  ? "#a78bfa"
                  : "#22d3ee";

              // Compact hairline separator for turn transitions
              if (entry.kind === "turn") {
                return (
                  <div key={entry.id} className="py-1">
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <span className="h-px flex-1 bg-white/10" />
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-300">
                        {signDef && (
                          <span style={{ color: signDef.accent }}>{signDef.glyph}</span>
                        )}
                        <span>
                          {logMode === "narrator"
                            ? entry.actorName
                              ? `Turno · ${entry.actorName}`
                              : entry.title
                            : entry.summary}
                        </span>
                        <span className="text-[9px] text-slate-500 tabular-nums">
                          T{entry.turn}
                        </span>
                      </span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                    {logMode === "detailed" && entry.details.length > 0 && (
                      <div className="mt-1 flex flex-wrap justify-center gap-1">
                        {entry.details.slice(0, 2).map((det, idx) => (
                          <span
                            key={`${entry.id}-t-${idx}`}
                            className={`rounded border px-1.5 py-0.5 text-[9px] leading-none font-medium ${DETAIL_CHIP[det.tone]}`}
                          >
                            {det.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              // Narrador Live: single clean line optimized for fast stream reading
              if (logMode === "narrator") {
                return (
                  <div
                    key={entry.id}
                    className="flex items-center gap-2 rounded-lg border border-white/[0.04] bg-white/[0.025] px-2.5 py-1.5"
                    style={{ borderLeft: `2px solid ${accent}` }}
                  >
                    <span
                      className="shrink-0 text-xs font-bold"
                      style={{ color: accent }}
                    >
                      {signDef ? signDef.glyph : "✦"}
                    </span>
                    <p
                      className={`min-w-0 flex-1 truncate text-[11px] font-medium ${TONE_COLOR[entry.tone]}`}
                      title={entry.narratorSummary}
                    >
                      {entry.narratorSummary}
                    </p>
                  </div>
                );
              }

              // Detallado: 1-line action summary + max 3 compact secondary chips
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-white/5 bg-white/[0.025] px-2.5 py-1.5 text-[11px]"
                  style={{ borderLeft: `2px solid ${accent}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {signDef && (
                        <span
                          className="shrink-0 text-xs font-bold"
                          style={{ color: signDef.accent }}
                        >
                          {signDef.glyph}
                        </span>
                      )}
                      <span className={`truncate font-semibold ${TONE_COLOR[entry.tone]}`}>
                        {entry.summary}
                      </span>
                    </div>
                    <span className="shrink-0 text-[9px] text-slate-500 tabular-nums">
                      T{entry.turn}
                    </span>
                  </div>

                  {entry.details.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {entry.details.slice(0, 3).map((det, idx) => (
                        <span
                          key={`${entry.id}-d-${idx}`}
                          className={`rounded-md border px-1.5 py-0.5 text-[9.5px] leading-none font-medium ${DETAIL_CHIP[det.tone]}`}
                        >
                          {det.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {state.actionLog.length > INITIAL_VISIBLE_PLAYS && (
              <button
                type="button"
                onClick={() => setShowAllPlays((v) => !v)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10.5px] font-medium text-cyan-200 transition hover:border-cyan-400/35 hover:bg-cyan-400/10"
              >
                {showAllPlays
                  ? `Mostrar últimas ${INITIAL_VISIBLE_PLAYS}`
                  : `Ver todas (${state.actionLog.length})`}
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
