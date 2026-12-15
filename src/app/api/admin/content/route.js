import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { resolveAstralImage } from '../../../../lib/astral-avatar';

export const runtime = 'edge';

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
        WHERE expires_at > CURRENT_TIMESTAMP
        ORDER BY created_at DESC
        LIMIT 80
      `).all()
    ]);

    const posts = (postsRes?.results || []).map(p => ({
      ...p,
      author_image: resolveAstralImage(p, 'avatar')
    }));

    const stories = (storiesRes?.results || []).map(s => ({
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
      if (type === 'post') {
        await db.batch([
          db.prepare("DELETE FROM feed_comments WHERE post_id = ?").bind(id),
          db.prepare("DELETE FROM feed_reactions WHERE post_id = ?").bind(id),
          db.prepare("DELETE FROM feed_posts WHERE id = ?").bind(id)
        ]);
      } else if (type === 'story') {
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
