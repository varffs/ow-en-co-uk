import { env as workerEnv } from 'cloudflare:workers';

/** Bindings and secrets the Worker runs with (see cloudflare.config.ts and the README). */
export type Env = {
  DB: D1Database;
  HOLD_LIMIT: RateLimit;
  ADD_LIMIT: RateLimit;
};

export const env = workerEnv as unknown as Env;
