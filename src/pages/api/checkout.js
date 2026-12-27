import Stripe from "stripe";
import { createHmac } from "node:crypto";
import { createSupabaseServerClient } from "../../lib/supabase/server.js";

export const prerender = false;

const LOCAL_ORIGIN = "http://localhost:4322";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(context) {
  if (!import.meta.env.DEV) {
    return json({ error: "Nicht verfügbar." }, 404);
  }

  if (
    context.url.origin !== LOCAL_ORIGIN ||
    context.request.headers.get("origin") !== LOCAL_ORIGIN
  ) {
    return json({ error: "Unzulässige Anfrage." }, 403);
  }

  const key = import.meta.env.STRIPE_SECRET_KEY;
  const priceId = import.meta.env.STRIPE_PRICE_ID_MONTHLY;

  if (!key?.startsWith("sk_test_") || !priceId?.startsWith("price_")) {
    return json({
      error: "Die Testkonfiguration ist unvollständig.",
    }, 503);
  }

  try {
    const supabase = createSupabaseServerClient(context);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    const user = authData?.user;

    if (authError || !user) {
      return json({ error: "Bitte melde dich zuerst an." }, 401);
    }

    const { data: roleData, error: roleError } =
      await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

    if (roleError) {
      return json({
        error: "Benutzerrolle konnte nicht geprüft werden.",
      }, 503);
    }

    if (roleData?.role === "admin") {
      return json({
        error: "Dein Administratorkonto benötigt kein Abonnement.",
      }, 409);
    }

    const { data: subscriptions, error: subscriptionError } =
      await supabase
        .from("subscriptions_sandbox")
        .select("status, current_period_end")
        .eq("user_id", user.id);

    if (subscriptionError) {
      return json({
        error: "Abonnements konnten nicht geprüft werden.",
      }, 503);
    }

    const endedStatuses = [
      "expired",
      "canceled",
      "cancelled",
      "incomplete_expired",
    ];

    const existing = (subscriptions || []).some(
      (subscription) => !endedStatuses.includes(subscription.status)
    );

    if (existing) {
      return json({
        error: "Es besteht bereits ein Abonnement oder ein offener Vorgang.",
      }, 409);
    }

    const stripe = new Stripe(key);

    const metadata = {
      application: "praxismfa",
      environment: "sandbox",
      supabase_user_id: user.id,
    };

    const idempotencyKey = createHmac("sha256", key)
      .update(`praxismfa-test-v3:${user.id}:${priceId}`)
      .digest("hex");

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",


      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],

      customer_email: user.email || undefined,
      client_reference_id: user.id,

      metadata,

      subscription_data: {
        metadata,
      },

      success_url: `${LOCAL_ORIGIN}/konto/?checkout=completed`,
      cancel_url: `${LOCAL_ORIGIN}/premium/?checkout=cancelled`,

      locale: "de",

    }, {
      idempotencyKey,
    });

    const currentSession =
      await stripe.checkout.sessions.retrieve(session.id);

    if (
      currentSession.livemode !== false ||
      currentSession.mode !== "subscription" ||
      currentSession.status !== "open" ||
      !currentSession.url
    ) {
      return json({
        error: "Kein offener Test-Checkout verfügbar.",
      }, 409);
    }

    const checkoutUrl = new URL(currentSession.url);

    if (
      checkoutUrl.protocol !== "https:" ||
      checkoutUrl.hostname !== "checkout.stripe.com"
    ) {
      return json({
        error: "Ungültige Checkout-Adresse.",
      }, 503);
    }

    return json({
      checkoutUrl: currentSession.url,
    });

  } catch (error) {
    console.error(
      "PraxisMFA Checkout:",
      error.code || error.type || "Checkout-Fehler"
    );

    return json({
      error: "Der Checkout konnte nicht gestartet werden.",
    }, 503);
  }
}
