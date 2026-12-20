-- Débita+ 2.1 — confirmação de e-mail, códigos com prazo, pimenta nas senhas e notificações push
ALTER TABLE users ADD COLUMN email_verified_at INTEGER;
-- Contas criadas antes desta versão já estavam em uso: consideradas confirmadas.
UPDATE users SET email_verified_at = created_at;
-- 1 = PBKDF2 puro (legado); 2 = PBKDF2 + HMAC com a pimenta do servidor (atualizado no próximo login)
ALTER TABLE users ADD COLUMN password_ver INTEGER NOT NULL DEFAULT 1;

-- Links e códigos enviados por e-mail. Só o HMAC é guardado; valem 5 minutos.
CREATE TABLE email_codes (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL,              -- verify | reset | delete
  code_hash  TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX email_codes_user ON email_codes(user_id, purpose);

CREATE TABLE push_subs (
  endpoint   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX push_subs_user ON push_subs(user_id);
