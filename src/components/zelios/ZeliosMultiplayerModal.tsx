"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Copy,
  Flame,
  LogOut,
  Radio,
  RotateCcw,
  SkipForward,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import { ElementIcon } from "@/src/components/ui/ElementIcon";
import {
  connectZeliosRoom,
  type RealtimeConnection,
  type ServerRoomMessage,
} from "@/src/lib/zelios-realtime-client";
import type { RoomState, RoomUnit } from "@/workers/zelios-realtime/src/room-logic";
import type { RoomMode, RoomWeather } from "@/workers/zelios-realtime/src/ticket";

interface ZeliosMultiplayerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODES: Array<{ id: RoomMode; label: string; desc: string }> = [
  { id: "1v1", label: "1 vs 1", desc: "Duelo táctico directo" },
  { id: "2v2", label: "2 vs 2", desc: "Escuadras elementales" },
  { id: "3v3", label: "3 vs 3", desc: "Batalla en trío" },
  { id: "4v4", label: "4 vs 4", desc: "Guerra total" },
  { id: "raid", label: "Raid Jefe", desc: "Hasta 4 vs Jefe Supremo" },
];

const WEATHERS: Array<{ id: RoomWeather; label: string }> = [
  { id: "none", label: "Cielo Calmo" },
  { id: "tormenta_solar", label: "Tormenta Solar (+15% Fuego)" },
  { id: "marea_astral", label: "Marea Astral (+1 Zodia Agua)" },
  { id: "viento_eter", label: "Viento del Éter (+1 PM T1)" },
];

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function ZeliosMultiplayerModal({ isOpen, onClose }: ZeliosMultiplayerModalProps) {
  const [mode, setMode] = useState<RoomMode>("1v1");
  const [weather, setWeather] = useState<RoomWeather>("none");
  const [joinCode, setJoinCode] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"move" | "physical" | "elemental">("move");
  const connRef = useRef<RealtimeConnection | null>(null);

  const disconnect = () => {
    connRef.current?.close();
    connRef.current = null;
    setRoomState(null);
    setYouId(null);
    setNotice(null);
  };

  useEffect(() => {
    if (!isOpen) {
      disconnect();
      setError(null);
    }
    return () => {
      connRef.current?.close();
      connRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const connectWithTicket = async (requestedCode?: string) => {
    setConnecting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/rpg/room-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomCode: requestedCode || undefined,
          mode,
          weather,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo emitir el ticket de sala.");
        return;
      }
      if (!data.configured || !data.wsUrl) {
        setError(
          data?.message ||
            "El servidor en tiempo real zelios-realtime aún no está enlazado en este entorno."
        );
        return;
      }

      connRef.current?.close();
      connRef.current = connectZeliosRoom(data.wsUrl, {
        onOpen: () => {
          setNotice(`Conectado a sala ${data.roomCode}.`);
        },
        onMessage: (msg: ServerRoomMessage) => {
          if (msg.type === "welcome") {
            setYouId(msg.youId);
            setRoomState(msg.state);
          } else if (msg.type === "state") {
            setRoomState(msg.state);
          } else if (msg.type === "reaction") {
            setNotice(`¡Reacción ${msg.reaction.name}! +${msg.reaction.bonusDamage} daño extra`);
          } else if (msg.type === "error") {
            setError(msg.message);
          }
        },
        onError: () => {
          setError("Error de conexión WebSocket con la sala.");
        },
        onClose: () => {
          setNotice("Conexión con la sala cerrada.");
        },
      });
    } catch {
      setError("Error de red al crear/unirse a la sala.");
    } finally {
      setConnecting(false);
    }
  };

  const myUnit: RoomUnit | undefined = roomState?.units.find((u) => u.id === youId);
  const isMyTurn = Boolean(roomState?.status === "active" && roomState.activeUnitId === youId);
  const isHost = Boolean(roomState && roomState.hostId === youId);

  const handleTileTap = (x: number, y: number) => {
    if (!roomState || !isMyTurn || !myUnit || !connRef.current) return;
    const occupant = roomState.units.find((u) => u.alive && u.pos.x === x && u.pos.y === y);
    if (occupant && occupant.team !== myUnit.team && (actionMode === "physical" || actionMode === "elemental")) {
      connRef.current.sendAction({
        type: "attack",
        targetId: occupant.id,
        damageKind: actionMode,
      });
      setActionMode("move");
      return;
    }
    if (!occupant && actionMode === "move" && dist(myUnit.pos, { x, y }) <= myUnit.pm) {
      connRef.current.sendAction({ type: "move", to: { x, y } });
    }
  };

  const handleCopyCode = () => {
    if (!roomState) return;
    navigator.clipboard?.writeText(roomState.code).catch(() => {});
    setNotice(`Código ${roomState.code} copiado.`);
  };

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#071020] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0a172e] px-4 py-3.5 sm:px-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black uppercase tracking-wider text-white sm:text-lg">
              <Radio className="h-4 w-4 text-emerald-400" /> Zelios Realtime · Salas PvP / Raid
            </h2>
            <p className="text-[11px] text-slate-300">
              Turnos autoritativos vía Cloudflare Durable Objects + WebSockets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-100">
              {notice}
            </div>
          )}

          {!roomState ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Crear sala */}
              <div className="space-y-3 rounded-2xl border border-cyan-400/30 bg-[#081529] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-cyan-200">
                  <Swords className="h-4 w-4" /> Crear Nueva Sala
                </h3>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`min-h-[44px] rounded-xl border px-2 py-1.5 text-left transition ${
                        mode === m.id
                          ? "border-cyan-300 bg-cyan-500/20 text-white"
                          : "border-white/10 bg-white/5 text-slate-300"
                      }`}
                    >
                      <div className="text-xs font-bold">{m.label}</div>
                      <div className="text-[10px] text-slate-400">{m.desc}</div>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-400">
                    Clima Ambiental
                  </label>
                  <select
                    value={weather}
                    onChange={(e) => setWeather(e.target.value as RoomWeather)}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white outline-none"
                  >
                    {WEATHERS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={connecting}
                  onClick={() => connectWithTicket()}
                  className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-xs font-black uppercase tracking-wider text-black disabled:opacity-50"
                >
                  {connecting ? "Creando sala…" : "Crear Sala en Vivo"}
                </button>
              </div>

              {/* Unirse por código */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-violet-400/30 bg-[#110d24] p-4">
                <div className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-violet-200">
                    <Users className="h-4 w-4" /> Unirse con Código
                  </h3>
                  <p className="text-xs text-slate-300">
                    Pide a tu amigo el código de sala (`ZEL-XXXXXX`) para entrar directo al mismo tablero sincronizado.
                  </p>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={16}
                    placeholder="ZEL-ABC123"
                    className="min-h-[42px] w-full rounded-xl border border-white/15 bg-black/40 px-3 font-mono text-sm font-bold tracking-widest text-white outline-none focus:border-violet-400"
                  />
                </div>
                <button
                  type="button"
                  disabled={connecting || joinCode.trim().length < 4}
                  onClick={() => connectWithTicket(joinCode.trim())}
                  className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-violet-400 to-fuchsia-400 text-xs font-black uppercase tracking-wider text-black disabled:opacity-40"
                >
                  {connecting ? "Conectando…" : "Entrar a Sala"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Barra superior de sala */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#081529] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-sm font-black text-cyan-300">{roomState.code}</span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-white"
                  >
                    <Copy className="h-3 w-3" /> Copiar
                  </button>
                  <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                    {roomState.mode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={disconnect}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 text-[11px] font-bold text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" /> Salir
                </button>
              </div>

              {roomState.status === "waiting" ? (
                <div className="space-y-3 rounded-2xl border border-white/10 bg-[#050c18] p-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Jugadores en Sala ({roomState.units.length})
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {roomState.units.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <ElementIcon element={u.element} size={20} />
                          <div>
                            <div className="font-bold text-white">
                              {u.name} {u.id === youId ? "(Tú)" : ""}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Nv.{u.level} · {u.sign} · Equipo {u.team === "alpha" ? "Zelios" : "Eclipse"}
                            </div>
                          </div>
                        </div>
                        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                          {u.ready ? "Listo" : "Esperando"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {!isHost && (
                      <button
                        type="button"
                        onClick={() =>
                          connRef.current?.sendAction({
                            type: "set_ready",
                            ready: !myUnit?.ready,
                          })
                        }
                        className="min-h-[42px] rounded-xl bg-emerald-400 px-4 text-xs font-black text-black"
                      >
                        {myUnit?.ready ? "Cancelar Listo" : "Estoy Listo"}
                      </button>
                    )}
                    {roomState.mode !== "raid" && roomState.mode !== "coop" && myUnit && (
                      <button
                        type="button"
                        onClick={() =>
                          connRef.current?.sendAction({
                            type: "switch_team",
                            team: myUnit.team === "alpha" ? "omega" : "alpha",
                          })
                        }
                        className="min-h-[42px] rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-bold text-white"
                      >
                        Cambiar Equipo
                      </button>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => connRef.current?.sendAction({ type: "start" })}
                        className="min-h-[42px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-5 text-xs font-black uppercase text-black"
                      >
                        Iniciar Combate
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  {/* Tablero 7x7 sincronizado */}
                  <div className="md:col-span-8">
                    <div className="grid grid-cols-7 gap-1 rounded-2xl border border-white/15 bg-[#040914] p-2">
                      {Array.from({ length: 49 }).map((_, idx) => {
                        const x = idx % 7;
                        const y = Math.floor(idx / 7);
                        const unit = roomState.units.find((u) => u.alive && u.pos.x === x && u.pos.y === y);
                        const canMove =
                          isMyTurn &&
                          myUnit &&
                          !unit &&
                          actionMode === "move" &&
                          dist(myUnit.pos, { x, y }) <= myUnit.pm;
                        const canHit =
                          isMyTurn &&
                          myUnit &&
                          unit &&
                          unit.team !== myUnit.team &&
                          !myUnit.attackUsed &&
                          ((actionMode === "physical" && dist(myUnit.pos, { x, y }) <= 2) ||
                            (actionMode === "elemental" &&
                              myUnit.zodia >= 2 &&
                              dist(myUnit.pos, { x, y }) <= 4));

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleTileTap(x, y)}
                            className={`flex aspect-square flex-col items-center justify-center rounded-lg border text-[10px] transition ${
                              canHit
                                ? "border-rose-400 bg-rose-500/25"
                                : canMove
                                  ? "border-cyan-400/60 bg-cyan-500/15"
                                  : "border-white/[0.06] bg-white/[0.02]"
                            }`}
                          >
                            {unit && (
                              <>
                                <ElementIcon element={unit.element} size={18} />
                                <span
                                  className={`mt-0.5 font-mono text-[8px] font-bold ${
                                    unit.team === "alpha" ? "text-cyan-200" : "text-rose-300"
                                  }`}
                                >
                                  {unit.hp}
                                </span>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Acciones */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {roomState.status === "finished" ? (
                        <>
                          <span className="text-xs font-black text-amber-300">
                            ¡Ganó el equipo {roomState.winnerTeam === "alpha" ? "Zelios" : "Eclipse"}!
                          </span>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => connRef.current?.sendAction({ type: "rematch" })}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-amber-400 px-3.5 text-xs font-black text-black"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Revancha
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!isMyTurn}
                            onClick={() => setActionMode("move")}
                            className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold disabled:opacity-40 ${
                              actionMode === "move"
                                ? "border-cyan-300 bg-cyan-500/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300"
                            }`}
                          >
                            Mover ({myUnit?.pm ?? 0} PM)
                          </button>
                          <button
                            type="button"
                            disabled={!isMyTurn || myUnit?.attackUsed}
                            onClick={() => setActionMode("physical")}
                            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-40 ${
                              actionMode === "physical"
                                ? "border-rose-300 bg-rose-500/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300"
                            }`}
                          >
                            <Flame className="h-3.5 w-3.5" /> Físico
                          </button>
                          <button
                            type="button"
                            disabled={!isMyTurn || myUnit?.attackUsed || (myUnit?.zodia ?? 0) < 2}
                            onClick={() => setActionMode("elemental")}
                            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-40 ${
                              actionMode === "elemental"
                                ? "border-violet-300 bg-violet-500/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300"
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" /> Elemental (2Z)
                          </button>
                          <button
                            type="button"
                            disabled={!isMyTurn}
                            onClick={() => connRef.current?.sendAction({ type: "end_turn" })}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-amber-400 px-3 text-xs font-black text-black disabled:opacity-40"
                          >
                            <SkipForward className="h-3.5 w-3.5" /> Pasar
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Registro de combate en vivo */}
                  <div className="space-y-2 rounded-2xl border border-white/10 bg-[#050c18] p-3 md:col-span-4">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                      Ronda {roomState.roundNumber} · Zodia {myUnit?.zodia ?? 0}/{myUnit?.maxZodia ?? 0}
                    </div>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto text-[11px]">
                      {[...roomState.log].reverse().map((l) => (
                        <div key={l.seq} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-slate-200">
                          {l.text}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
