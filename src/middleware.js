import { defineMiddleware } from "astro:middleware";

import { istPremiumLektion } from "./lib/premium/katalog.js";

import { createSupabaseServerClient } from "./lib/supabase/server.js";

const SCHWINDEL_NOTFALL = "/praxisfaelle/schwindel-notfall/";
const HYPOGLYKAEMIE = "/praxisfaelle/hypoglykaemie/";

export const onRequest = defineMiddleware(async (context, next) => {
  const pathname = context.url.pathname.replace(/\/+$/, "") + "/";

  const istPraxisfallMitVorschau =
    pathname === SCHWINDEL_NOTFALL ||
    pathname === HYPOGLYKAEMIE;
  const istGeschuetzteLektion = istPremiumLektion(context.url.pathname);

  if (!istGeschuetzteLektion && !istPraxisfallMitVorschau) {
    return next();
  }

  context.locals.premiumAccess = false;
  context.locals.userRole = "guest";
  context.locals.isLoggedIn = false;

  let supabase;

  try {
    supabase = createSupabaseServerClient(context);
  } catch (error) {
    console.error("Supabase-Konfiguration:", error);

    return new Response("Zugriffsprüfung derzeit nicht möglich.", {
      status: 503,
    });
  }

  let user = null;

  try {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      console.error("Fehler bei der Authentifizierung:", error.message);
    } else {
      user = data.user;
    }
  } catch (error) {
    console.error("Fehler bei der Authentifizierung:", error);
  }

  if (!user) {
    if (istPraxisfallMitVorschau) {
      return next();
    }

    return context.redirect("/anmelden/", 302);
  }

  context.locals.isLoggedIn = true;

  const { data: roleData, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (roleError) {
    console.error("Fehler bei der Rollenprüfung:", roleError.message);

    return new Response("Zugriffsprüfung derzeit nicht möglich.", {
      status: 503,
    });
  }

  const role = roleData?.role || "user";

  context.locals.userRole = role;

  if (role === "admin") {
    context.locals.premiumAccess = true;
    return next();
  }

  const now = new Date().toISOString();

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from(import.meta.env.DEV ? "subscriptions_sandbox" : "subscriptions")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .gt("current_period_end", now)
    .limit(1);

  if (subscriptionError) {
    console.error(
      "Fehler bei der Abonnementprüfung:",
      subscriptionError.message
    );

    return new Response("Zugriffsprüfung derzeit nicht möglich.", {
      status: 503,
    });
  }

  context.locals.premiumAccess = (subscriptions?.length || 0) > 0;

  if (istPraxisfallMitVorschau) {
    return next();
  }

  if (!context.locals.premiumAccess) {
    return context.redirect("/premium/?hinweis=zugriff", 302);
  }

  return next();
});
