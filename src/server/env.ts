import { env as workerEnv } from 'cloudflare:workers';

/** Bindings and secrets the Worker runs with (see cloudflare.config.ts and the README). */
export type Env = {
  DB: D1Database;
  HOLD_LIMIT: RateLimit;
  ADD_LIMIT: RateLimit;
  SITE_URL: string;
  SHIPPING_RATES: string;
  SHIPPING_COUNTRIES: string;
  STRIPE_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  WP_URL: string;
  WP_SOLD_USER: string;
  WP_SOLD_PASSWORD: string;
  GITHUB_REPO: string;
  GITHUB_TOKEN: string;
  SYNC_SECRET: string;
};

const list = (value: string) => value.split(',').map((s) => s.trim()).filter(Boolean);
/** Checkout settings from the environment. */
export const checkoutConfig = () => ({
  siteUrl: env.SITE_URL.replace(/\/$/, ''),
  shippingRates: list(env.SHIPPING_RATES),
  countries: list(env.SHIPPING_COUNTRIES),
});

export const env = workerEnv as unknown as Env;
