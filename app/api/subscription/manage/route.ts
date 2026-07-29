import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getCreatorId, unauthorized } from "@/lib/session";
import { verifyLicense } from "@/lib/gumroad";

export const dynamic = "force-dynamic";

const GUMROAD_APP = "https://app.gumroad.com";

/** Where to send someone whose exact subscription we cannot pin down. */
const GUMROAD_LIBRARY = `${GUMROAD_APP}/library`;

/**
 * GET /api/subscription/manage — bounce the signed-in customer to Gumroad's
 * manage/cancel page for their own subscription.
 *
 * Cancelling has to happen on Gumroad: it owns the billing relationship, and
 * its API offers a seller no way to cancel on a buyer's behalf. What it does
 * offer is `/subscriptions/<id>/manage`, which falls through to a magic-link
 * email — so this works for guest checkouts too, where the buyer never made a
 * Gumroad account and so has no library to log into.
 *
 * A redirect rather than JSON keeps the dashboard side a plain anchor, and
 * keeps the license key server-side where it belongs.
 *
 * The subscription id is deliberately not stored. It is one Gumroad call on a
 * button nobody clicks twice, which is cheaper than a schema migration and
 * cannot go stale.
 */
export const GET = withErrorHandling(async () => {
  const creatorId = await getCreatorId();
  if (!creatorId) return unauthorized();

  const { data: sub, error } = await getSupabaseAdmin()
    .from("subscriptions")
    .select("license_key")
    .eq("creator_id", creatorId)
    .maybeSingle();

  // Never strand someone who came here to stop being billed. Every failure
  // below lands on Gumroad's own account page, which is a worse starting point
  // but still a real one.
  if (error || !sub?.license_key) {
    if (error) console.error("[GET /api/subscription/manage] lookup failed:", error);
    return NextResponse.redirect(GUMROAD_LIBRARY);
  }

  const result = await verifyLicense(sub.license_key);

  if (!result.ok || !result.subscriptionId) {
    // Not a subscription (a one-off purchase has no id), or Gumroad is down.
    return NextResponse.redirect(GUMROAD_LIBRARY);
  }

  return NextResponse.redirect(
    `${GUMROAD_APP}/subscriptions/${encodeURIComponent(
      result.subscriptionId
    )}/manage`
  );
});
