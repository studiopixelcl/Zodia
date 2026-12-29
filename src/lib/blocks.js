/**
 * Helper compartido para consultar bloqueos bidireccionales entre usuarios (user_blocks).
 * Tolerante a fallos si la tabla aún no existe o si D1 no está disponible en local.
 */
export async function getBlockedUserIds(db, myId, rawId = null) {
  const blocked = new Set();
  if (!db || (!myId && !rawId)) return blocked;

  const idA = myId || rawId;
  const idB = rawId || myId;

  try {
    const res = await db.prepare(`
      SELECT blocker_id, blocked_id
      FROM user_blocks
      WHERE blocker_id IN (?, ?) OR blocked_id IN (?, ?)
    `).bind(idA, idB, idA, idB).all();

    for (const row of (res?.results || [])) {
      if (row.blocker_id && row.blocker_id !== idA && row.blocker_id !== idB) {
        blocked.add(row.blocker_id);
      }
      if (row.blocked_id && row.blocked_id !== idA && row.blocked_id !== idB) {
        blocked.add(row.blocked_id);
      }
    }
  } catch {
    // Silencioso en caso de migración pendiente o modo sin D1
  }

  return blocked;
}

export async function isPairBlocked(db, myId, otherId, myRawId = null, otherRawId = null) {
  if (!db || !myId || !otherId) return false;
  const m1 = myId;
  const m2 = myRawId || myId;
  const o1 = otherId;
  const o2 = otherRawId || otherId;

  try {
    const row = await db.prepare(`
      SELECT 1 AS hit
      FROM user_blocks
      WHERE (blocker_id IN (?, ?) AND blocked_id IN (?, ?))
         OR (blocker_id IN (?, ?) AND blocked_id IN (?, ?))
      LIMIT 1
    `).bind(m1, m2, o1, o2, o1, o2, m1, m2).first();
    return Boolean(row?.hit);
  } catch {
    return false;
  }
}
