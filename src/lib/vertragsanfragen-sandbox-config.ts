import { createClient } from "@supabase/supabase-js";

export function sandboxEnabled(): boolean {
  const env = import.meta.env;

  return (
    env.DEV === true &&
    env.VERTRAGSANFRAGEN_SANDBOX_ENABLED === "true" &&
    /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/i.test(
      env.PUBLIC_SUPABASE_URL || ""
    ) &&
    (env.SUPABASE_SECRET_KEY || "").startsWith("sb_secret_") &&
    (env.VERTRAGSANFRAGEN_RESEND_API_KEY || "").startsWith("re_") &&
    /^[a-f0-9]{64}$/i.test(
      env.VERTRAGSANFRAGEN_RATE_LIMIT_SECRET || ""
    )
  );
}

export function sandboxClient() {
  if (!sandboxEnabled()) {
    throw new Error("Vertragsanfragen-Sandbox nicht freigegeben.");
  }

  return createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SECRET_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}
