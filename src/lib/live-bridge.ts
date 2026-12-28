import type { BoardClimate, GiftKind, LiveEvent, SignId } from "@/src/types/game";
import { GIFT_META, SIGNS } from "@/src/game/signs";

export type LiveBridgeMode = "mock" | "ws";

export type LiveBridgeStatus =
  | "idle"
  | "connected"
  | "connecting"
  | "reconnecting"
  | "disconnected"
  | "error";

export interface LiveBridgeSnapshot {
  mode: LiveBridgeMode;
  status: LiveBridgeStatus;
  endpoint?: string;
  lastError?: string;
  receivedCount: number;
  dedupedCount: number;
  queuedCount: number;
  droppedCount: number;
  reconnectAttempt: number;
}

export type LiveEventHandler = (event: LiveEvent) => void;

export interface LiveBridgeAdapter {
  readonly mode: LiveBridgeMode;
  connect(): Promise<void>;
  disconnect(): void;
  getStatus(): LiveBridgeSnapshot;
  onEvent(handler: LiveEventHandler): () => void;
  emitMock(event: LiveEvent): void;
}

/** Interfaz mínima compatible con `WebSocket` estándar (permite mocks en tests). */
export interface WebSocketLike {
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  close(): void;
}

export interface LiveBridgeConfig {
  mode?: LiveBridgeMode;
  wsUrl?: string;
  /** Intervalo mínimo entre despachos al motor para suavizar ráfagas (ms). Default: 120. */
  minDispatchIntervalMs?: number;
  /** Máximo de eventos retenidos en la cola suave antes de descartar el más antiguo. */
  maxQueueSize?: number;
  /** Ventana de deduplicación para eventos repetidos (ms). Default: 4000. */
  dedupeWindowMs?: number;
  /** Delay base para reconexión exponencial (ms). Default: 1000. */
  reconnectBaseMs?: number;
  /** Tope de espera en reconexión exponencial (ms). Default: 30000. */
  reconnectMaxMs?: number;
  /** Máximo de intentos de reconexión consecutivos. Default: 10. */
  maxReconnectAttempts?: number;
  /** Factory opcional de WebSocket (útil para pruebas unitarias). */
  webSocketFactory?: (url: string) => WebSocketLike;
  /** Reloj inyectable para pruebas deterministas. */
  now?: () => number;
}

const SIGN_ALIASES: Record<string, SignId> = {
  leo: "leo",
  capricornio: "capricornio",
  capri: "capricornio",
  geminis: "geminis",
  géminis: "geminis",
  gemini: "geminis",
  piscis: "piscis",
  pisces: "piscis",
};

const CLIMATE_ALIASES: Record<string, BoardClimate> = {
  despejado: "despejado",
  solar: "solar",
  sol: "solar",
  bruma: "bruma",
  marea: "bruma",
  aurora: "aurora",
};

const GIFT_ALIASES: Record<string, GiftKind> = {
  rosa: "rosa",
  rose: "rosa",
  corazon: "corazon",
  corazón: "corazon",
  heart: "corazon",
  fingerheart: "corazon",
  "finger heart": "corazon",
  galaxia: "galaxia",
  galaxy: "galaxia",
};

function sanitizeSender(sender: string | undefined): string {
  const clean = (sender ?? "Invitado").trim().replace(/[<>]/g, "").slice(0, 24);
  return clean.length > 0 ? clean : "Invitado";
}

function makeEventId(prefix: string, timestamp: number, seqHint?: number): string {
  const suffix = seqHint !== undefined ? String(seqHint) : Math.floor(timestamp % 1000000).toString(36);
  return `${prefix}-${timestamp}-${suffix}`;
}

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Deduplicador simple con ventana temporal (TTL) y tope de memoria.
 * Evita procesar dos veces un mismo frame reenviado por TikFinity o webhooks.
 */
export class EventDeduplicator {
  private seen = new Map<string, number>();

  constructor(
    private readonly ttlMs = 4000,
    private readonly maxKeys = 200
  ) {}

  private buildKey(event: LiveEvent): string {
    // Si viene un msgId/id explícito de plataforma (no autogenerado genérico), se usa como clave directa.
    if (event.id && !/^(cmd|clima|gift)-\d+-/.test(event.id)) {
      return `id:${event.id}`;
    }
    return `sig:${event.type}:${event.sender.toLowerCase()}:${event.raw.toLowerCase()}`;
  }

  /** Devuelve `true` si el evento es duplicado y debe omitirse. */
  isDuplicate(event: LiveEvent, now = Date.now()): boolean {
    this.prune(now);
    const key = this.buildKey(event);
    const seenAt = this.seen.get(key);
    if (seenAt !== undefined && now - seenAt < this.ttlMs) {
      return true;
    }

    if (this.seen.size >= this.maxKeys) {
      const oldestKey = this.seen.keys().next().value;
      if (oldestKey !== undefined) {
        this.seen.delete(oldestKey);
      }
    }
    this.seen.set(key, now);
    return false;
  }

  clear(): void {
    this.seen.clear();
  }

  get size(): number {
    return this.seen.size;
  }

  private prune(now: number): void {
    for (const [key, seenAt] of this.seen.entries()) {
      if (now - seenAt >= this.ttlMs) {
        this.seen.delete(key);
      }
    }
  }
}

/**
 * Cola suave para ráfagas en directo: limita el tamaño máximo y entrega eventos
 * al ritmo configurado sin saturar el motor puro ni bloquear la UI.
 */
export class SoftEventQueue {
  private queue: LiveEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dropped = 0;

  constructor(
    private readonly onDispatch: (event: LiveEvent) => void,
    private readonly minIntervalMs = 120,
    private readonly maxSize = 40
  ) {}

  enqueue(event: LiveEvent): { dropped: boolean } {
    let didDrop = false;
    if (this.queue.length >= this.maxSize) {
      this.queue.shift();
      this.dropped += 1;
      didDrop = true;
    }
    this.queue.push(event);
    this.scheduleFlush();
    return { dropped: didDrop };
  }

  clear(): void {
    this.queue = [];
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  get size(): number {
    return this.queue.length;
  }

  get droppedCount(): number {
    return this.dropped;
  }

  private scheduleFlush(): void {
    if (this.timer !== null) return;
    if (this.minIntervalMs <= 0) {
      this.flushOne();
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flushOne();
    }, this.minIntervalMs);
  }

  private flushOne(): void {
    const next = this.queue.shift();
    if (next) {
      this.onDispatch(next);
    }
    if (this.queue.length > 0) {
      this.scheduleFlush();
    }
  }
}

/** Calcula el tiempo de espera exponencial acotado para reconexiones WebSocket. */
export function computeBackoffDelayMs(
  attempt: number,
  baseMs = 1000,
  maxMs = 30000
): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(maxMs, baseMs * 2 ** safeAttempt);
}

/**
 * Parsea un comando de chat simulado o proveniente de un WebSocket (ej. TikFinity).
 * Reglas: solo votos amigables, cambios de clima simétricos y menciones estéticas.
 */
export function parseChatCommand(
  rawText: string,
  senderInput?: string,
  options?: { timestamp?: number; id?: string }
): LiveEvent | null {
  const text = rawText.trim();
  if (!text) return null;

  const sender = sanitizeSender(senderInput);
  const timestamp = options?.timestamp ?? Date.now();

  // Comandos con prefijo "!"
  if (text.startsWith("!")) {
    const parts = text.slice(1).trim().split(/\s+/);
    const cmdRaw = parts[0] ?? "";
    const cmd = normalizeToken(cmdRaw);
    const arg = normalizeToken(parts[1] ?? "");

    if (cmd in SIGN_ALIASES) {
      const sign = SIGN_ALIASES[cmd];
      return {
        id: options?.id ?? makeEventId("cmd", timestamp),
        type: "chat_command",
        sender,
        raw: `!${cmd}`,
        command: "vote_sign",
        sign,
        message: `Apoya a ${SIGNS[sign].name}`,
        timestamp,
      };
    }

    if (cmd === "clima" && arg in CLIMATE_ALIASES) {
      const climate = CLIMATE_ALIASES[arg];
      return {
        id: options?.id ?? makeEventId("clima", timestamp),
        type: "chat_command",
        sender,
        raw: `!clima ${arg}`,
        command: "climate_pulse",
        climate,
        message: `Solicita clima ${climate}`,
        timestamp,
      };
    }
  }

  return null;
}

export function createGiftEvent(
  giftInput: string,
  senderInput?: string,
  options?: { timestamp?: number; id?: string }
): LiveEvent | null {
  const normalized = normalizeToken(giftInput);
  const gift = GIFT_ALIASES[normalized];
  if (!gift) return null;

  const sender = sanitizeSender(senderInput);
  const timestamp = options?.timestamp ?? Date.now();
  const meta = GIFT_META[gift];

  return {
    id: options?.id ?? makeEventId("gift", timestamp),
    type: "gift",
    sender,
    raw: gift,
    gift,
    climate: meta.climate,
    message: `Envió ${meta.label} (${meta.description})`,
    timestamp,
  };
}

/**
 * Normaliza un payload JSON genérico recibido desde POST /api/arena/live o desde un
 * WebSocket externo tipo TikFinity (`{ event: "chat" | "gift", data: { ... } }`).
 */
export function normalizeIncomingPayload(
  payload: unknown,
  options?: { timestamp?: number }
): LiveEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const timestamp = options?.timestamp ?? Date.now();

  // Formato directo LiveEvent simplificado
  if (obj.type === "gift" && typeof obj.gift === "string") {
    return createGiftEvent(obj.gift, typeof obj.sender === "string" ? obj.sender : undefined, {
      timestamp,
      id: typeof obj.id === "string" ? obj.id : undefined,
    });
  }
  if (obj.type === "chat_command" && typeof obj.raw === "string") {
    return parseChatCommand(obj.raw, typeof obj.sender === "string" ? obj.sender : undefined, {
      timestamp,
      id: typeof obj.id === "string" ? obj.id : undefined,
    });
  }

  // Formato genérico tipo TikFinity / webhook desacoplado
  const eventName = typeof obj.event === "string" ? obj.event.toLowerCase() : "";
  const data = obj.data && typeof obj.data === "object" ? (obj.data as Record<string, unknown>) : obj;
  const sender =
    typeof data.nickname === "string"
      ? data.nickname
      : typeof data.uniqueId === "string"
      ? data.uniqueId
      : typeof data.sender === "string"
      ? data.sender
      : "Espectador";

  const platformMsgId =
    typeof data.msgId === "string" && data.msgId.trim()
      ? data.msgId.trim()
      : typeof data.eventId === "string" && data.eventId.trim()
      ? data.eventId.trim()
      : typeof obj.msgId === "string" && obj.msgId.trim()
      ? obj.msgId.trim()
      : undefined;

  const platformTs =
    typeof data.createTime === "number" && Number.isFinite(data.createTime)
      ? data.createTime
      : timestamp;

  if (eventName === "chat" || eventName === "comment") {
    const comment =
      typeof data.comment === "string"
        ? data.comment
        : typeof data.message === "string"
        ? data.message
        : "";
    return parseChatCommand(comment, sender, { timestamp: platformTs, id: platformMsgId });
  }

  if (eventName === "gift") {
    const giftName =
      typeof data.giftName === "string"
        ? data.giftName
        : typeof data.gift === "string"
        ? data.gift
        : "";
    // Para combos de regalos de TikFinity, incluir repeatCount en el ID evita falsos duplicados entre combos.
    const giftId =
      platformMsgId && typeof data.repeatCount === "number"
        ? `${platformMsgId}-x${data.repeatCount}`
        : platformMsgId;
    return createGiftEvent(giftName, sender, { timestamp: platformTs, id: giftId });
  }

  return null;
}

class MockLiveBridge implements LiveBridgeAdapter {
  readonly mode: LiveBridgeMode = "mock";
  private handlers = new Set<LiveEventHandler>();
  private status: LiveBridgeStatus = "connected";
  private receivedCount = 0;
  private dedupedCount = 0;
  private readonly deduper: EventDeduplicator;
  private readonly queue: SoftEventQueue;
  private readonly now: () => number;

  constructor(config?: LiveBridgeConfig) {
    this.now = config?.now ?? (() => Date.now());
    this.deduper = new EventDeduplicator(config?.dedupeWindowMs ?? 1500);
    this.queue = new SoftEventQueue(
      (event) => this.dispatchNow(event),
      config?.minDispatchIntervalMs ?? 0,
      config?.maxQueueSize ?? 40
    );
  }

  async connect(): Promise<void> {
    this.status = "connected";
  }

  disconnect(): void {
    this.queue.clear();
    this.status = "disconnected";
  }

  getStatus(): LiveBridgeSnapshot {
    return {
      mode: this.mode,
      status: this.status,
      endpoint: "local://mock-queue",
      receivedCount: this.receivedCount,
      dedupedCount: this.dedupedCount,
      queuedCount: this.queue.size,
      droppedCount: this.queue.droppedCount,
      reconnectAttempt: 0,
    };
  }

  onEvent(handler: LiveEventHandler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  emitMock(event: LiveEvent): void {
    if (this.deduper.isDuplicate(event, this.now())) {
      this.dedupedCount += 1;
      return;
    }
    this.queue.enqueue(event);
  }

  private dispatchNow(event: LiveEvent): void {
    this.receivedCount += 1;
    for (const handler of this.handlers) {
      handler(event);
    }
  }
}

/**
 * Conector WebSocket desacoplado listo para TikFinity local (ej. ws://127.0.0.1:21213/)
 * o un Worker/proxy propio. Incluye reconexión exponencial, deduplicación y cola suave.
 * No usa SDK privados ni tokens en el cliente.
 */
export class WebSocketLiveBridge implements LiveBridgeAdapter {
  readonly mode: LiveBridgeMode = "ws";
  private handlers = new Set<LiveEventHandler>();
  private socket: WebSocketLike | null = null;
  private status: LiveBridgeStatus = "idle";
  private lastError: string | undefined;
  private receivedCount = 0;
  private dedupedCount = 0;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manualDisconnect = false;

  private readonly deduper: EventDeduplicator;
  private readonly queue: SoftEventQueue;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;
  private readonly maxReconnectAttempts: number;
  private readonly webSocketFactory: (url: string) => WebSocketLike;
  private readonly hasCustomFactory: boolean;
  private readonly now: () => number;

  constructor(
    private readonly url: string,
    config?: LiveBridgeConfig
  ) {
    this.now = config?.now ?? (() => Date.now());
    this.deduper = new EventDeduplicator(config?.dedupeWindowMs ?? 4000);
    this.queue = new SoftEventQueue(
      (event) => this.dispatchNow(event),
      config?.minDispatchIntervalMs ?? 120,
      config?.maxQueueSize ?? 40
    );
    this.reconnectBaseMs = config?.reconnectBaseMs ?? 1000;
    this.reconnectMaxMs = config?.reconnectMaxMs ?? 30000;
    this.maxReconnectAttempts = config?.maxReconnectAttempts ?? 10;
    this.hasCustomFactory = Boolean(config?.webSocketFactory);
    this.webSocketFactory =
      config?.webSocketFactory ?? ((endpoint: string) => new WebSocket(endpoint) as unknown as WebSocketLike);
  }

  async connect(): Promise<void> {
    this.manualDisconnect = false;
    this.clearReconnectTimer();

    if (!this.url) {
      this.status = "error";
      this.lastError = "Falta configurar NEXT_PUBLIC_TIKFINITY_WS_URL.";
      return;
    }

    if (!this.hasWebSocketSupport()) {
      this.status = "error";
      this.lastError = "WebSocket no disponible en este entorno.";
      return;
    }

    this.closeSocket();
    this.status = this.reconnectAttempt > 0 ? "reconnecting" : "connecting";
    this.lastError = undefined;

    try {
      const ws = this.webSocketFactory(this.url);
      this.socket = ws;

      ws.onopen = () => {
        this.status = "connected";
        this.lastError = undefined;
        this.reconnectAttempt = 0;
      };

      ws.onmessage = (msg) => {
        this.handleRawMessage(msg.data);
      };

      ws.onerror = () => {
        this.status = "error";
        this.lastError = "No se pudo conectar al WebSocket configurado.";
      };

      ws.onclose = () => {
        this.socket = null;
        if (this.manualDisconnect) {
          this.status = "disconnected";
          return;
        }
        this.scheduleReconnect();
      };
    } catch (err) {
      this.status = "error";
      this.lastError = err instanceof Error ? err.message : "Error de conexión WebSocket.";
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.queue.clear();
    this.closeSocket();
    this.status = "disconnected";
    this.reconnectAttempt = 0;
  }

  getStatus(): LiveBridgeSnapshot {
    return {
      mode: this.mode,
      status: this.status,
      endpoint: this.url,
      lastError: this.lastError,
      receivedCount: this.receivedCount,
      dedupedCount: this.dedupedCount,
      queuedCount: this.queue.size,
      droppedCount: this.queue.droppedCount,
      reconnectAttempt: this.reconnectAttempt,
    };
  }

  onEvent(handler: LiveEventHandler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  emitMock(event: LiveEvent): void {
    this.acceptEvent(event);
  }

  private handleRawMessage(rawData: unknown): void {
    try {
      const parsed: unknown =
        typeof rawData === "string" ? JSON.parse(rawData) : rawData;
      const normalized = normalizeIncomingPayload(parsed, { timestamp: this.now() });
      if (normalized) {
        this.acceptEvent(normalized);
      }
    } catch {
      // Ignorar frames JSON malformados sin interrumpir la transmisión.
    }
  }

  private acceptEvent(event: LiveEvent): void {
    if (this.deduper.isDuplicate(event, this.now())) {
      this.dedupedCount += 1;
      return;
    }
    this.queue.enqueue(event);
  }

  private dispatchNow(event: LiveEvent): void {
    this.receivedCount += 1;
    for (const handler of this.handlers) {
      handler(event);
    }
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect || this.reconnectTimer !== null) return;
    if (this.reconnectAttempt >= this.maxReconnectAttempts) {
      this.status = "error";
      this.lastError = "Límite de reintentos WebSocket alcanzado.";
      return;
    }

    const delayMs = computeBackoffDelayMs(
      this.reconnectAttempt,
      this.reconnectBaseMs,
      this.reconnectMaxMs
    );
    this.reconnectAttempt += 1;
    this.status = "reconnecting";

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(): void {
    if (this.socket) {
      const current = this.socket;
      this.socket = null;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      current.close();
    }
  }

  private hasWebSocketSupport(): boolean {
    return typeof WebSocket !== "undefined" || this.hasCustomFactory;
  }
}

export function createLiveBridge(config?: LiveBridgeConfig): LiveBridgeAdapter {
  const mode = config?.mode ?? (process.env.NEXT_PUBLIC_LIVE_MODE === "ws" ? "ws" : "mock");
  const wsUrl = config?.wsUrl ?? process.env.NEXT_PUBLIC_TIKFINITY_WS_URL ?? "";

  if (mode === "ws" && wsUrl) {
    return new WebSocketLiveBridge(wsUrl, config);
  }
  return new MockLiveBridge(config);
}

export const SAMPLE_MOCK_EVENTS: Array<{ label: string; kind: "cmd" | "gift"; value: string; sender: string }> = [
  { label: "!leo", kind: "cmd", value: "!leo", sender: "Aitana_Live" },
  { label: "!capricornio", kind: "cmd", value: "!capricornio", sender: "Roca_99" },
  { label: "!geminis", kind: "cmd", value: "!geminis", sender: "DobleEco" },
  { label: "!piscis", kind: "cmd", value: "!piscis", sender: "MareaSur" },
  { label: "Rosa", kind: "gift", value: "rosa", sender: "Solarix" },
  { label: "Corazón", kind: "gift", value: "corazon", sender: "NubeCian" },
  { label: "Galaxia", kind: "gift", value: "galaxia", sender: "Astrolab" },
];
