import type { SupabaseClient } from "@supabase/supabase-js";
import { verifyLicense } from "./gumroad";

/**
 * Free-plan ceilings. Enforced server-side; the UI only mirrors them.
 *
 * The demo ceiling is lifetime and keyed to a GitHub account, not a browser —
 * see `claim_demo_slot` in supabase/schema.sql and `lib/session.ts`.
 */
export const FREE_MAX_DEMOS = 3;
export const FREE_MAX_EXPIRY_DAYS = 7;
export const PRO_MAX_EXPIRY_DAYS = 30;

export const GUMROAD_PRODUCT_URL =
  "https://moosabreeze41.gumroad.com/l/demovault-pro";

export type Plan = "free" | "pro";

export interface PlanState {
  plan: Plan;
  expires_at: string | null;
}

/**
 * Work out which plan a creator is on.
 *
 * No subscription row means free. A row past its recheck horizon triggers a
 * fresh Gumroad verification, so a renewed subscription keeps working and a
 * cancelled one downgrades on its own — without that, every Pro user would
 * silently drop to free one billing period after activating.
 */
export async function resolvePlan(
  supabase: SupabaseClient,
  creatorId: string
): Promise<PlanState> {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("license_key, status, expires_at")
    .eq("creator_id", creatorId)
    .maybeSingle();

  if (!sub || sub.status !== "active") {
    return { plan: "free", expires_at: null };
  }

  // Null expiry = one-off purchase, nothing to renew.
  if (!sub.expires_at) {
    return { plan: "pro", expires_at: null };
  }

  if (new Date(sub.expires_at).getTime() > Date.now()) {
    return { plan: "pro", expires_at: sub.expires_at };
  }

  // Horizon passed — ask Gumroad whether they are still paying.
  const result = await verifyLicense(sub.license_key);

  if (!result.ok) {
    await supabase
      .from("subscriptions")
      .update({ status: "expired" })
      .eq("creator_id", creatorId);
    return { plan: "free", expires_at: null };
  }

  const renewed = result.expiresAt ? result.expiresAt.toISOString() : null;
  await supabase
    .from("subscriptions")
    .update({ expires_at: renewed, status: "active" })
    .eq("creator_id", creatorId);

  return { plan: "pro", expires_at: renewed };
}

/** How many demos this creator currently has live. */
export async function countDemos(
  supabase: SupabaseClient,
  creatorId: string
): Promise<number> {
  const { count } = await supabase
    .from("demos")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", creatorId);

  return count ?? 0;
}

/**
 * How many demos this creator has *ever* created.
 *
 * This — not the live count — is what the free ceiling is measured against,
 * so deleting a demo does not free up a slot.
 */
export async function lifetimeDemosCreated(
  supabase: SupabaseClient,
  creatorId: string
): Promise<number> {
  // No row yet simply means nothing created. Errors are swallowed on purpose:
  // this only feeds a usage bar, and it should not blank out the dashboard.
  const { data } = await supabase
    .from("creator_stats")
    .select("lifetime_demos_created")
    .eq("creator_id", creatorId)
    .maybeSingle();

  return data?.lifetime_demos_created ?? 0;
}

/**
 * PostgREST codes for "you never ran the migration": PGRST202 is a missing
 * function, PGRST205 a missing table. Worth distinguishing from a real failure
 * so the response says what to do instead of just "500".
 */
function isMissingSchema(code?: string): boolean {
  return code === "PGRST202" || code === "PGRST205";
}

/**
 * Reserve one lifetime demo slot.
 *
 * Returns the new lifetime total, or null when the creator is already at
 * `limit`. Pass null for `limit` to mean unlimited. The check and the
 * increment happen in one SQL statement — see `claim_demo_slot` in
 * `supabase/schema.sql` for why that matters.
 */
export async function claimDemoSlot(
  supabase: SupabaseClient,
  creatorId: string,
  limit: number | null
): Promise<number | null> {
  const { data, error } = await supabase.rpc("claim_demo_slot", {
    p_creator_id: creatorId,
    p_limit: limit,
  });

  if (error) {
    if (isMissingSchema(error.code)) {
      throw new Error(
        "Database is out of date: run supabase/schema.sql in the Supabase SQL " +
          "Editor to create creator_stats and claim_demo_slot."
      );
    }
    throw new Error(error.message);
  }

  return (data as number | null) ?? null;
}

/** Give a claimed slot back after a failed insert. Best effort. */
export async function releaseDemoSlot(
  supabase: SupabaseClient,
  creatorId: string
): Promise<void> {
  const { error } = await supabase.rpc("release_demo_slot", {
    p_creator_id: creatorId,
  });

  // The demo insert already failed; losing the refund too is not worth a
  // second error swallowing the first, so just log it.
  if (error) {
    console.error("[releaseDemoSlot] could not refund slot:", error);
  }
}

/** Longest expiry a plan may select. */
export function maxExpiryDays(plan: Plan): number {
  return plan === "pro" ? PRO_MAX_EXPIRY_DAYS : FREE_MAX_EXPIRY_DAYS;
}
