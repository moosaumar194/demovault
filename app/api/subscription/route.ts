import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getIdentity, unauthorized } from "@/lib/session";
import {
  resolvePlan,
  countDemos,
  lifetimeDemosCreated,
  claimPendingActivation,
  FREE_MAX_DEMOS,
} from "@/lib/plan";

export const dynamic = "force-dynamic";

/**
 * GET /api/subscription — plan and usage for the signed-in user.
 * Returns { plan, expires_at, demo_count, lifetime_demos_created, demo_limit }.
 *
 * `demo_count` is how many demos are live right now; `lifetime_demos_created`
 * is what the free ceiling is actually measured against. `demo_limit` is
 * included so the dashboard does not have to hardcode it in a second place.
 */
export const GET = withErrorHandling(async (request: Request) => {
  const identity = await getIdentity();
  if (!identity) return unauthorized();

  const creatorId = identity.id;
  const supabase = getSupabaseAdmin();

  // `?refresh=1` skips the cached horizon and asks Gumroad now. The dashboard
  // sends it after handing someone off to cancel, so the plan reflects what
  // they just did instead of waiting out the billing period to notice.
  const force =
    new URL(request.url).searchParams.get("refresh") === "1";

  // Pick up a purchase the Gumroad webhook parked before this account existed
  // (or before it was signed in). Runs first so the plan below already
  // reflects it, and the dashboard shows Pro on the very first load after
  // checkout rather than only after a refresh.
  await claimPendingActivation(supabase, creatorId, identity.email);

  const [planState, demoCount, lifetime] = await Promise.all([
    resolvePlan(supabase, creatorId, { force }),
    countDemos(supabase, creatorId),
    lifetimeDemosCreated(supabase, creatorId),
  ]);

  return NextResponse.json({
    plan: planState.plan,
    expires_at: planState.expires_at,
    cancels_at: planState.cancels_at,
    demo_count: demoCount,
    lifetime_demos_created: lifetime,
    demo_limit: planState.plan === "pro" ? null : FREE_MAX_DEMOS,
  });
});
