import { NextResponse } from 'next/server';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { sanitizePlainText } from '../../../../lib/security';

export const runtime = 'edge';

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const memoryRooms = new Map();

function sanitizePlayer(raw, fallbackName = 'Viajero Astral') {
  return {
    name: sanitizePlainText(raw?.name || fallbackName, 40) || fallbackName,
    sign: sanitizePlainText(raw?.sign || 'Leo', 20) || 'Leo',
    element: sanitizePlainText(raw?.element || 'Fuego', 16) || 'Fuego',
  };
}

function buildSharePayload(roomCode) {
  const shareText = `🌌 ¡Te desafío a una partida de Ludo Astral en Zodia! 🎲\n\nÚnete a mi sala cósmica con el código: *${roomCode}*\nEntra a jugar aquí: https://zodia.studiopixel.cl/zodia/dashboard?tab=juegos&game=ludo&room=${roomCode}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
  return { shareText, whatsappUrl };
}

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase().slice(0, 12);
}

function rowToRoom(row) {
  if (!row) return null;
  try {
    return {
      code: row.code,
      mode: row.mode || 'duelo',
      status: row.status || 'waiting',
      host: JSON.parse(row.host_json || '{}'),
      players: JSON.parse(row.players_json || '[]'),
      createdAt: Number(row.created_at || Date.now()),
      updatedAt: Number(row.updated_at || Date.now()),
    };
  } catch {
    return null;
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const action = body?.action;
    const db = await getDB();
    const now = Date.now();

    if (action === 'create') {
      const player = sanitizePlayer(body?.player, 'Viajero Astral');
      const mode = body?.mode === 'clasico' ? 'clasico' : 'duelo';
      const newCode = 'ZOD-' + Math.floor(1000 + Math.random() * 9000);
      const newRoom = {
        code: newCode,
        createdAt: now,
        updatedAt: now,
        host: player,
        players: [player],
        status: 'waiting',
        mode,
      };

      if (db) {
        await ensureDatabaseSchema(db);
        // Limpiar salas expiradas (>24h) de forma liviana
        await db.prepare('DELETE FROM ludo_rooms WHERE updated_at < ?').bind(now - ROOM_TTL_MS).run().catch(() => {});
        await db
          .prepare(`
            INSERT OR REPLACE INTO ludo_rooms (code, mode, status, host_json, players_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(newCode, mode, 'waiting', JSON.stringify(player), JSON.stringify([player]), now, now)
          .run();
      } else {
        memoryRooms.set(newCode, newRoom);
      }

      const { shareText, whatsappUrl } = buildSharePayload(newCode);
      return NextResponse.json({
        success: true,
        roomCode: newCode,
        shareText,
        whatsappUrl,
        room: newRoom,
      });
    }

    if (action === 'join') {
      const roomCode = normalizeCode(body?.roomCode);
      if (!roomCode) {
        return NextResponse.json({ success: false, error: 'Ingresa un código de sala válido.' }, { status: 400 });
      }

      const player = sanitizePlayer(body?.player, 'Invitado Astral');
      let room = null;

      if (db) {
        await ensureDatabaseSchema(db);
        const row = await db.prepare('SELECT * FROM ludo_rooms WHERE code = ?').bind(roomCode).first();
        room = rowToRoom(row);
      } else {
        room = memoryRooms.get(roomCode) || null;
      }

      if (!room || now - room.updatedAt > ROOM_TTL_MS) {
        return NextResponse.json(
          { success: false, error: 'La sala cósmica no existe o ha expirado.' },
          { status: 404 }
        );
      }

      if (room.players.length >= 4) {
        return NextResponse.json({ success: false, error: 'La sala ya está llena.' }, { status: 400 });
      }

      const alreadyJoined = room.players.some(
        (p) => String(p.name || '').toLowerCase() === player.name.toLowerCase()
      );
      if (!alreadyJoined) {
        room.players.push(player);
      }
      room.updatedAt = now;

      if (db) {
        await db
          .prepare('UPDATE ludo_rooms SET players_json = ?, updated_at = ? WHERE code = ?')
          .bind(JSON.stringify(room.players), now, roomCode)
          .run();
      } else {
        memoryRooms.set(roomCode, room);
      }

      return NextResponse.json({ success: true, roomCode, room });
    }

    return NextResponse.json({ success: false, error: 'Acción no válida' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error?.message || 'Error interno' }, { status: 500 });
  }
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const roomCode = normalizeCode(searchParams.get('roomCode'));

  if (!roomCode) {
    return NextResponse.json({ success: false, error: 'Falta código de sala' }, { status: 400 });
  }

  const db = await getDB();
  let room = null;

  if (db) {
    await ensureDatabaseSchema(db);
    const row = await db.prepare('SELECT * FROM ludo_rooms WHERE code = ?').bind(roomCode).first();
    room = rowToRoom(row);
  } else {
    room = memoryRooms.get(roomCode) || null;
  }

  if (!room || Date.now() - room.updatedAt > ROOM_TTL_MS) {
    return NextResponse.json({ success: false, error: 'Sala no encontrada o expirada' }, { status: 404 });
  }

  return NextResponse.json({ success: true, room });
}
