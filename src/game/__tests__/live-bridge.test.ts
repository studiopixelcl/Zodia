import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeBackoffDelayMs,
  createGiftEvent,
  createLiveBridge,
  EventDeduplicator,
  normalizeIncomingPayload,
  parseChatCommand,
  SoftEventQueue,
  WebSocketLiveBridge,
  type WebSocketLike,
} from "@/src/lib/live-bridge";
import { isAuthorizedLiveRequest } from "@/src/lib/live-auth";
import { POST } from "@/src/app/api/arena/live/route";

class FakeWebSocket implements WebSocketLike {
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {}

  close(): void {
    this.closed = true;
    this.onclose?.({});
  }

  emitOpen(): void {
    this.onopen?.({});
  }

  emitJson(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  emitDrop(): void {
    this.onclose?.({});
  }
}

describe("Live Bridge · parser, deduplicación, cola suave y WebSocket", () => {
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.LIVE_BRIDGE_SECRET;
  });

  it("parsea comandos de chat de los 4 signos (incluyendo acentos y texto extra) y climas", () => {
    expect(parseChatCommand("!leo vamos!", "Ana")?.sign).toBe("leo");
    expect(parseChatCommand("!capri", "Luis")?.sign).toBe("capricornio");
    expect(parseChatCommand("!géminis", "Sol")?.sign).toBe("geminis");
    expect(parseChatCommand("!piscis", "Mar")?.sign).toBe("piscis");
    expect(parseChatCommand("!clima aurora", "Nube")?.climate).toBe("aurora");
    expect(parseChatCommand("!clima bruma", "Nube")?.climate).toBe("bruma");
    expect(parseChatCommand("hola chat", "Ana")).toBeNull();
  });

  it("crea eventos de regalo amigables y normaliza alias", () => {
    expect(createGiftEvent("rosa", "Val")?.climate).toBe("solar");
    expect(createGiftEvent("corazón", "Val")?.climate).toBe("bruma");
    expect(createGiftEvent("finger heart", "Val")?.gift).toBe("corazon");
    expect(createGiftEvent("galaxia", "Val")?.climate).toBe("aurora");
    expect(createGiftEvent("diamante_fake", "Val")).toBeNull();
  });

  it("normaliza payloads JSON externos estilo TikFinity preservando msgId y combos", () => {
    const chat = normalizeIncomingPayload({
      event: "chat",
      data: { nickname: "Viewer42", comment: "!piscis", msgId: "msg-101", createTime: 170000 },
    });
    expect(chat?.type).toBe("chat_command");
    expect(chat?.sign).toBe("piscis");
    expect(chat?.sender).toBe("Viewer42");
    expect(chat?.id).toBe("msg-101");
    expect(chat?.timestamp).toBe(170000);

    const gift1 = normalizeIncomingPayload({
      event: "gift",
      data: { uniqueId: "AstroFan", giftName: "Galaxia", msgId: "gf-1", repeatCount: 1 },
    });
    const gift2 = normalizeIncomingPayload({
      event: "gift",
      data: { uniqueId: "AstroFan", giftName: "Galaxia", msgId: "gf-1", repeatCount: 2 },
    });
    expect(gift1?.gift).toBe("galaxia");
    expect(gift1?.id).toBe("gf-1-x1");
    expect(gift2?.id).toBe("gf-1-x2");
  });

  it("deduplica eventos repetidos dentro de la ventana TTL y permite tras expirar", () => {
    const deduper = new EventDeduplicator(2000, 3);
    const ev = parseChatCommand("!leo", "Luna", { timestamp: 1000 })!;
    expect(deduper.isDuplicate(ev, 1000)).toBe(false);
    expect(deduper.isDuplicate(ev, 1500)).toBe(true);
    expect(deduper.isDuplicate(ev, 3100)).toBe(false);

    // Con msgId explícito se deduplica aunque cambie el timestamp
    const withId = normalizeIncomingPayload({
      event: "chat",
      data: { nickname: "Sol", comment: "!geminis", msgId: "tik-99" },
    })!;
    expect(deduper.isDuplicate(withId, 4000)).toBe(false);
    expect(deduper.isDuplicate(withId, 4200)).toBe(true);
  });

  it("suaviza ráfagas de eventos con cola FIFO acotada sin bloquear", () => {
    vi.useFakeTimers();
    const dispatched: string[] = [];
    const queue = new SoftEventQueue((ev) => dispatched.push(ev.id), 100, 2);

    const make = (id: string) => parseChatCommand("!leo", id, { id, timestamp: 1 })!;
    expect(queue.enqueue(make("e1")).dropped).toBe(false);
    expect(queue.enqueue(make("e2")).dropped).toBe(false);
    // Supera maxSize=2 -> descarta e1
    expect(queue.enqueue(make("e3")).dropped).toBe(true);
    expect(queue.droppedCount).toBe(1);

    vi.advanceTimersByTime(100);
    expect(dispatched).toEqual(["e2"]);
    vi.advanceTimersByTime(100);
    expect(dispatched).toEqual(["e2", "e3"]);
  });

  it("emite eventos en modo mock local sin depender de tokens", async () => {
    const bridge = createLiveBridge({ mode: "mock", minDispatchIntervalMs: 0 });
    await bridge.connect();
    const received: string[] = [];
    const unsub = bridge.onEvent((ev) => received.push(ev.id));

    const ev = parseChatCommand("!leo", "Tester", { id: "t-1", timestamp: 100 })!;
    bridge.emitMock(ev);

    expect(received).toEqual(["t-1"]);
    expect(bridge.getStatus().receivedCount).toBe(1);
    unsub();
    bridge.disconnect();
  });

  it("conecta por WebSocket TikFinity, deduplica y reconecta con backoff exponencial", async () => {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    let nowMs = 1000;

    const bridge = new WebSocketLiveBridge("ws://127.0.0.1:21213/", {
      minDispatchIntervalMs: 50,
      dedupeWindowMs: 4000,
      reconnectBaseMs: 500,
      reconnectMaxMs: 2000,
      now: () => nowMs,
      webSocketFactory: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
    });

    const received: string[] = [];
    bridge.onEvent((ev) => received.push(`${ev.sender}:${ev.raw}`));

    await bridge.connect();
    expect(sockets).toHaveLength(1);
    sockets[0].emitOpen();
    expect(bridge.getStatus().status).toBe("connected");

    // Envío duplicado exacto con mismo msgId
    const frame = {
      event: "chat",
      data: { nickname: "Aitana", comment: "!leo", msgId: "dup-1" },
    };
    sockets[0].emitJson(frame);
    sockets[0].emitJson(frame);
    vi.advanceTimersByTime(60);

    expect(received).toEqual(["Aitana:!leo"]);
    expect(bridge.getStatus().dedupedCount).toBe(1);

    // Simular caída de conexión -> backoff exponencial (500ms, luego 1000ms)
    expect(computeBackoffDelayMs(0, 500, 2000)).toBe(500);
    expect(computeBackoffDelayMs(1, 500, 2000)).toBe(1000);
    expect(computeBackoffDelayMs(5, 500, 2000)).toBe(2000);

    sockets[0].emitDrop();
    expect(bridge.getStatus().status).toBe("reconnecting");
    expect(bridge.getStatus().reconnectAttempt).toBe(1);

    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    // Disconnect manual cancela reconexiones futuras
    bridge.disconnect();
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2);
    expect(bridge.getStatus().status).toBe("disconnected");
  });

  it("valida LIVE_BRIDGE_SECRET vía x-live-secret y Authorization Bearer en POST /api/arena/live", async () => {
    // Helper puro
    expect(isAuthorizedLiveRequest(new Headers(), undefined)).toBe(true);
    expect(isAuthorizedLiveRequest(new Headers(), "secreto")).toBe(false);
    expect(
      isAuthorizedLiveRequest(new Headers({ "x-live-secret": "secreto" }), "secreto")
    ).toBe(true);
    expect(
      isAuthorizedLiveRequest(new Headers({ authorization: "Bearer secreto" }), "secreto")
    ).toBe(true);
    expect(
      isAuthorizedLiveRequest(new Headers({ authorization: "Bearer otro" }), "secreto")
    ).toBe(false);

    // Endpoint POST real con secret activo
    process.env.LIVE_BRIDGE_SECRET = "mi-token-prod";
    const payload = JSON.stringify({
      event: "chat",
      data: { nickname: "Luna", comment: "!leo" },
    });

    const unauth = await POST(
      new Request("http://localhost/zodia/api/arena/live", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      })
    );
    expect(unauth.status).toBe(401);

    const wrong = await POST(
      new Request("http://localhost/zodia/api/arena/live", {
        method: "POST",
        headers: { "content-type": "application/json", "x-live-secret": "malo" },
        body: payload,
      })
    );
    expect(wrong.status).toBe(401);

    const okHeader = await POST(
      new Request("http://localhost/zodia/api/arena/live", {
        method: "POST",
        headers: { "content-type": "application/json", "x-live-secret": "mi-token-prod" },
        body: payload,
      })
    );
    expect(okHeader.status).toBe(200);
    const json1 = (await okHeader.json()) as { ok: boolean; event: { sign: string } };
    expect(json1.ok).toBe(true);
    expect(json1.event.sign).toBe("leo");

    const okBearer = await POST(
      new Request("http://localhost/zodia/api/arena/live", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer mi-token-prod",
        },
        body: payload,
      })
    );
    expect(okBearer.status).toBe(200);
  });
});
