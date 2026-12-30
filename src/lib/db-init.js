/**
 * db-init.js
 * Módulo centralizado para garantizar que las tablas de Cloudflare D1
 * contengan todas las columnas y esquemas necesarios sin fallar.
 */

let isSchemaEnsured = false;

export async function ensureDatabaseSchema(db) {
  if (!db || isSchemaEnsured) return;

  const statements = [
    // 1. Tabla users base y columnas extendidas
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      image TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    "ALTER TABLE users ADD COLUMN nombre_completo TEXT",
    "ALTER TABLE users ADD COLUMN nombre_actual TEXT",
    "ALTER TABLE users ADD COLUMN fecha_nacimiento TEXT",
    "ALTER TABLE users ADD COLUMN avatar_url TEXT",
    "ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'active'",
    "ALTER TABLE users ADD COLUMN ban_reason TEXT",
    "ALTER TABLE users ADD COLUMN password_hash TEXT",
    "ALTER TABLE users ADD COLUMN reset_pin TEXT",
    "ALTER TABLE users ADD COLUMN reset_code TEXT",
    "ALTER TABLE users ADD COLUMN reset_expires INTEGER",
    "ALTER TABLE users ADD COLUMN is_verified INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN is_ghost_mode INTEGER DEFAULT 0",

    // 2. Tabla astral_profiles base y columnas extendidas
    `CREATE TABLE IF NOT EXISTS astral_profiles (
      user_id TEXT PRIMARY KEY,
      birth_date TEXT NOT NULL,
      sign TEXT NOT NULL,
      element TEXT NOT NULL,
      life_path_number INTEGER NOT NULL,
      archetype TEXT NOT NULL,
      luz TEXT,
      sombra TEXT,
      bio TEXT,
      intent TEXT,
      location TEXT,
      photos TEXT,
      interests TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    "ALTER TABLE astral_profiles ADD COLUMN video_url TEXT",
    "ALTER TABLE astral_profiles ADD COLUMN photos TEXT",
    "ALTER TABLE astral_profiles ADD COLUMN interests TEXT",
    "ALTER TABLE astral_profiles ADD COLUMN is_verified INTEGER DEFAULT 0",
    "ALTER TABLE astral_profiles ADD COLUMN is_ghost_mode INTEGER DEFAULT 0",
    "ALTER TABLE astral_profiles ADD COLUMN gender TEXT DEFAULT ''",
    "ALTER TABLE astral_profiles ADD COLUMN seeking TEXT DEFAULT 'todos'",
    "ALTER TABLE astral_profiles ADD COLUMN city TEXT DEFAULT ''",
    "ALTER TABLE astral_profiles ADD COLUMN prompts TEXT DEFAULT '[]'",
    "ALTER TABLE astral_profiles ADD COLUMN blind_date_opt_in INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN last_seen_at DATETIME",
    "ALTER TABLE users ADD COLUMN accepted_terms_at DATETIME",
    "ALTER TABLE users ADD COLUMN accepted_terms_version TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN plan_tier TEXT DEFAULT 'free'",

    // 3. Tabla resonances
    `CREATE TABLE IF NOT EXISTS resonances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // 4. Tabla messages
    `CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      content TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      reactions TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    "ALTER TABLE messages ADD COLUMN is_read INTEGER DEFAULT 0",
    "ALTER TABLE messages ADD COLUMN reactions TEXT DEFAULT '{}'",

    // 5. Tabla interactions
    `CREATE TABLE IF NOT EXISTS interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      type TEXT NOT NULL,
      note TEXT DEFAULT '',
      prompt_ref TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    "ALTER TABLE interactions ADD COLUMN note TEXT DEFAULT ''",
    "ALTER TABLE interactions ADD COLUMN prompt_ref TEXT DEFAULT ''",

    // 6. Tablas de notificaciones push
    `CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      endpoint TEXT UNIQUE NOT NULL,
      subscription_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      url TEXT,
      type TEXT,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // 7. Tablas del Muro Cósmico & Feed de Resonancias
    `CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_image TEXT,
      author_sign TEXT,
      author_element TEXT,
      content TEXT NOT NULL,
      media_url TEXT,
      vibe_tag TEXT DEFAULT 'Reflexión ✨',
      poll_data TEXT,
      music_data TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    "ALTER TABLE feed_posts ADD COLUMN poll_data TEXT",
    "ALTER TABLE feed_posts ADD COLUMN music_data TEXT",
    `CREATE TABLE IF NOT EXISTS feed_reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(post_id, user_id, type)
    )`,
    `CREATE TABLE IF NOT EXISTS feed_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_image TEXT,
      author_sign TEXT,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // 8. Historias Efímeras Cósmicas (Stories 24h)
    `CREATE TABLE IF NOT EXISTS astral_stories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_image TEXT,
      author_sign TEXT,
      media_url TEXT NOT NULL,
      caption TEXT,
      vibe_tag TEXT DEFAULT '✨ Energía del Día',
      bg_theme TEXT DEFAULT 'nebula',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME NOT NULL
    )`,
    "ALTER TABLE astral_stories ADD COLUMN bg_theme TEXT DEFAULT 'nebula'",

    // 9. Citas a Ciegas Cósmicas (Speed Dating Astral)
    `CREATE TABLE IF NOT EXISTS blind_dates (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      user_a_revealed INTEGER DEFAULT 0,
      user_b_revealed INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME NOT NULL
    )`,

    // 10. Perfiles y Progreso de Chronicles of the Zodia RPG
    `CREATE TABLE IF NOT EXISTS rpg_profiles (
      user_id TEXT PRIMARY KEY,
      level INTEGER DEFAULT 1,
      exp INTEGER DEFAULT 0,
      exp_next INTEGER DEFAULT 150,
      polvo_estelar INTEGER DEFAULT 100,
      sign TEXT NOT NULL,
      element TEXT NOT NULL,
      max_house_cleared INTEGER DEFAULT 0,
      pvp_rank TEXT DEFAULT 'Polvo Estelar I',
      equipped_weapon TEXT,
      equipped_armor TEXT,
      equipped_relic TEXT,
      inventory TEXT DEFAULT '[]',
      extra_state TEXT DEFAULT '{}',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    "ALTER TABLE rpg_profiles ADD COLUMN extra_state TEXT DEFAULT '{}'",

    // 10b. Guardados del Muro y Reacciones en Comentarios
    `CREATE TABLE IF NOT EXISTS feed_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(post_id, user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS feed_comment_reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      comment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'love',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(comment_id, user_id, type)
    )`,

    // 10c. Auditoría de administración e historial de comunicados
    `CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS admin_broadcast_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      audience TEXT,
      message TEXT NOT NULL,
      sent_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // 10d. Reportes de seguridad y bloqueos entre usuarios
    `CREATE TABLE IF NOT EXISTS user_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_user_id TEXT,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS user_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(blocker_id, blocked_id)
    )`,

    // 10e. Cita a Ciegas v2 con opt-in y revelación mutua real en D1
    `CREATE TABLE IF NOT EXISTS blind_date_sessions (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      user_a_revealed INTEGER DEFAULT 0,
      user_b_revealed INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      compatibility_score INTEGER DEFAULT 0,
      compatibility_reason TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS blind_date_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // 10f. Rate limiting y canal de soporte interno
    `CREATE TABLE IF NOT EXISTS rate_limits (
      bucket_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 1,
      reset_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      email TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      admin_reply TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS ludo_rooms (
      code TEXT PRIMARY KEY,
      mode TEXT NOT NULL DEFAULT 'duelo',
      status TEXT NOT NULL DEFAULT 'waiting',
      host_json TEXT NOT NULL,
      players_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(sender_id, receiver_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_resonances_users ON resonances(user_a_id, user_b_id)",
    "CREATE INDEX IF NOT EXISTS idx_interactions_user_target ON interactions(user_id, target_id)",
    "CREATE INDEX IF NOT EXISTS idx_interactions_target_type ON interactions(target_id, type)",
    "CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON feed_posts(created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_stories_expires ON astral_stories(expires_at)",
    "CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_feed_bookmarks_user ON feed_bookmarks(user_id, post_id)",
    "CREATE INDEX IF NOT EXISTS idx_feed_comment_reactions ON feed_comment_reactions(comment_id, user_id)",
    "CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_user_reports_status ON user_reports(status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_user_blocks_pair ON user_blocks(blocker_id, blocked_id)",
    "CREATE INDEX IF NOT EXISTS idx_blind_sessions_users ON blind_date_sessions(user_a_id, user_b_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_blind_messages_session ON blind_date_messages(session_id, id)",
    "CREATE INDEX IF NOT EXISTS idx_support_status ON support_tickets(status, created_at DESC)"
  ];

  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Ignorar si la columna o tabla ya existe
    }
  }

  isSchemaEnsured = true;
}
