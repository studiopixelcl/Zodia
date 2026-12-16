-- Esquema Unificado de Zodia (Cloudflare D1 / SQLite)

-- 1. Tabla de Usuarios (Sintonizadores)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    nombre_completo TEXT,
    nombre_actual TEXT,
    fecha_nacimiento TEXT,
    image TEXT,
    avatar_url TEXT,
    status TEXT DEFAULT 'active',
    ban_reason TEXT,
    password_hash TEXT,
    reset_pin TEXT,
    reset_code TEXT,
    reset_expires INTEGER,
    is_verified INTEGER DEFAULT 0,
    is_ghost_mode INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Perfiles Astrales (Espejo Astral)
CREATE TABLE IF NOT EXISTS astral_profiles (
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
    video_url TEXT,
    interests TEXT,
    is_verified INTEGER DEFAULT 0,
    is_ghost_mode INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Tabla de Resonancias (Matches/Conexiones)
CREATE TABLE IF NOT EXISTS resonances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_a_id TEXT NOT NULL,
    user_b_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_a_id) REFERENCES users(id),
    FOREIGN KEY (user_b_id) REFERENCES users(id)
);

-- 4. Tabla de Mensajes (Vínculos Místicos)
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id TEXT NOT NULL,
    receiver_id TEXT NOT NULL,
    content TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    reactions TEXT DEFAULT '{}',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id),
    FOREIGN KEY (receiver_id) REFERENCES users(id)
);

-- 5. Tabla de Interacciones de Citas (Likes, Passes, Superlikes)
CREATE TABLE IF NOT EXISTS interactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    type TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (target_id) REFERENCES users(id),
    UNIQUE(user_id, target_id)
);

-- 6. Tabla de Suscripciones Push para Móviles (Web Push)
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    endpoint TEXT UNIQUE NOT NULL,
    subscription_json TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 7. Tabla de Notificaciones In-App
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    url TEXT,
    type TEXT DEFAULT 'general',
    read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 8. Tablas del Muro Cósmico & Feed de Resonancias
CREATE TABLE IF NOT EXISTS feed_posts (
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
);

CREATE TABLE IF NOT EXISTS feed_reactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(post_id, user_id, type)
);

CREATE TABLE IF NOT EXISTS feed_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_image TEXT,
    author_sign TEXT,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 9. Historias Efímeras Cósmicas (Stories 24h)
CREATE TABLE IF NOT EXISTS astral_stories (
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
);

-- 10. Citas a Ciegas Cósmicas (Speed Dating Astral)
CREATE TABLE IF NOT EXISTS blind_dates (
    id TEXT PRIMARY KEY,
    user_a_id TEXT NOT NULL,
    user_b_id TEXT NOT NULL,
    user_a_revealed INTEGER DEFAULT 0,
    user_b_revealed INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL
);

-- 11. Perfiles y Progreso de Chronicles of the Zodia RPG
CREATE TABLE IF NOT EXISTS rpg_profiles (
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
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 12. Índices de rendimiento
CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(sender_id, receiver_id, created_at);
CREATE INDEX IF NOT EXISTS idx_resonances_users ON resonances(user_a_id, user_b_id);
CREATE INDEX IF NOT EXISTS idx_interactions_user_target ON interactions(user_id, target_id);
CREATE INDEX IF NOT EXISTS idx_interactions_target_type ON interactions(target_id, type);
CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON feed_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stories_expires ON astral_stories(expires_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
