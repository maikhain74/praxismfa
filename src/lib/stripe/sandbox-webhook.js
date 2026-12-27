import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";



const LOCAL_ORIGIN = "http://localhost:4322";
const TABLE = "subscriptions_sandbox";

const EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

const THIN_EVENTS = new Set([
  "v1.customer.subscription.cancel_at_changed",
  "v1.customer.subscription.deleted",
]);

const pendingUpdates = new Map();

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

function objectId(value) {
  return typeof value === "string" ? value : value?.id;
}

function isPraxisMFA(metadata) {
  return (
    metadata?.application === "praxismfa" &&
    metadata?.environment === "sandbox"
  );
}

function invoiceSubscriptionId(invoice) {
  return objectId(
    invoice.parent?.subscription_details?.subscription ||
    invoice.subscription
  );
}

function toISO(timestamp) {
  return Number.isInteger(timestamp)
    ? new Date(timestamp * 1000).toISOString()
    : null;
}

function synchronize(subscriptionId, work) {
  const previous =
    pendingUpdates.get(subscriptionId) || Promise.resolve();

  const current = previous.catch(() => {}).then(work);

  pendingUpdates.set(subscriptionId, current);

  return current.finally(() => {
    if (pendingUpdates.get(subscriptionId) === current) {
      pendingUpdates.delete(subscriptionId);
    }
  });
}

async function subscriptionFromEvent(event, stripe) {
  if (THIN_EVENTS.has(event.type)) {
    const related = event.related_object || event.relatedObject;
    const id = related?.id;

    if (!/^sub_[A-Za-z0-9]+$/.test(id || "")) {
      throw new Error("Abonnement-ID im Stripe-Ereignis fehlt.");
    }

    return id;
  }

  const object = event.data.object;

  if (event.type.startsWith("checkout.session.")) {
    if (
      object.mode !== "subscription" ||
      !isPraxisMFA(object.metadata)
    ) {
      return null;
    }

    return objectId(object.subscription);
  }

  if (event.type.startsWith("customer.subscription.")) {
    return object.id;
  }

  if (event.type.startsWith("invoice.")) {
    const subscriptionId = invoiceSubscriptionId(object);

    if (subscriptionId) return subscriptionId;

    const invoice = await stripe.invoices.retrieve(object.id);

    return invoiceSubscriptionId(invoice) || null;
  }

  return null;
}

async function findPaidPeriod(stripe, subscription, item, priceId) {
  const invoices = await stripe.invoices.list({
    subscription: subscription.id,
    status: "paid",
    limit: 10,
  });

  let latest = null;

  for (const invoice of invoices.data) {
    if (
      invoice.livemode !== false ||
      invoice.status !== "paid" ||
      invoice.currency !== "eur" ||
      invoice.amount_paid < 990 ||
      invoice.amount_remaining !== 0 ||
      objectId(invoice.customer) !== objectId(subscription.customer)
    ) {
      continue;
    }

    if (
      !["subscription_create", "subscription_cycle"]
        .includes(invoice.billing_reason)
    ) {
      continue;
    }

    const lines = invoice.lines?.has_more
      ? await stripe.invoices.listLineItems(invoice.id, { limit: 100 })
      : invoice.lines;

    if (!lines || lines.has_more) {
      throw new Error("Unvollständige Rechnungspositionen.");
    }

    for (const line of lines.data) {
      const details = line.parent?.subscription_item_details;

      const linePrice = objectId(
        line.pricing?.price_details?.price || line.price
      );

      if (
        linePrice !== priceId ||
        line.currency !== "eur" ||
        line.amount !== 990 ||
        Number(line.quantity_decimal ?? line.quantity) !== 1 ||
        line.parent?.type !== "subscription_item_details" ||
        objectId(details?.subscription_item) !== item.id ||
        details?.proration !== false
      ) {
        continue;
      }

      const start = line.period?.start;
      const end = line.period?.end;

      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        end <= start
      ) {
        continue;
      }

      if (!latest || end > latest.end) {
        latest = { start, end };
      }
    }
  }

  return latest;
}

async function syncSubscription(stripe, db, subscriptionId, priceId) {
  const observedAt = new Date().toISOString();

  const subscription =
    await stripe.subscriptions.retrieve(subscriptionId);

  if (
    subscription.livemode !== false ||
    !isPraxisMFA(subscription.metadata)
  ) {
    return { ignored: true };
  }

  const userId = subscription.metadata.supabase_user_id;
  const customerId = objectId(subscription.customer);

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(userId || "") ||
    !customerId?.startsWith("cus_")
  ) {
    throw new Error("Fehlende Benutzerzuordnung.");
  }

  const items = subscription.items?.data || [];
  const item = items[0];

  if (
    items.length !== 1 ||
    subscription.items.has_more ||
    item?.price?.id !== priceId ||
    item.price.currency !== "eur" ||
    item.price.unit_amount !== 990 ||
    item.price.recurring?.interval !== "month" ||
    item.price.recurring?.interval_count !== 1 ||
    Number(item.quantity) !== 1
  ) {
    throw new Error("Abonnementpreis stimmt nicht überein.");
  }

  const paidPeriod = await findPaidPeriod(
    stripe, subscription, item, priceId
  );

  const now = Math.floor(Date.now() / 1000);

  const paidAccess =
    subscription.status === "active" &&
    paidPeriod !== null &&
    paidPeriod.start <= now &&
    paidPeriod.end > now;

  let status = "incomplete";

  if (paidAccess) {
    status = "active";
  } else if (subscription.status === "canceled") {
    status = "canceled";
  } else if (subscription.status === "incomplete_expired") {
    status = "expired";
  } else if (subscription.status === "unpaid") {
    status = "unpaid";
  } else if (subscription.status === "past_due") {
    status = "past_due";
  } else if (subscription.status === "trialing") {
    status = "trialing";
  } else if (
    subscription.status === "active" &&
    paidPeriod &&
    paidPeriod.end <= now
  ) {
    status = "past_due";
  }

  const record = {
    user_id: userId,
    provider: "stripe",
    provider_customer_id: customerId,
    provider_subscription_id: subscription.id,
    billing_interval: "monthly",
    status,
    current_period_start: toISO(paidPeriod?.start),
    current_period_end: toISO(paidPeriod?.end),
    cancel_at_period_end:
      subscription.cancel_at_period_end === true ||
      (
        Number.isInteger(subscription.cancel_at) &&
        subscription.cancel_at === item.current_period_end
      ),
    updated_at: observedAt,
  };

  const { error: insertError } = await db
    .from(TABLE)
    .upsert(record, {
      onConflict: "provider_subscription_id",
      ignoreDuplicates: true,
    });

  if (insertError) {
    throw new Error("Testabonnement konnte nicht gespeichert werden.");
  }

  const { data: existing, error: readError } = await db
    .from(TABLE)
    .select("user_id, provider_customer_id")
    .eq("provider_subscription_id", subscription.id)
    .single();

  if (
    readError ||
    existing?.user_id !== userId ||
    existing?.provider_customer_id !== customerId
  ) {
    throw new Error("Abonnementzuordnung stimmt nicht überein.");
  }

  const { error: updateError } = await db
    .from(TABLE)
    .update(record)
    .eq("provider_subscription_id", subscription.id)
    .eq("user_id", userId)
    .eq("provider_customer_id", customerId)
    .lt("updated_at", observedAt);

  if (updateError) {
    throw new Error("Testabonnement konnte nicht aktualisiert werden.");
  }

  return { status, paidAccess };
}

export async function handleStripeWebhook(context, format) {
  if (!["snapshot", "thin"].includes(format)) {
    return json({ error: "Nicht verfügbar." }, 404);
  }

  if (
    !import.meta.env.DEV ||
    context.url.origin !== LOCAL_ORIGIN
  ) {
    return json({ error: "Nicht verfügbar." }, 404);
  }

  const stripeKey = import.meta.env.STRIPE_SECRET_KEY;
  const webhookSecret = format === "thin"
    ? import.meta.env.STRIPE_THIN_WEBHOOK_SECRET
    : import.meta.env.STRIPE_WEBHOOK_SECRET;
  const priceId = import.meta.env.STRIPE_PRICE_ID_MONTHLY;
  const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
  const supabaseSecret = import.meta.env.SUPABASE_SECRET_KEY;

  if (
    !stripeKey?.startsWith("sk_test_") ||
    !webhookSecret?.startsWith("whsec_") ||
    !priceId?.startsWith("price_") ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(supabaseUrl || "") ||
    !supabaseSecret?.startsWith("sb_secret_")
  ) {
    return json({ error: "Testkonfiguration unvollständig." }, 503);
  }

  const signature = context.request.headers.get("stripe-signature");

  if (!signature) {
    return json({ error: "Stripe-Signatur fehlt." }, 400);
  }

  const stripe = new Stripe(stripeKey, {
    maxNetworkRetries: 1,
    timeout: 10000,
  });

  let event;

  try {
    const rawBody = await context.request.text();

    event = format === "thin"
      ? stripe.parseEventNotification(
          rawBody,
          signature,
          webhookSecret,
          300
        )
      : stripe.webhooks.constructEvent(
          rawBody,
          signature,
          webhookSecret
        );
  } catch {
    return json({ error: "Ungültige Stripe-Signatur." }, 400);
  }

  if (event.livemode !== false) {
    return json({ error: "Live-Ereignisse sind nicht erlaubt." }, 403);
  }

  const allowedEvents = format === "thin" ? THIN_EVENTS : EVENTS;

  if (!allowedEvents.has(event.type)) {
    return json({ received: true, ignored: true });
  }

  try {
    const subscriptionId =
      await subscriptionFromEvent(event, stripe);

    if (!subscriptionId) {
      return json({ received: true, ignored: true });
    }

    const db = createClient(supabaseUrl, supabaseSecret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const result = await synchronize(
      subscriptionId,
      () => syncSubscription(stripe, db, subscriptionId, priceId)
    );

    console.info(
      "PraxisMFA Sandbox Webhook:",
      event.type,
      result.status || "ignoriert"
    );

    return json({ received: true, ...result });

  } catch (error) {
    console.error(
      "PraxisMFA Sandbox Webhook:",
      event.type,
      error.code || error.type || "Verarbeitung fehlgeschlagen"
    );

    return json({
      error: "Webhook konnte nicht verarbeitet werden."
    }, 500);
  }
}
