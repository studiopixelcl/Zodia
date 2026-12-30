import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB, getR2Bucket } from '../../../lib/cloudflare';
import { resolveAstralImage, isPlaceholderImageUrl } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { sendNotification } from '../../../lib/push-notifications';
import { getBlockedUserIds } from '../../../lib/blocks';
import { checkRateLimit } from '../../../lib/security';

export const runtime = 'edge';

let devFeed = [];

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
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const vibeFilter = searchParams.get('vibe')?.toLowerCase() || 'todos';
  const elementFilter = searchParams.get('element')?.toLowerCase() || 'todos';
  const authorFilter = searchParams.get('userId')?.trim() || '';
  const searchQuery = searchParams.get('q')?.trim().toLowerCase() || '';
  const savedOnly = searchParams.get('saved') === '1';
  const postIdFilter = searchParams.get('postId')?.trim() || '';
  const beforeCursor = searchParams.get('before')?.trim() || '';
  const rawLimit = parseInt(searchParams.get('limit') || '40', 10);
  const pageLimit = Number.isFinite(rawLimit) ? Math.min(60, Math.max(1, rawLimit)) : 40;

  const db = await getDB();
  const rawId = resolveUserId(token);

  if (!db) {
    let filtered = devFeed.filter(p => !p.user_id?.startsWith('candidate_') && p.user_id !== 'zodia_bot');
    if (vibeFilter !== 'todos') {
      filtered = filtered.filter(p => (p.vibe_tag || '').toLowerCase().includes(vibeFilter));
    }
    if (elementFilter !== 'todos') {
      filtered = filtered.filter(p => (p.author_element || '').toLowerCase() === elementFilter);
    }
    if (authorFilter) {
      filtered = filtered.filter(p => p.user_id === authorFilter);
    }
    return NextResponse.json({ posts: filtered });
  }

  try {
    await ensureDatabaseSchema(db);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;
    const blockedIds = await getBlockedUserIds(db, myId, rawId);

    let query = `
      SELECT
        p.*,
        COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), p.author_name, 'Sintonizador') AS live_name,
        COALESCE(u.avatar_url, u.image, p.author_image) AS live_image,
        COALESCE(u.is_verified, 0) AS user_verified,
        COALESCE(ap.sign, p.author_sign, 'Cosmos') AS live_sign,
        COALESCE(ap.element, p.author_element, 'Éter') AS live_element,
        ap.photos AS live_photos,
        COALESCE(ap.is_verified, 0) AS profile_verified
      FROM feed_posts p
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN astral_profiles ap ON ap.user_id = p.user_id
    `;

    const binds = [];
    const whereClauses = [
      "p.user_id NOT LIKE 'candidate_%'",
      "p.user_id != 'zodia_bot'"
    ];

    if (blockedIds.size > 0) {
      const blockedList = Array.from(blockedIds);
      whereClauses.push(`p.user_id NOT IN (${blockedList.map(() => '?').join(',')})`);
      binds.push(...blockedList);
    }

    if (postIdFilter) {
      whereClauses.push(`p.id = ?`);
      binds.push(postIdFilter);
    }
    if (beforeCursor) {
      whereClauses.push(`p.created_at < ?`);
      binds.push(beforeCursor);
    }
    if (vibeFilter !== 'todos') {
      whereClauses.push(`LOWER(p.vibe_tag) LIKE ?`);
      binds.push(`%${vibeFilter}%`);
    }
    if (elementFilter !== 'todos') {
      whereClauses.push(`LOWER(COALESCE(ap.element, p.author_element, '')) = ?`);
      binds.push(elementFilter);
    }
    if (authorFilter) {
      whereClauses.push(`p.user_id = ?`);
      binds.push(authorFilter);
    }
    if (searchQuery) {
      whereClauses.push(`(LOWER(COALESCE(p.content, '')) LIKE ? OR LOWER(COALESCE(u.nombre_actual, u.name, p.author_name, '')) LIKE ?)`);
      binds.push(`%${searchQuery}%`, `%${searchQuery}%`);
    }
    if (savedOnly) {
      whereClauses.push(`EXISTS (SELECT 1 FROM feed_bookmarks b WHERE b.post_id = p.id AND b.user_id IN (?, ?))`);
      binds.push(myId, rawId);
    }

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    query += ` ORDER BY p.created_at DESC LIMIT ?`;
    binds.push(pageLimit + 1);

    const { results } = await db.prepare(query).bind(...binds).all();
    const rawRows = results || [];
    const hasMore = rawRows.length > pageLimit;
    const rows = hasMore ? rawRows.slice(0, pageLimit) : rawRows;

    // Consultas agregadas en lote (evita 8 subconsultas correlacionadas por fila)
    const reactionsByPost = new Map();
    const myReactionsByPost = new Map();
    const commentsByPost = new Map();
    const bookmarkedSet = new Set();

    if (rows.length > 0) {
      const postIds = rows.map(r => r.id);
      const ph = postIds.map(() => '?').join(',');

      const [reactRes, myReactRes, commentRes, bookmarkRes] = await Promise.all([
        db.prepare(`
          SELECT post_id, type, COUNT(*) AS cnt
          FROM feed_reactions
          WHERE post_id IN (${ph})
          GROUP BY post_id, type
        `).bind(...postIds).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT post_id, type
          FROM feed_reactions
          WHERE post_id IN (${ph}) AND user_id IN (?, ?)
        `).bind(...postIds, myId, rawId).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT post_id, COUNT(*) AS cnt
          FROM feed_comments
          WHERE post_id IN (${ph})
          GROUP BY post_id
        `).bind(...postIds).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT post_id
          FROM feed_bookmarks
          WHERE post_id IN (${ph}) AND user_id IN (?, ?)
        `).bind(...postIds, myId, rawId).all().catch(() => ({ results: [] }))
      ]);

      for (const r of (reactRes?.results || [])) {
        if (!reactionsByPost.has(r.post_id)) {
          reactionsByPost.set(r.post_id, { resonate: 0, fire: 0, love: 0, cosmos: 0, laugh: 0 });
        }
        const entry = reactionsByPost.get(r.post_id);
        if (r.type in entry) entry[r.type] = Number(r.cnt || 0);
      }

      for (const r of (myReactRes?.results || [])) {
        if (!myReactionsByPost.has(r.post_id)) myReactionsByPost.set(r.post_id, new Set());
        myReactionsByPost.get(r.post_id).add(r.type);
      }

      for (const c of (commentRes?.results || [])) {
        commentsByPost.set(c.post_id, Number(c.cnt || 0));
      }

      for (const b of (bookmarkRes?.results || [])) {
        bookmarkedSet.add(b.post_id);
      }
    }

    const posts = rows.map(row => {
      let poll = null;
      if (row.poll_data) {
        try {
          poll = typeof row.poll_data === 'string' ? JSON.parse(row.poll_data) : row.poll_data;
        } catch {
          poll = null;
        }
      }
      let music_track = null;
      if (row.music_data) {
        try {
          music_track = typeof row.music_data === 'string' ? JSON.parse(row.music_data) : row.music_data;
        } catch {
          music_track = null;
        }
      }

      const resolvedAvatar = resolveAstralImage({
        photos: row.live_photos,
        image: row.live_image,
        name: row.live_name,
        sign: row.live_sign,
        element: row.live_element
      }, 'avatar');

      const uniqueMyReactions = myReactionsByPost.has(row.id)
        ? Array.from(myReactionsByPost.get(row.id))
        : [];
      const rx = reactionsByPost.get(row.id) || { resonate: 0, fire: 0, love: 0, cosmos: 0, laugh: 0 };

      return {
        id: row.id,
        user_id: row.user_id,
        author_name: row.live_name,
        author_image: resolvedAvatar,
        author_sign: row.live_sign,
        author_element: row.live_element,
        author_verified: Boolean(row.user_verified || row.profile_verified),
        is_mine: Boolean(row.user_id === myId || row.user_id === rawId),
        content: row.content || '',
        media_url: (row.media_url && !isPlaceholderImageUrl(row.media_url)) ? row.media_url : null,
        vibe_tag: row.vibe_tag || '',
        poll,
        music_track,
        created_at: row.created_at,
        commentsCount: commentsByPost.get(row.id) || 0,
        reactions: rx,
        userReactions: uniqueMyReactions,
        is_bookmarked: bookmarkedSet.has(row.id)
      };
    });

    const nextCursor = hasMore && rows.length > 0 ? rows[rows.length - 1].created_at : null;
    return NextResponse.json({ posts, hasMore, nextCursor });
  } catch (err) {
    console.error("Error obteniendo publicaciones del feed:", err);
    return NextResponse.json({ posts: [] });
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

  const { action } = body;
  const db = await getDB();
  const rawId = resolveUserId(token);

  if (db) {
    await ensureDatabaseSchema(db);
    const rl = await checkRateLimit(db, `feed:${rawId}`, action === 'create_post' ? 12 : 60, 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Estás publicando muy rápido. Espera unos minutos.' }, { status: 429 });
    }
  }

  // ── 1. CREAR PUBLICACIÓN EN EL MURO ──
  if (action === 'create_post') {
    const { content, vibeTag, mediaUrl, authorName, authorImage, authorSign, authorElement, poll, musicTrack } = body;
    const cleanText = (content || '').trim();

    const sanitizedPoll = (poll && poll.question && Array.isArray(poll.options) && poll.options.length >= 2) ? {
      question: poll.question.trim(),
      options: poll.options.map((opt, i) => ({
        id: opt.id || `opt_${Date.now()}_${i}`,
        text: (typeof opt === 'string' ? opt : opt.text).trim(),
        votes: 0
      })).filter(o => o.text.length > 0),
      voters: {}
    } : null;

    const validPoll = (sanitizedPoll && sanitizedPoll.options.length >= 2) ? sanitizedPoll : null;

    if (mediaUrl && typeof mediaUrl === 'string') {
      const isUploadedMedia =
        mediaUrl.startsWith('/zodia/api/media/') ||
        mediaUrl.startsWith('/api/media/') ||
        (!db && mediaUrl.startsWith('data:image/'));
      if (!isUploadedMedia) {
        return NextResponse.json({ error: "Solo se permiten fotos subidas directamente desde tu dispositivo." }, { status: 400 });
      }
    }

    if (!cleanText && !mediaUrl && !validPoll) {
      return NextResponse.json({ error: "Escribe algo, adjunta una foto o añade una encuesta." }, { status: 400 });
    }

    const newPostId = 'post_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const resolvedName = authorName || token.name || 'Sintonizador';
    const resolvedSign = authorSign || 'Cosmos';
    const resolvedElement = authorElement || 'Éter';
    const nowIso = new Date().toISOString();

    let myId = rawId;
    if (db) {
      await ensureDatabaseSchema(db);
      myId = (await resolveCanonicalUserId(db, token)) || rawId;
    }

    const newPost = {
      id: newPostId,
      user_id: myId,
      author_name: resolvedName,
      author_image: resolveAstralImage({ image: authorImage || token.image, name: resolvedName, sign: resolvedSign, element: resolvedElement }, 'avatar'),
      author_sign: resolvedSign,
      author_element: resolvedElement,
      author_verified: false,
      is_mine: true,
      content: cleanText,
      media_url: mediaUrl || null,
      vibe_tag: vibeTag || '✨ Reflexión',
      poll: validPoll,
      music_track: musicTrack || null,
      created_at: nowIso,
      commentsCount: 0,
      reactions: { resonate: 0, fire: 0, love: 0, cosmos: 0, laugh: 0 },
      userReactions: []
    };

    if (db) {
      try {
        const pollJson = newPost.poll ? JSON.stringify(newPost.poll) : null;
        const musicJson = newPost.music_track ? JSON.stringify(newPost.music_track) : null;

        await db.prepare(`
          INSERT INTO feed_posts (id, user_id, author_name, author_image, author_sign, author_element, content, media_url, vibe_tag, poll_data, music_data, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          newPost.id,
          myId,
          newPost.author_name,
          newPost.author_image,
          newPost.author_sign,
          newPost.author_element,
          newPost.content,
          newPost.media_url,
          newPost.vibe_tag,
          pollJson,
          musicJson,
          nowIso
        ).run();
      } catch (err) {
        console.error("Error insertando post en D1:", err);
        return NextResponse.json({ error: "No se pudo guardar la publicación." }, { status: 500 });
      }
    } else {
      devFeed = [newPost, ...devFeed];
    }

    return NextResponse.json({ success: true, post: newPost });
  }

  // ── 2. EDITAR PUBLICACIÓN PROPIA ──
  if (action === 'edit_post') {
    const { postId, content, vibeTag } = body;
    if (!postId) {
      return NextResponse.json({ error: "postId requerido" }, { status: 400 });
    }
    const cleanText = (content || '').trim();

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;
        const post = await db.prepare(`SELECT id, user_id, media_url, poll_data FROM feed_posts WHERE id = ?`).bind(postId).first();
        if (!post) {
          return NextResponse.json({ error: "Publicación no encontrada" }, { status: 404 });
        }
        if (post.user_id !== myId && post.user_id !== rawId) {
          return NextResponse.json({ error: "No tienes permiso para editar esta publicación." }, { status: 403 });
        }
        if (!cleanText && !post.media_url && !post.poll_data) {
          return NextResponse.json({ error: "El texto no puede quedar vacío." }, { status: 400 });
        }

        await db.prepare(`
          UPDATE feed_posts SET content = ?, vibe_tag = COALESCE(?, vibe_tag) WHERE id = ?
        `).bind(cleanText, vibeTag || null, postId).run();

        return NextResponse.json({ success: true, content: cleanText, vibe_tag: vibeTag });
      } catch (err) {
        console.error("Error editando post en D1:", err);
        return NextResponse.json({ error: "No se pudo actualizar la publicación." }, { status: 500 });
      }
    }

    const target = devFeed.find(p => p.id === postId);
    if (target) {
      target.content = cleanText;
      if (vibeTag) target.vibe_tag = vibeTag;
    }
    return NextResponse.json({ success: true, content: cleanText, vibe_tag: vibeTag });
  }

  // ── 3. REACCIONAR (TOGGLE) ──
  if (action === 'react') {
    const { postId, type } = body;
    const allowedTypes = new Set(['resonate', 'fire', 'love', 'cosmos', 'laugh']);
    if (!postId || !allowedTypes.has(type)) {
      return NextResponse.json({ error: "Parámetros de reacción inválidos" }, { status: 400 });
    }

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;

        const existing = await db.prepare(`
          SELECT id FROM feed_reactions WHERE post_id = ? AND user_id IN (?, ?) AND type = ?
        `).bind(postId, myId, rawId, type).first();

        let added = false;
        if (existing) {
          await db.prepare(`
            DELETE FROM feed_reactions WHERE post_id = ? AND user_id IN (?, ?) AND type = ?
          `).bind(postId, myId, rawId, type).run();
        } else {
          await db.prepare(`
            INSERT INTO feed_reactions (post_id, user_id, type) VALUES (?, ?, ?)
          `).bind(postId, myId, type).run();
          added = true;

          const postOwner = await db.prepare(`SELECT user_id FROM feed_posts WHERE id = ?`).bind(postId).first();
          if (postOwner && postOwner.user_id !== myId && postOwner.user_id !== rawId) {
            const reactionIcons = { love: '❤️', fire: '🔥', resonate: '✨', cosmos: '🔮', laugh: '😂' };
            await sendNotification({
              db,
              userId: postOwner.user_id,
              title: "Nueva reacción en tu Muro",
              body: `${token.name || 'Alguien'} reaccionó ${reactionIcons[type] || '❤️'} a tu publicación.`,
              url: "/zodia/dashboard?tab=feed",
              type: "feed_reaction"
            });
          }
        }

        return NextResponse.json({ success: true, added });
      } catch (err) {
        console.error("Error al reaccionar en D1:", err);
      }
    }

    const targetPost = devFeed.find(p => p.id === postId);
    if (targetPost) {
      if (!targetPost.reactions) targetPost.reactions = { resonate: 0, fire: 0, love: 0, cosmos: 0, laugh: 0 };
      if (!targetPost.userReactions) targetPost.userReactions = [];

      const hasReacted = targetPost.userReactions.includes(type);
      if (hasReacted) {
        targetPost.userReactions = targetPost.userReactions.filter(t => t !== type);
        targetPost.reactions[type] = Math.max(0, (targetPost.reactions[type] || 1) - 1);
      } else {
        targetPost.userReactions.push(type);
        targetPost.reactions[type] = (targetPost.reactions[type] || 0) + 1;
      }
      return NextResponse.json({ success: true, added: !hasReacted });
    }

    return NextResponse.json({ success: true });
  }

  // ── 4. COMENTAR ──
  if (action === 'comment') {
    const { postId, content, authorName, authorImage, authorSign } = body;
    if (!postId || !content || !content.trim()) {
      return NextResponse.json({ error: "Comentario inválido" }, { status: 400 });
    }

    const commentId = 'com_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const resolvedComName = authorName || token.name || 'Sintonizador';
    const resolvedComSign = authorSign || 'Cosmos';
    const nowIso = new Date().toISOString();

    let myId = rawId;
    if (db) {
      await ensureDatabaseSchema(db);
      myId = (await resolveCanonicalUserId(db, token)) || rawId;
    }

    const newComment = {
      id: commentId,
      post_id: postId,
      user_id: myId,
      author_name: resolvedComName,
      author_image: resolveAstralImage({ image: authorImage || token.image, name: resolvedComName, sign: resolvedComSign }, 'avatar'),
      author_sign: resolvedComSign,
      content: content.trim(),
      can_delete: true,
      created_at: nowIso
    };

    if (db) {
      try {
        await db.prepare(`
          INSERT INTO feed_comments (id, post_id, user_id, author_name, author_image, author_sign, content, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          newComment.id,
          postId,
          myId,
          newComment.author_name,
          newComment.author_image,
          newComment.author_sign,
          newComment.content,
          nowIso
        ).run();

        const postOwner = await db.prepare(`SELECT user_id FROM feed_posts WHERE id = ?`).bind(postId).first();
        if (postOwner && postOwner.user_id !== myId && postOwner.user_id !== rawId) {
          await sendNotification({
            db,
            userId: postOwner.user_id,
            title: "Nuevo comentario en tu publicación",
            body: `${newComment.author_name}: "${newComment.content.slice(0, 50)}"`,
            url: "/zodia/dashboard?tab=feed",
            type: "feed_comment"
          });
        }

        return NextResponse.json({ success: true, comment: newComment });
      } catch (err) {
        console.error("Error al guardar comentario en D1:", err);
      }
    }

    const targetPost = devFeed.find(p => p.id === postId);
    if (targetPost) {
      if (!targetPost.comments) targetPost.comments = [];
      targetPost.comments.push(newComment);
      targetPost.commentsCount = (targetPost.commentsCount || 0) + 1;
    }

    return NextResponse.json({ success: true, comment: newComment });
  }

  // ── 5. OBTENER COMENTARIOS CON PERFILES VIVOS ──
  if (action === 'get_comments') {
    const { postId } = body;
    if (!postId) return NextResponse.json({ comments: [] });

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;
        const postRow = await db.prepare(`SELECT user_id FROM feed_posts WHERE id = ?`).bind(postId).first().catch(() => null);
        const isPostOwner = Boolean(postRow && (postRow.user_id === myId || postRow.user_id === rawId));

        const { results } = await db.prepare(`
          SELECT
            c.*,
            COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), c.author_name, 'Sintonizador') AS live_name,
            COALESCE(u.avatar_url, u.image, c.author_image) AS live_image,
            COALESCE(ap.sign, c.author_sign, 'Cosmos') AS live_sign,
            ap.photos AS live_photos,
            (SELECT COUNT(*) FROM feed_comment_reactions cr WHERE cr.comment_id = c.id) AS likesCount,
            (SELECT COUNT(*) FROM feed_comment_reactions cr WHERE cr.comment_id = c.id AND cr.user_id IN (?, ?)) AS likedByMe
          FROM feed_comments c
          LEFT JOIN users u ON u.id = c.user_id
          LEFT JOIN astral_profiles ap ON ap.user_id = c.user_id
          WHERE c.post_id = ?
          ORDER BY c.created_at ASC
        `).bind(myId, rawId, postId).all();

        const comments = (results || []).map(c => ({
          id: c.id,
          post_id: c.post_id,
          user_id: c.user_id,
          author_name: c.live_name,
          author_image: resolveAstralImage({
            photos: c.live_photos,
            image: c.live_image,
            name: c.live_name,
            sign: c.live_sign
          }, 'avatar'),
          author_sign: c.live_sign,
          content: c.content,
          created_at: c.created_at,
          likesCount: Number(c.likesCount || 0),
          liked_by_me: Boolean(c.likedByMe),
          can_delete: Boolean(isPostOwner || c.user_id === myId || c.user_id === rawId)
        }));

        return NextResponse.json({ comments });
      } catch (err) {
        console.error("Error al obtener comentarios en D1:", err);
      }
    }

    const targetPost = devFeed.find(p => p.id === postId);
    return NextResponse.json({ comments: targetPost?.comments || [] });
  }

  // ── 6. ELIMINAR COMENTARIO (AUTOR DEL COMENTARIO O DUEÑO DEL POST) ──
  if (action === 'delete_comment') {
    const { commentId, postId } = body;
    if (!commentId) {
      return NextResponse.json({ error: "commentId requerido" }, { status: 400 });
    }

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;

        const comment = await db.prepare(`SELECT id, post_id, user_id FROM feed_comments WHERE id = ?`).bind(commentId).first();
        if (!comment) {
          return NextResponse.json({ error: "Comentario no encontrado" }, { status: 404 });
        }

        const postRow = await db.prepare(`SELECT user_id FROM feed_posts WHERE id = ?`).bind(comment.post_id).first().catch(() => null);
        const allowed =
          comment.user_id === myId ||
          comment.user_id === rawId ||
          (postRow && (postRow.user_id === myId || postRow.user_id === rawId)) ||
          token.role === 'admin';

        if (!allowed) {
          return NextResponse.json({ error: "No autorizado para borrar este comentario" }, { status: 403 });
        }

        await db.prepare(`DELETE FROM feed_comments WHERE id = ?`).bind(commentId).run();
        return NextResponse.json({ success: true, deletedCommentId: commentId });
      } catch (err) {
        console.error("Error borrando comentario en D1:", err);
        return NextResponse.json({ error: "Error al borrar comentario" }, { status: 500 });
      }
    }

    const targetPost = devFeed.find(p => p.id === postId);
    if (targetPost && Array.isArray(targetPost.comments)) {
      targetPost.comments = targetPost.comments.filter(c => c.id !== commentId);
      targetPost.commentsCount = Math.max(0, (targetPost.commentsCount || 1) - 1);
    }
    return NextResponse.json({ success: true, deletedCommentId: commentId });
  }

  // ── 7. ELIMINAR PUBLICACIÓN DEL MURO + LIMPIEZA EN R2 ──
  if (action === 'delete_post') {
    const { postId } = body;
    if (!postId) {
      return NextResponse.json({ error: "Falta ID de publicación" }, { status: 400 });
    }

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;

        const post = await db.prepare(`SELECT user_id, media_url FROM feed_posts WHERE id = ?`).bind(postId).first();
        if (!post) {
          return NextResponse.json({ error: "Publicación no encontrada" }, { status: 404 });
        }

        if (post.user_id !== myId && post.user_id !== rawId && token.role !== 'admin') {
          return NextResponse.json({ error: "Sin permiso para eliminar esta publicación" }, { status: 403 });
        }

        const r2Key = extractR2KeyFromUrl(post.media_url);
        if (r2Key) {
          const bucket = await getR2Bucket();
          if (bucket) {
            await bucket.delete(r2Key).catch(() => { });
          }
        }

        await db.batch([
          db.prepare(`DELETE FROM feed_posts WHERE id = ?`).bind(postId),
          db.prepare(`DELETE FROM feed_comments WHERE post_id = ?`).bind(postId),
          db.prepare(`DELETE FROM feed_reactions WHERE post_id = ?`).bind(postId)
        ]);

        return NextResponse.json({ success: true, deleted: true });
      } catch (err) {
        console.error("Error al eliminar post en D1:", err);
        return NextResponse.json({ error: "No se pudo eliminar la publicación." }, { status: 500 });
      }
    }

    devFeed = devFeed.filter(p => p.id !== postId);
    return NextResponse.json({ success: true, deleted: true });
  }

  // ── 8. VOTAR EN ENCUESTA ──
  if (action === 'vote_poll') {
    const { postId, optionId } = body;
    if (!postId || !optionId) {
      return NextResponse.json({ error: "Faltan parámetros de votación" }, { status: 400 });
    }

    let updatedPoll = null;

    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;

        const row = await db.prepare(`SELECT poll_data FROM feed_posts WHERE id = ?`).bind(postId).first();
        if (row && row.poll_data) {
          const poll = typeof row.poll_data === 'string' ? JSON.parse(row.poll_data) : row.poll_data;
          if (poll && Array.isArray(poll.options)) {
            poll.voters = poll.voters || {};
            const previousOption = poll.voters[myId] || (rawId ? poll.voters[rawId] : null);

            if (previousOption) {
              const prev = poll.options.find(o => o.id === previousOption);
              if (prev) prev.votes = Math.max(0, (prev.votes || 1) - 1);
            }

            poll.voters[myId] = optionId;
            if (rawId && rawId !== myId) {
              poll.voters[rawId] = optionId;
            }

            const target = poll.options.find(o => o.id === optionId);
            if (target) {
              target.votes = (target.votes || 0) + 1;
            }

            await db.prepare(`UPDATE feed_posts SET poll_data = ? WHERE id = ?`)
              .bind(JSON.stringify(poll), postId)
              .run();

            updatedPoll = poll;
          }
        }
      } catch (err) {
        console.error("Error al persistir voto de encuesta en D1:", err);
      }
    }

    const targetPost = devFeed.find(p => p.id === postId);
    if (targetPost && targetPost.poll) {
      targetPost.poll.voters = targetPost.poll.voters || {};
      const previousOption = targetPost.poll.voters[rawId];

      if (previousOption) {
        const prev = targetPost.poll.options.find(o => o.id === previousOption);
        if (prev) prev.votes = Math.max(0, (prev.votes || 1) - 1);
      }

      targetPost.poll.voters[rawId] = optionId;
      const target = targetPost.poll.options.find(o => o.id === optionId);
      if (target) target.votes = (target.votes || 0) + 1;

      if (!updatedPoll) updatedPoll = targetPost.poll;
    }

    return NextResponse.json({ success: true, poll: updatedPoll });
  }

  // ── 9. GUARDAR / QUITAR DE FAVORITOS (D1) ──
  if (action === 'bookmark') {
    const { postId } = body;
    if (!postId) {
      return NextResponse.json({ error: "postId requerido" }, { status: 400 });
    }
    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;
        const existing = await db.prepare(
          `SELECT id FROM feed_bookmarks WHERE post_id = ? AND user_id IN (?, ?)`
        ).bind(postId, myId, rawId).first();
        if (existing) {
          await db.prepare(
            `DELETE FROM feed_bookmarks WHERE post_id = ? AND user_id IN (?, ?)`
          ).bind(postId, myId, rawId).run();
          return NextResponse.json({ success: true, bookmarked: false });
        }
        await db.prepare(
          `INSERT INTO feed_bookmarks (post_id, user_id) VALUES (?, ?)`
        ).bind(postId, myId).run();
        return NextResponse.json({ success: true, bookmarked: true });
      } catch (err) {
        console.error("Error guardando bookmark en D1:", err);
      }
    }
    return NextResponse.json({ success: true });
  }

  // ── 10. REACCIONAR ❤️ A UN COMENTARIO (D1) ──
  if (action === 'react_comment') {
    const { commentId } = body;
    if (!commentId) {
      return NextResponse.json({ error: "commentId requerido" }, { status: 400 });
    }
    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myId = (await resolveCanonicalUserId(db, token)) || rawId;
        const existing = await db.prepare(
          `SELECT id FROM feed_comment_reactions WHERE comment_id = ? AND user_id IN (?, ?) AND type = 'love'`
        ).bind(commentId, myId, rawId).first();
        let added = false;
        if (existing) {
          await db.prepare(
            `DELETE FROM feed_comment_reactions WHERE comment_id = ? AND user_id IN (?, ?) AND type = 'love'`
          ).bind(commentId, myId, rawId).run();
        } else {
          await db.prepare(
            `INSERT INTO feed_comment_reactions (comment_id, user_id, type) VALUES (?, ?, 'love')`
          ).bind(commentId, myId).run();
          added = true;
        }
        const countRow = await db.prepare(
          `SELECT COUNT(*) AS cnt FROM feed_comment_reactions WHERE comment_id = ?`
        ).bind(commentId).first();
        return NextResponse.json({ success: true, added, likesCount: Number(countRow?.cnt || 0) });
      } catch (err) {
        console.error("Error reaccionando a comentario en D1:", err);
      }
    }
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
