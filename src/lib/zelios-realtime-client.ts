import type { ClientRoomAction, RoomState } from "@/workers/zelios-realtime/src/room-logic";

export type ServerRoomMessage =
  | { type: "welcome"; youId: string; state: RoomState }
  | { type: "state"; state: RoomState }
  | { type: "reaction"; reaction: { name: string; bonusDamage: number; targetId: string } }
  | { type: "error"; message: string }
  | { type: "pong"; ts: number };

export interface RealtimeConnection {
  sendAction: (action: ClientRoomAction) => void;
  close: () => void;
}

export function connectZeliosRoom(
  wsUrl: string,
  handlers: {
    onOpen?: () => void;
    onMessage: (msg: ServerRoomMessage) => void;
    onClose?: (ev: CloseEvent) => void;
    onError?: () => void;
  }
): RealtimeConnection {
  const ws = new WebSocket(wsUrl);
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  ws.addEventListener("open", () => {
    handlers.onOpen?.();
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
  });

  ws.addEventListener("message", (ev) => {
    if (typeof ev.data !== "string") return;
    try {
      const parsed = JSON.parse(ev.data) as ServerRoomMessage;
      handlers.onMessage(parsed);
    } catch {
      // Ignorar paquetes corruptos
    }
  });

  ws.addEventListener("close", (ev) => {
    if (pingTimer) clearInterval(pingTimer);
    handlers.onClose?.(ev);
  });

  ws.addEventListener("error", () => {
    handlers.onError?.();
  });

  return {
    sendAction(action: ClientRoomAction) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "action", action }));
      }
    },
    close() {
      if (pingTimer) clearInterval(pingTimer);
      try {
        ws.close(1000, "Client closed");
      } catch {
        // Ignore
      }
    },
  };
}
