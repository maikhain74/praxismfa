import { handleStripeWebhook } from "../../lib/stripe/sandbox-webhook.js";

export const prerender = false;

export async function POST(context) {
  return handleStripeWebhook(context, "snapshot");
}
