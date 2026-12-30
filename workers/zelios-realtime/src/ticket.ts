export type RoomElement = "Fuego" | "Tierra" | "Aire" | "Agua";
export type RoomMode = "1v1" | "2v2" | "3v3" | "4v4" | "coop" | "raid";
export type RoomWeather = "none" | "tormenta_solar" | "marea_astral" | "viento_eter";

export interface RoomTicketPayload {
  sub: string;
  name: string;
  sign: string;
  element: RoomElement;
  level: number;
  maxHp: number;
  atk: number;
  matk: number;
  pdef: number;
  mdef: number;
  spd: number;
  maxZodia: number;
  zodiaRegen: number;
  roomCode: string;
  iat: number;
  exp: number;
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signRoomTicket(
  payload: RoomTicketPayload,
  secret: string
): Promise<string> {
  const enc = new TextEncoder();
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`v1.${payloadB64}`)));
  return `v1.${payloadB64}.${toBase64Url(sig)}`;
}

export async function verifyRoomTicket(
  token: string,
  secret: string,
  expectedRoomCode: string
): Promise<RoomTicketPayload | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  try {
    const [, payloadB64, sigB64] = parts;
    const enc = new TextEncoder();
    const key = await importHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign("HMAC", key, enc.encode(`v1.${payloadB64}`))
    );
    const actualSig = fromBase64Url(sigB64);
    if (!timingSafeEqualBytes(expectedSig, actualSig)) return null;

    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as RoomTicketPayload;
    if (!decoded || typeof decoded !== "object") return null;
    if (!decoded.sub || !decoded.roomCode) return null;
    if (decoded.roomCode.toUpperCase() !== expectedRoomCode.toUpperCase()) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp !== "number" || nowSec > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}
