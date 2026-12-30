import { DurableObject } from "cloudflare:workers";
import {
  applyRoomAction,
  createInitialRoomState,
  joinRoomUnit,
  type ClientRoomAction,
  type RoomState,
} from "./room-logic";
import { verifyRoomTicket, type RoomMode, type RoomTicketPayload, type RoomWeather } from "./ticket";

export interface Env {
  ZELIOS_ROOMS: DurableObjectNamespace<ZeliosRoomDO>;
  ZELIOS_ROOM_SECRET?: string;
  ALLOWED_ORIGINS?: string;
}

interface WsAttachment {
  userId: string;
  name: string;
}

const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const VALID_MODES = new Set<RoomMode>(["1v1", "2v2", "3v3", "4v4", "coop", "raid"]);
const VALID_WEATHERS = new Set<RoomWeather>(["none", "tormenta_solar", "marea_astral", "viento_eter"]);

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "https://zodia.studiopixel.cl,http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  cors: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

function sanitizeRoomCode(raw: string): string | null {
  const upper = raw.trim().toUpperCase();
  return /^[A-Z0-9-]{4,16}$/.test(upper) ? upper : null;
}

export class ZeliosRoomDO extends DurableObject<Env> {
  private roomState: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_snapshot (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          code TEXT NOT NULL,
          state_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
      const rows = this.ctx.storage.sql
        .exec<{ state_json: string }>("SELECT state_json FROM room_snapshot WHERE id = 1")
        .toArray();
      if (rows.length > 0) {
        try {
          this.roomState = JSON.parse(rows[0].state_json) as RoomState;
        } catch {
          this.roomState = null;
        }
      }
    });
  }

  private persistState(state: RoomState): void {
    state.updatedAt = Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO room_snapshot (id, code, state_json, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         state_json = excluded.state_json,
         updated_at = excluded.updated_at`,
      state.code,
      JSON.stringify(state),
      state.updatedAt
    );
    this.roomState = state;
  }

  private broadcast(payload: unknown): void {
    const serialized = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(serialized);
      } catch {
        // Closed socket will be cleaned up on close/error
      }
    }
  }

  private sendTo(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send failure on closed socket
    }
  }

  async getPublicSummary(): Promise<{ exists: boolean; room?: unknown }> {
    if (!this.roomState) return { exists: false };
    return {
      exists: true,
      room: {
        code: this.roomState.code,
        mode: this.roomState.mode,
        weather: this.roomState.weather,
        status: this.roomState.status,
        roundNumber: this.roomState.roundNumber,
        turnNumber: this.roomState.turnNumber,
        playerCount: this.roomState.units.filter((u) => !u.isBoss).length,
      },
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response(JSON.stringify(await this.getPublicSummary()), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const encodedTicket = request.headers.get("X-Zelios-Ticket-Payload");
    const roomCode = request.headers.get("X-Zelios-Room-Code") || "";
    const reqMode = (request.headers.get("X-Zelios-Mode") || "1v1") as RoomMode;
    const reqWeather = (request.headers.get("X-Zelios-Weather") || "none") as RoomWeather;

    if (!encodedTicket || !roomCode) {
      return new Response("Missing verified ticket context", { status: 401 });
    }

    const player = JSON.parse(encodedTicket) as RoomTicketPayload;
    const mode: RoomMode = VALID_MODES.has(reqMode) ? reqMode : "1v1";
    const weather: RoomWeather = VALID_WEATHERS.has(reqWeather) ? reqWeather : "none";

    if (!this.roomState) {
      const fresh = createInitialRoomState(roomCode, player, mode, weather);
      this.persistState(fresh);
    } else {
      const joinRes = joinRoomUnit(this.roomState, player);
      if (!joinRes.ok) {
        return new Response(joinRes.error || "No se pudo unir a la sala", { status: 409 });
      }
      this.persistState(this.roomState);
    }

    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const attachment: WsAttachment = { userId: player.sub, name: player.name };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server, [player.sub]);

    console.log(
      JSON.stringify({
        event: "ws_join",
        room: roomCode,
        userId: player.sub,
        mode: this.roomState?.mode,
      })
    );

    if (this.roomState) {
      this.sendTo(server, { type: "welcome", youId: player.sub, state: this.roomState });
      this.broadcast({ type: "state", state: this.roomState });
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || message.length > 8192) {
      this.sendTo(ws, { type: "error", message: "Mensaje inválido." });
      return;
    }

    let parsed: { type?: string; action?: ClientRoomAction };
    try {
      parsed = JSON.parse(message) as { type?: string; action?: ClientRoomAction };
    } catch {
      this.sendTo(ws, { type: "error", message: "JSON inválido." });
      return;
    }

    if (parsed.type === "ping") {
      this.sendTo(ws, { type: "pong", ts: Date.now() });
      return;
    }

    if (parsed.type !== "action" || !parsed.action || !this.roomState) {
      this.sendTo(ws, { type: "error", message: "Acción no reconocida." });
      return;
    }

    const att = ws.deserializeAttachment() as WsAttachment | null;
    if (!att?.userId) {
      this.sendTo(ws, { type: "error", message: "Sesión de socket inválida." });
      return;
    }

    const result = applyRoomAction(this.roomState, att.userId, parsed.action);
    if (!result.ok) {
      this.sendTo(ws, { type: "error", message: result.error || "Acción rechazada." });
      return;
    }

    this.persistState(this.roomState);
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);

    if (result.reaction) {
      this.broadcast({ type: "reaction", reaction: result.reaction });
    }
    this.broadcast({ type: "state", state: this.roomState });
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, "Socket error");
    } catch {
      // Already closed
    }
  }

  async alarm(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length > 0 && this.roomState && Date.now() - this.roomState.updatedAt < ROOM_TTL_MS) {
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return;
    }
    this.ctx.storage.sql.exec("DELETE FROM room_snapshot WHERE id = 1");
    this.roomState = null;
    console.log(JSON.stringify({ event: "room_cleaned" }));
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = getCorsHeaders(request, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return jsonResponse({ ok: true, service: "zelios-realtime" }, 200, cors);
    }

    const wsMatch = url.pathname.match(/^\/rooms\/([^/]+)\/ws$/);
    if (wsMatch) {
      const roomCode = sanitizeRoomCode(decodeURIComponent(wsMatch[1]));
      if (!roomCode) {
        return jsonResponse({ error: "Código de sala inválido." }, 400, cors);
      }

      const secret = env.ZELIOS_ROOM_SECRET || "";
      if (!secret) {
        return jsonResponse(
          { error: "ZELIOS_ROOM_SECRET no está configurado en zelios-realtime." },
          503,
          cors
        );
      }

      const ticket = url.searchParams.get("ticket") || "";
      const payload = await verifyRoomTicket(ticket, secret, roomCode);
      if (!payload) {
        return jsonResponse({ error: "Ticket inválido o expirado." }, 401, cors);
      }

      const mode = url.searchParams.get("mode") || "1v1";
      const weather = url.searchParams.get("weather") || "none";

      const forwardHeaders = new Headers(request.headers);
      forwardHeaders.set("X-Zelios-Ticket-Payload", JSON.stringify(payload));
      forwardHeaders.set("X-Zelios-Room-Code", roomCode);
      forwardHeaders.set("X-Zelios-Mode", mode);
      forwardHeaders.set("X-Zelios-Weather", weather);

      const stub = env.ZELIOS_ROOMS.get(env.ZELIOS_ROOMS.idFromName(roomCode));
      return stub.fetch(new Request(request.url, { headers: forwardHeaders }));
    }

    const infoMatch = url.pathname.match(/^\/rooms\/([^/]+)$/);
    if (infoMatch && request.method === "GET") {
      const roomCode = sanitizeRoomCode(decodeURIComponent(infoMatch[1]));
      if (!roomCode) {
        return jsonResponse({ error: "Código de sala inválido." }, 400, cors);
      }
      const stub = env.ZELIOS_ROOMS.get(env.ZELIOS_ROOMS.idFromName(roomCode));
      const summary = await stub.getPublicSummary();
      return jsonResponse(summary, summary.exists ? 200 : 404, cors);
    }

    return jsonResponse({ error: "Ruta no encontrada." }, 404, cors);
  },
};
