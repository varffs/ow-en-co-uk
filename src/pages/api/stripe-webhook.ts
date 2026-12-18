import type { APIRoute } from 'astro';
import { env } from '../../server/env';
import { stripe } from '../../server/stripe';
import { handleEvent, verifyEvent } from '../../server/webhook';

export const prerender = false;

/** Stripe calls this for checkout.session.completed and checkout.session.expired (see README). */
export const POST: APIRoute = async ({ request }) => {
  const signature = request.headers.get('stripe-signature');
  if (!signature) return new Response('missing signature', { status: 400 });
  let event;
  try {
    event = await verifyEvent(stripe(), await request.text(), signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response('bad signature', { status: 400 });
  }
  try {
    await handleEvent(event, {
      db: env.DB,
      // Filled in with WordPress and the rebuild signal in Task 8.
      markSold: async () => {},
      rebuild: async () => {},
    });
  } catch (error) {
    console.error('Stripe event not handled, Stripe will retry:', error);
    return new Response('not handled', { status: 500 });
  }
  return new Response('ok');
};
