import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB, getR2Bucket } from '../../../lib/cloudflare';
import { resolveAstralImage, isPlaceholderImageUrl } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getBlockedUserIds } from '../../../lib/blocks';

export const runtime = 'edge';

let devStories = [];

function parseUtcMs(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s + 'Z';
  }
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function extractR2KeyFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.includes('/api/media/')) {
    const idx = url.indexOf('/api/media/');
    const key = url.slice(idx + '/api/media/'.length).split('?')[0];
    return key || null;
  }
  return null;
}

export async function GET(request) {
  const token = await getAuthUser(request);
  const db = await getDB();
  const rawId = token ? resolveUserId(token) : null;
  const nowMs = Date.now();

  if (!db) {
    const filtered = devStories
      .filter(g => !g.userId?.startsWith('candidate_') && g.userId !== 'zodia_bot')
      .map(g => ({
        ...g,
        isMine: Boolean(rawId && g.userId === rawId),
        stories: (g.stories || []).filter(st => !st.expiresAt || parseUtcMs(st.expiresAt) > nowMs)
      }))
      .filter(g => g.stories.length > 0);

    return NextResponse.json({
      stories: filtered,
      userStories: filtered
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const myId = token ? ((await resolveCanonicalUserId(db, token)) || rawId) : null;
    const blockedIds = myId ? await getBlockedUserIds(db, myId, rawId) : new Set();

    // Traer historias recientes junto con los datos vivos del perfil del autor
    const { results } = await db.prepare(`
      SELECT
        s.*,
        COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), s.author_name, 'Sintonizador') AS live_name,
        COALESCE(u.avatar_url, u.image, s.author_image) AS live_image,
        COALESCE(u.is_verified, 0) AS user_verified,
        COALESCE(p.sign, s.author_sign, 'Cosmos') AS live_sign,
        COALESCE(p.element, 'Éter') AS live_element,
        p.photos AS live_photos,
        COALESCE(p.is_verified, 0) AS profile_verified
      FROM astral_stories s
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN astral_profiles p ON p.user_id = s.user_id
      WHERE s.user_id NOT LIKE 'candidate_%'
        AND s.user_id != 'zodia_bot'
      ORDER BY s.created_at ASC
    `).all();

    const rows = results || [];
    const expiredIds = [];
    const userMap = new Map();

    for (const s of rows) {
      if (blockedIds.has(s.user_id)) continue;
      const expMs = parseUtcMs(s.expires_at);
      if (expMs > 0 && expMs <= nowMs) {
        expiredIds.push(s.id);
        continue;
      }

      const uid = s.user_id;
      const isMine = Boolean((myId && uid === myId) || (rawId && uid === rawId));

      if (!userMap.has(uid)) {
        const resolvedImg = resolveAstralImage({
          photos: s.live_photos,
          image: s.live_image,
          name: s.live_name,
          sign: s.live_sign,
          element: s.live_element
        }, 'avatar');

        userMap.set(uid, {
          userId: uid,
          authorName: s.live_name || 'Sintonizador',
          authorImage: resolvedImg,
          authorSign: s.live_sign || 'Cosmos',
          authorElement: s.live_element || 'Éter',
          isVerified: Boolean(s.user_verified || s.profile_verified),
          isMine,
          latestAtMs: 0,
          stories: []
        });
      }

      const group = userMap.get(uid);
      const createdMs = parseUtcMs(s.created_at);
      if (createdMs > group.latestAtMs) group.latestAtMs = createdMs;

      group.stories.push({
        id: s.id,
        mediaUrl: (s.media_url && !isPlaceholderImageUrl(s.media_url)) ? s.media_url : '',
        caption: s.caption || '',
        vibeTag: s.vibe_tag || '✨ Momento',
        bgTheme: s.bg_theme || 'nebula',
        createdAt: s.created_at,
        expiresAt: s.expires_at
      });
    }

    // Limpieza asíncrona silenciosa de historias expiradas (>24h)
    if (expiredIds.length > 0 && expiredIds.length <= 40) {
      const ph = expiredIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM astral_stories WHERE id IN (${ph})`).bind(...expiredIds).run().catch(() => {});
    }

    const userStories = Array.from(userMap.values()).sort((a, b) => {
      if (a.isMine && !b.isMine) return -1;
      if (!a.isMine && b.isMine) return 1;
      return b.latestAtMs - a.latestAtMs;
    });

    return NextResponse.json({
      stories: userStories,
      userStories
    });
  } catch (err) {
    console.error("Error obteniendo historias efímeras:", err);
    return NextResponse.json({
      stories: [],
      userStories: []
    });
  }
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const { mediaUrl, caption, vibeTag, bgTheme, authorName, authorImage, authorSign } = body;
  const cleanCaption = (caption || '').trim();
  let finalMediaUrl = '';

  if (mediaUrl && typeof mediaUrl === 'string' && !isPlaceholderImageUrl(mediaUrl)) {
    const dbCheck = await getDB();
    const isDeviceMedia =
      mediaUrl.startsWith('/zodia/api/media/') ||
      mediaUrl.startsWith('/api/media/') ||
      (!dbCheck && mediaUrl.startsWith('data:image/'));
    if (!isDeviceMedia) {
      return NextResponse.json({ error: "Solo se permiten imágenes subidas desde tu dispositivo." }, { status: 400 });
    }
    finalMediaUrl = mediaUrl;
  }

  if (!finalMediaUrl && !cleanCaption) {
    return NextResponse.json({ error: "Agrega una foto o escribe un mensaje para tu historia." }, { status: 400 });
  }

  const db = await getDB();
  const rawId = resolveUserId(token);
  const storyId = 'story_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAtIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const safeTheme = ['nebula', 'solar', 'ocean', 'emerald', 'midnight'].includes(bgTheme) ? bgTheme : 'nebula';

  const newStoryItem = {
    id: storyId,
    mediaUrl: finalMediaUrl,
    caption: cleanCaption,
    vibeTag: vibeTag || '✨ Momento',
    bgTheme: safeTheme,
    createdAt: nowIso,
    expiresAt: expiresAtIso
  };

  const resolvedAuthorName = authorName || token.name || 'Sintonizador';
  const resolvedAuthorSign = authorSign || 'Cosmos';
  const rawAuthorImg = authorImage || token.image || null;
  const authorAvatar = !isPlaceholderImageUrl(rawAuthorImg)
    ? rawAuthorImg
    : resolveAstralImage({ name: resolvedAuthorName, sign: resolvedAuthorSign }, 'avatar');

  if (db) {
    try {
      await ensureDatabaseSchema(db);
      const myId = (await resolveCanonicalUserId(db, token)) || rawId;

      await db.prepare(`
        INSERT INTO astral_stories (id, user_id, author_name, author_image, author_sign, media_url, caption, vibe_tag, bg_theme, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        storyId,
        myId,
        resolvedAuthorName,
        authorAvatar,
        resolvedAuthorSign,
        finalMediaUrl,
        cleanCaption || null,
        vibeTag || '✨ Momento',
        safeTheme,
        nowIso,
        expiresAtIso
      ).run();

      return NextResponse.json({
        success: true,
        story: newStoryItem
      });
    } catch (err) {
      console.error("Error insertando historia en D1:", err);
      return NextResponse.json({ error: "No se pudo guardar tu historia." }, { status: 500 });
    }
  }

  // Fallback memoria local
  const existingUserIdx = devStories.findIndex(u => u.userId === rawId);
  if (existingUserIdx >= 0) {
    devStories[existingUserIdx].stories.push(newStoryItem);
  } else {
    devStories.unshift({
      userId: rawId,
      authorName: resolvedAuthorName,
      authorImage: authorAvatar,
      authorSign: resolvedAuthorSign,
      isMine: true,
      stories: [newStoryItem]
    });
  }

  return NextResponse.json({
    success: true,
    story: newStoryItem
  });
}

export async function DELETE(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const storyId = searchParams.get('storyId')?.trim();
  if (!storyId) {
    return NextResponse.json({ error: "storyId requerido" }, { status: 400 });
  }

  const db = await getDB();
  const rawId = resolveUserId(token);

  if (!db) {
    for (const group of devStories) {
      if (group.userId === rawId) {
        group.stories = (group.stories || []).filter(s => s.id !== storyId);
      }
    }
    devStories = devStories.filter(g => (g.stories || []).length > 0);
    return NextResponse.json({ success: true, deletedId: storyId });
  }

  try {
    await ensureDatabaseSchema(db);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;

    const row = await db.prepare(
      "SELECT id, user_id, media_url FROM astral_stories WHERE id = ?"
    ).bind(storyId).first();

    if (!row) {
      return NextResponse.json({ error: "Historia no encontrada" }, { status: 404 });
    }

    if (row.user_id !== myId && row.user_id !== rawId && token.role !== 'admin') {
      return NextResponse.json({ error: "No tienes permiso para eliminar esta historia." }, { status: 403 });
    }

    const r2Key = extractR2KeyFromUrl(row.media_url);
    if (r2Key) {
      const bucket = await getR2Bucket();
      if (bucket) {
        await bucket.delete(r2Key).catch(() => {});
      }
    }

    await db.prepare("DELETE FROM astral_stories WHERE id = ?").bind(storyId).run();

    return NextResponse.json({ success: true, deletedId: storyId });
  } catch (err) {
    console.error("Error eliminando historia en D1:", err);
    return NextResponse.json({ error: "No se pudo eliminar la historia." }, { status: 500 });
  }
}
