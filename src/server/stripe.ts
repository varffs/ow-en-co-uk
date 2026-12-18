import Stripe from 'stripe';
import { env } from './env';

/** One Stripe client per Worker, on the SDK's own API version, using fetch (Workers have no Node http). */
let client: Stripe | undefined;
export const stripe = () => (client ??= new Stripe(env.STRIPE_KEY, { httpClient: Stripe.createFetchHttpClient() }));
