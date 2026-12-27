import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { sandboxClient, sandboxEnabled } from "./vertragsanfragen-sandbox-config";

const MAX_ANFRAGEN = 10;
const FENSTER_SEKUNDEN = 3600;



export async function checkVertragsanfrageRateLimit(
  clientAddress: string
): Promise<boolean> {

  if (!sandboxEnabled()) {
    throw new Error(
      "Widerrufsfunktion derzeit nicht verfügbar."
    );
  }

  const supabase = sandboxClient();
  const secret =
    import.meta.env.VERTRAGSANFRAGEN_RATE_LIMIT_SECRET;

  if (
    typeof secret !== "string" ||
    !/^[0-9a-f]{64}$/i.test(secret)
  ) {
    throw new Error(
      "Rate-Limit-Sicherheitsschluessel fehlt oder ist ungueltig."
    );
  }

  const address =
    clientAddress.trim().toLowerCase();

  if (!isIP(address)) {
    throw new Error(
      "Client-Adresse konnte nicht bestimmt werden."
    );
  }

  const schluessel = createHmac(
    "sha256",
    Buffer.from(secret, "hex")
  )
    .update("praxismfa:vertragsanfragen:sandbox:ip:v1:" + address)
    .digest("hex");

  const { data, error } = await supabase.rpc(
    "check_vertragsanfragen_rate_limit_sandbox",
    {
      p_schluessel: schluessel,
      p_max_anfragen: MAX_ANFRAGEN,
      p_fenster_sekunden: FENSTER_SEKUNDEN,
    }
  );

  if (error || typeof data !== "boolean") {
    throw new Error(
      "Anfragebegrenzung konnte nicht geprueft werden."
    );
  }

  return data;
}
