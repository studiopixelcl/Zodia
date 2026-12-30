import { NextResponse } from 'next/server';
import { getAuthUser, resolveCanonicalUserId } from '../../../../lib/auth-edge';
import { getDB, getEnvVar } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { computeTreeBonuses } from '../../../../zelios/tree-of-life';

export const runtime = 'edge';

const VALID_ELEMENTS = new Set(['Fuego', 'Tierra', 'Aire', 'Agua']);
const VALID_MODES = new Set(['1v1', '2v2', '3v3', '4v4', 'coop', 'raid']);
const VALID_WEATHERS = new Set(['none', 'tormenta_solar', 'marea_astral', 'viento_eter']);

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `ZEL-${suffix}`;
}

async function signTicket(payload, secret) {
  const enc = new TextEncoder();
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`v1.${payloadB64}`)));
  return `v1.${payloadB64}.${toBase64Url(sig)}`;
}

/**
 * POST /api/rpg/room-ticket
 * Emite un ticket HMAC-SHA256 de 15 minutos con el snapshot real del héroe desde D1
 * para conectarse al Worker zelios-realtime (Durable Objects + WebSockets).
 */
export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const rawCode = String(body?.roomCode || '').trim().toUpperCase();
  const roomCode = rawCode && /^[A-Z0-9-]{4,16}$/.test(rawCode) ? rawCode : generateRoomCode();
  const mode = VALID_MODES.has(body?.mode) ? body.mode : '1v1';
  const weather = VALID_WEATHERS.has(body?.weather) ? body.weather : 'none';

  const secret = await getEnvVar('ZELIOS_ROOM_SECRET', '');
  const wsBase =
    process.env.NEXT_PUBLIC_ZELIOS_WS_URL ||
    (await getEnvVar('ZELIOS_REALTIME_WS_URL', ''));

  const db = await getDB();
  const userId = String((await resolveCanonicalUserId(db, token)) || token.id || token.sub || '');

  let name = String(token.name || 'Zelio').slice(0, 28);
  let sign = 'Aries';
  let element = 'Aire';
  let level = 1;
  let treeNodes = [];

  if (db && userId) {
    try {
      await ensureDatabaseSchema(db);
      const userRow = await db
        .prepare('SELECT nombre_actual, name FROM users WHERE id = ?')
        .bind(userId)
        .first();
      if (userRow) name = String(userRow.nombre_actual || userRow.name || name).slice(0, 28);

      const rpgRow = await db
        .prepare('SELECT level, sign, element, extra_state FROM rpg_profiles WHERE user_id = ?')
        .bind(userId)
        .first();
      if (rpgRow) {
        level = Math.max(1, Number(rpgRow.level || 1));
        sign = String(rpgRow.sign || 'Aries');
        element = VALID_ELEMENTS.has(rpgRow.element) ? rpgRow.element : 'Aire';
        if (rpgRow.extra_state) {
          try {
            const extra = JSON.parse(rpgRow.extra_state);
            if (Array.isArray(extra?.zeliosTreeNodes)) treeNodes = extra.zeliosTreeNodes;
          } catch {}
        }
      }
    } catch (err) {
      console.warn('[room-ticket] Error leyendo D1:', err?.message || err);
    }
  }

  const bonuses = computeTreeBonuses(treeNodes);
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: userId,
    name,
    sign,
    element,
    level,
    maxHp: Math.min(400, 96 + level * 14 + bonuses.hp),
    atk: Math.min(80, 18 + level * 3 + bonuses.patk),
    matk: Math.min(80, 20 + level * 3 + bonuses.matk),
    pdef: Math.min(45, 8 + Math.floor(level * 1.4) + bonuses.pdef),
    mdef: Math.min(45, 8 + Math.floor(level * 1.4) + bonuses.mdef),
    spd: Math.min(99, 28 + level * 2 + bonuses.spd),
    maxZodia: Math.min(10, 5 + bonuses.maxPulso),
    zodiaRegen: Math.min(5, (level >= 3 ? 2 : 1) + bonuses.zodiaRegen),
    roomCode,
    iat: nowSec,
    exp: nowSec + 15 * 60,
  };

  if (!secret || !wsBase) {
    return NextResponse.json({
      configured: false,
      roomCode,
      mode,
      weather,
      player: payload,
      message: 'Falta configurar ZELIOS_ROOM_SECRET y NEXT_PUBLIC_ZELIOS_WS_URL para habilitar WebSockets en vivo.',
    });
  }

  const ticket = await signTicket(payload, secret);
  const cleanBase = wsBase.replace(/\/+$/, '');
  const wsUrl = `${cleanBase}/rooms/${encodeURIComponent(roomCode)}/ws?ticket=${encodeURIComponent(ticket)}&mode=${mode}&weather=${weather}`;

  return NextResponse.json({
    configured: true,
    roomCode,
    mode,
    weather,
    ticket,
    wsUrl,
    player: payload,
  });
}
