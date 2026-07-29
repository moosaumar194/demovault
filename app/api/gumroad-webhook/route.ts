import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { verifyLicense } from "@/lib/gumroad";

export const dynamic = "force-dynamic";

/**
 * POST /api/gumroad-webhook — Gumroad's ping, fired the moment a sale closes.
 *
 * Public by necessity: Gumroad's servers call this, not a signed-in browser.
 *
 * SECURITY. Gumroad's ping carries no signature or shared secret, so this
 * payload is treated as a rumour rather than a fact. The only field taken from
 * it is `license_key`; the entitlement, the buyer's email and the renewal
 * horizon all come from `verifyLicense()`, which asks Gumroad's own API and
 * rejects refunded, disputed, cancelled and failed subscriptions.
 *
 * That inversion is what makes an unsigned endpoint safe. Forging a request
 * gets an attacker nothing: without a real license key for this product,
 * verification fails and no row is written. With one, they have merely
 * triggered the activation that a genuine ping would have caused anyway.
 *
 * The sale cannot be attached to an account here — Gumroad knows an email
 * address, DemoVault keys everything to a GitHub account id, and the buyer may
 * not have signed in yet. So it is parked in `pending_activations` and claimed
 * on the buyer's next signed-in request. See `claimPendingActivation`.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const params = await readParams(request);
  if (!params) {
    return NextResponse.json({ error: "Unreadable payload." }, { status: 400 });
  }

  const licenseKey = (params.get("license_key") ?? "").trim();

  if (!licenseKey) {
    // Almost always means license key generation is switched off on the
    // product, which breaks Pro activation entirely — worth a loud log.
    console.error(
      "[gumroad-webhook] ping had no license_key. Enable " +
        '"Generate a unique license key per sale" on the Gumroad product.'
    );
    return ok({ ignored: "no_license_key" });
  }

  const result = await verifyLicense(licenseKey);

  if (!result.ok) {
    // Includes refunds, disputes and cancellations, plus any forged ping.
    console.warn("[gumroad-webhook] rejected license:", result.error);
    return ok({ ignored: "not_entitled" });
  }

  if (!result.email) {
    // Without an address there is nothing to match a future sign-in against.
    console.error("[gumroad-webhook] verified license has no buyer email.");
    return ok({ ignored: "no_email" });
  }

  const supabase = getSupabaseAdmin();

  // A subscription already bound to this key means the buyer beat the webhook
  // to it by pasting the key manually. Nothing left to do.
  const { data: existing } = await supabase
    .from("subscriptions")
    .select("creator_id")
    .eq("license_key", licenseKey)
    .maybeSingle();

  if (existing) return ok({ status: "already_active" });

  // Insert-or-ignore, because Gumroad retries a ping it did not see a 2xx for,
  // and a renewal fires another ping for the same key.
  //
  // `ignoreDuplicates` matters: a plain upsert rewrites the whole row, and the
  // columns absent here — `claimed_by`, `claimed_at` — would be reset to null,
  // erasing the record that this sale was already handed to an account. The
  // parked expiry going stale costs nothing by comparison; `resolvePlan`
  // re-verifies against Gumroad the moment it is used.
  const { error } = await supabase.from("pending_activations").upsert(
    {
      license_key: licenseKey,
      email: result.email,
      expires_at: result.expiresAt ? result.expiresAt.toISOString() : null,
    },
    { onConflict: "license_key", ignoreDuplicates: true }
  );

  if (error) {
    // A non-2xx makes Gumroad retry, which is exactly what a transient
    // database failure deserves.
    console.error("[gumroad-webhook] could not park activation:", error);
    return NextResponse.json(
      { error: "Could not record the purchase." },
      { status: 500 }
    );
  }

  return ok({ status: "pending" });
});

/** Gumroad posts form-encoded; accept JSON too so manual testing is painless. */
async function readParams(request: Request): Promise<URLSearchParams | null> {
  const type = request.headers.get("content-type") ?? "";

  try {
    if (type.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(body ?? {})) {
        if (typeof v === "string" || typeof v === "number") {
          params.set(k, String(v));
        }
      }
      return params;
    }

    return new URLSearchParams(await request.text());
  } catch {
    return null;
  }
}

/**
 * 200 even when the ping was ignored. Gumroad retries anything that is not a
 * 2xx, and a permanently invalid payload would otherwise be retried forever.
 */
function ok(body: Record<string, string>): NextResponse {
  return NextResponse.json({ received: true, ...body });
}
