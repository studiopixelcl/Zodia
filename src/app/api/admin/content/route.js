import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB, getR2Bucket } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { resolveAstralImage } from '../../../../lib/astral-avatar';

export const runtime = 'edge';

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

/**
 * GET /api/admin/content - Lista publicaciones del Muro Cósmico e Historias 24h activas para moderación
 */
export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    return new Response(JSON.stringify({ posts: [], stories: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const nowMs = Date.now();

    const [postsRes, storiesRes] = await Promise.all([
      db.prepare(`
        SELECT p.*,
          (SELECT COUNT(*) FROM feed_comments c WHERE c.post_id = p.id) AS commentsCount,
          (SELECT COUNT(*) FROM feed_reactions r WHERE r.post_id = p.id) AS reactionsCount
        FROM feed_posts p
        ORDER BY p.created_at DESC
        LIMIT 80
      `).all(),
      db.prepare(`
        SELECT *
        FROM astral_stories
        ORDER BY created_at DESC
        LIMIT 80
      `).all()
    ]);

    const posts = (postsRes?.results || []).map(p => ({
      ...p,
      author_image: resolveAstralImage(p, 'avatar')
    }));

    const stories = (storiesRes?.results || [])
      .filter(s => !s.expires_at || parseUtcMs(s.expires_at) > nowMs)
      .map(s => ({
        ...s,
        author_image: resolveAstralImage(s, 'avatar')
      }));

    return new Response(JSON.stringify({ posts, stories }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * DELETE /api/admin/content?type=post|story&id=<id>
 */
export async function DELETE(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const id = searchParams.get('id');

    if (!type || !id) {
      return new Response(JSON.stringify({ error: 'type e id son requeridos' }), { status: 400 });
    }

    const db = await getDB();
    if (db) {
      await ensureDatabaseSchema(db);
      const bucket = await getR2Bucket();

      if (type === 'post') {
        const post = await db.prepare("SELECT media_url FROM feed_posts WHERE id = ?").bind(id).first().catch(() => null);
        const r2Key = extractR2KeyFromUrl(post?.media_url);
        if (bucket && r2Key) await bucket.delete(r2Key).catch(() => {});

        await db.batch([
          db.prepare("DELETE FROM feed_comments WHERE post_id = ?").bind(id),
          db.prepare("DELETE FROM feed_reactions WHERE post_id = ?").bind(id),
          db.prepare("DELETE FROM feed_posts WHERE id = ?").bind(id)
        ]);
      } else if (type === 'story') {
        const story = await db.prepare("SELECT media_url FROM astral_stories WHERE id = ?").bind(id).first().catch(() => null);
        const r2Key = extractR2KeyFromUrl(story?.media_url);
        if (bucket && r2Key) await bucket.delete(r2Key).catch(() => {});

        await db.prepare("DELETE FROM astral_stories WHERE id = ?").bind(id).run();
      } else {
        return new Response(JSON.stringify({ error: 'type inválido' }), { status: 400 });
      }
    }

    return new Response(JSON.stringify({ success: true, type, id }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
