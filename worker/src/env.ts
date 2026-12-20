export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ORIGIN: string;
  RP_ID: string;
  RP_NAME: string;
  SESSION_SECRET: string;
  CPF_ENC_KEY: string;
  /** Pimenta das senhas: HMAC aplicado sobre o PBKDF2. Fica só nos segredos do Worker, nunca no banco. */
  PASSWORD_PEPPER: string;
  /** E-mail transacional (Resend). Sem chave: em produção os envios falham; em dev são só registrados no log. */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_DEV_LOG?: string;
  /** Web Push (VAPID). A pública vai para o app; a privada é um JWK guardado como segredo. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
  ANTHROPIC_API_KEY?: string;
  SCORE_PROVIDER?: string;
  SERASA_AUTH_URL?: string;
  SERASA_SCORE_URL?: string;
  SERASA_CLIENT_ID?: string;
  SERASA_CLIENT_SECRET?: string;
}

export interface AuthCtx {
  userId: string;
  sessionId: string;
}

export type AppEnv = { Bindings: Env; Variables: { auth: AuthCtx } };
