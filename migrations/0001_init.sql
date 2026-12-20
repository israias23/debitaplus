-- Débita+ v2 — schema inicial (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id               TEXT PRIMARY KEY,
  email            TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  password_hash    TEXT NOT NULL,
  password_salt    TEXT NOT NULL,
  password_iter    INTEGER NOT NULL,
  cpf_enc          TEXT,             -- AES-GCM (iv:ciphertext, base64)
  cpf_hash         TEXT UNIQUE,      -- HMAC-SHA256 do CPF (unicidade sem expor o CPF)
  cpf_last2        TEXT,
  score_consent_at INTEGER,
  income_cents     INTEGER NOT NULL DEFAULT 0,
  xp               INTEGER NOT NULL DEFAULT 0,
  streak           INTEGER NOT NULL DEFAULT 0,
  best_streak      INTEGER NOT NULL DEFAULT 0,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE passkeys (
  id            TEXT PRIMARY KEY,      -- credential id (base64url)
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key    TEXT NOT NULL,         -- base64url
  counter       INTEGER NOT NULL DEFAULT 0,
  transports    TEXT,
  device_name   TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  last_used_at  INTEGER
);
CREATE INDEX idx_passkeys_user ON passkeys(user_id);

CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,      -- SHA-256 do token (o token nunca é salvo)
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent    TEXT,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE challenges (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  challenge   TEXT NOT NULL,
  kind        TEXT NOT NULL,           -- register | auth
  expires_at  INTEGER NOT NULL
);

CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE TABLE debts (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  category           TEXT NOT NULL,
  kind               TEXT NOT NULL,    -- unica | parcelada | recorrente | anual
  amount_cents       INTEGER NOT NULL, -- valor de cada parcela/mensalidade
  installments       INTEGER,          -- total de parcelas (parcelada)
  paid_count         INTEGER NOT NULL DEFAULT 0,
  first_due          TEXT NOT NULL,    -- YYYY-MM-DD
  interest_monthly   REAL NOT NULL DEFAULT 0, -- % a.m. (opcional)
  creditor           TEXT,
  closed_at          INTEGER,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE INDEX idx_debts_user ON debts(user_id);

CREATE TABLE payments (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  debt_id       TEXT REFERENCES debts(id) ON DELETE SET NULL,
  debt_name     TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL,
  due_date      TEXT NOT NULL,
  paid_at       INTEGER NOT NULL,
  on_time       INTEGER NOT NULL,
  installment   INTEGER NOT NULL
);
CREATE INDEX idx_payments_user ON payments(user_id, paid_at);

CREATE TABLE achievements (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code         TEXT NOT NULL,
  unlocked_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, code)
);

CREATE TABLE score_snapshots (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL,
  score       INTEGER NOT NULL,
  fetched_at  INTEGER NOT NULL
);
CREATE INDEX idx_score_user ON score_snapshots(user_id, fetched_at);
