
import Stripe from "stripe";
import { createSupabaseServerClient } from "../../lib/supabase/server.js";

export const prerender = false;

const LOCAL_ORIGIN = "http://localhost:4322";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store"
    }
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
  const configurationId = import.meta.env.STRIPE_PORTAL_CONFIGURATION_ID;
  const priceId = import.meta.env.STRIPE_PRICE_ID_MONTHLY;

  if (
    !key?.startsWith("sk_test_") ||
    !configurationId?.startsWith("bpc_") ||
    !priceId?.startsWith("price_")
  ) {
    return json({ error: "Testkonfiguration unvollständig." }, 503);
  }

  try {
    const supabase = createSupabaseServerClient(context);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    const user = authData?.user;

    if (authError || !user) {
      return json({ error: "Bitte melde dich zuerst an." }, 401);
    }

    const { data: role, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) {
      return json({ error: "Rollenprüfung fehlgeschlagen." }, 503);
    }

    if (role?.role === "admin") {
      return json({ error: "Administratoren benötigen kein Abonnement." }, 409);
    }

    const { data: subscriptions, error: subscriptionError } =
      await supabase
        .from("subscriptions_sandbox")
        .select("provider_customer_id, provider_subscription_id")
        .eq("user_id", user.id)
        .eq("provider", "stripe")
        .order("created_at", { ascending: false });

    if (subscriptionError) {
      return json({ error: "Abonnementprüfung fehlgeschlagen." }, 503);
    }

    const records = (subscriptions || []).filter(record =>
      record.provider_customer_id?.startsWith("cus_") &&
      record.provider_subscription_id?.startsWith("sub_")
    );

    if (!records.length) {
      return json({ error: "Kein Stripe-Abonnement vorhanden." }, 409);
    }

    const customers = new Set(
      records.map(record => record.provider_customer_id)
    );

    if (customers.size !== 1) {
      return json({ error: "Kundenzuordnung nicht eindeutig." }, 409);
    }

    const record = records[0];
    const stripe = new Stripe(key);

    const subscription = await stripe.subscriptions.retrieve(
      record.provider_subscription_id
    );

    if (
      subscription.livemode !== false ||
      subscription.customer !== record.provider_customer_id ||
      subscription.metadata?.application !== "praxismfa" ||
      subscription.metadata?.environment !== "sandbox" ||
      subscription.metadata?.supabase_user_id !== user.id ||
      subscription.items.data.length !== 1 ||
      subscription.items.data[0]?.price?.id !== priceId
    ) {
      return json({ error: "Kundenzuordnung konnte nicht bestätigt werden." }, 403);
    }

    const configuration = await stripe.billingPortal.configurations.retrieve(
      configurationId
    );

    if (
      configuration.livemode !== false ||
      !configuration.active ||
      configuration.metadata?.application !== "praxismfa" ||
      configuration.metadata?.environment !== "sandbox" ||
      !configuration.features.subscription_cancel.enabled ||
      configuration.features.subscription_cancel.mode !== "at_period_end" ||
      configuration.features.subscription_update.enabled ||
      configuration.features.customer_update.enabled ||
      configuration.login_page.enabled
    ) {
      return json({ error: "Portalprüfung fehlgeschlagen." }, 503);
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: record.provider_customer_id,
      configuration: configurationId,
      return_url: `${LOCAL_ORIGIN}/konto/`,
      locale: "de"
    });

    if (
      session.livemode !== false ||
      session.customer !== record.provider_customer_id ||
      session.configuration !== configurationId ||
      !session.url
    ) {
      return json({ error: "Ungültige Portalsitzung." }, 503);
    }

    const url = new URL(session.url);

    if (url.protocol !== "https:" || url.hostname !== "billing.stripe.com") {
      return json({ error: "Ungültige Portaladresse." }, 503);
    }

    return json({ portalUrl: session.url });

  } catch (error) {
    console.error(
      "PraxisMFA Kundenportal:",
      error.code || error.type || "Portalfehler"
    );

    return json({ error: "Das Kundenportal konnte nicht geöffnet werden." }, 503);
  }
}
