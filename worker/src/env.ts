export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ORIGIN: string;
  RP_ID: string;
  RP_NAME: string;
  SESSION_SECRET: string;
  CPF_ENC_KEY: string;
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
