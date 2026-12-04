-- Esquema del sistema de administración para tienda de cartas.
-- SQLite temporal: se migra fácil a PostgreSQL/MySQL después.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  rol           TEXT NOT NULL CHECK (rol IN ('cliente', 'encargado')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Un producto puede ser cerrado, suelta u otro. Los campos específicos
-- se guardan en columnas opcionales según el tipo.
CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo            TEXT NOT NULL CHECK (tipo IN ('cerrado', 'suelta', 'otro')),
  nombre          TEXT NOT NULL,
  categoria       TEXT,
  tipo_juego      TEXT,
  set_name        TEXT,
  rareza          TEXT,
  condicion       TEXT,
  precio_preventa REAL,
  precio_venta    REAL NOT NULL CHECK (precio_venta >= 0),
  cantidad        INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  imagen          TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id INTEGER NOT NULL REFERENCES products(id),
  usuario_id  INTEGER NOT NULL REFERENCES users(id),
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unit REAL NOT NULL,
  total       REAL NOT NULL,
  fecha       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sales_fecha ON sales(fecha);

CREATE TABLE IF NOT EXISTS reservations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id     INTEGER NOT NULL REFERENCES products(id),
  usuario_id      INTEGER NOT NULL REFERENCES users(id),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  pago_adelantado REAL NOT NULL CHECK (pago_adelantado >= 0),
  estado          TEXT NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'confirmado', 'cancelado')),
  fecha           TEXT NOT NULL DEFAULT (datetime('now')),
  fecha_entrega   TEXT
);

CREATE INDEX IF NOT EXISTS idx_reservations_usuario ON reservations(usuario_id);

CREATE TABLE IF NOT EXISTS presales (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre          TEXT NOT NULL,
  tipo_juego      TEXT,
  set_name        TEXT,
  fecha_llegada   TEXT NOT NULL,
  precio_preventa REAL NOT NULL CHECK (precio_preventa >= 0),
  estado          TEXT NOT NULL DEFAULT 'abierta'
                    CHECK (estado IN ('abierta', 'cerrada')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT NOT NULL,
  fecha       TEXT NOT NULL,
  lugar       TEXT,
  descripcion TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Registro de interacciones del cliente con el sistema.
CREATE TABLE IF NOT EXISTS activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accion     TEXT NOT NULL,
  detalle    TEXT,
  fecha      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_activity_fecha ON activity(fecha);
