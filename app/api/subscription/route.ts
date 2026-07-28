import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getCreatorId, unauthorized } from "@/lib/session";
import {
  resolvePlan,
  countDemos,
  lifetimeDemosCreated,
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
export const GET = withErrorHandling(async () => {
  const creatorId = await getCreatorId();
  if (!creatorId) return unauthorized();

  const supabase = getSupabaseAdmin();

  const [planState, demoCount, lifetime] = await Promise.all([
    resolvePlan(supabase, creatorId),
    countDemos(supabase, creatorId),
    lifetimeDemosCreated(supabase, creatorId),
  ]);

  return NextResponse.json({
    plan: planState.plan,
    expires_at: planState.expires_at,
    demo_count: demoCount,
    lifetime_demos_created: lifetime,
    demo_limit: planState.plan === "pro" ? null : FREE_MAX_DEMOS,
  });
});
