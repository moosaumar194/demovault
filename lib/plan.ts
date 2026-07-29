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
  /**
   * Set when Pro is running out its final paid period: still entitled, but it
   * will not renew. Lets the UI say "ends" rather than "renews".
   */
  cancels_at: string | null;
}

/**
 * Statuses that still entitle someone to Pro.
 *
 * `pending_cancellation` is Gumroad's own word for it: cancellation scheduled,
 * period already paid for, access continues until it lapses.
 */
const LIVE_STATUSES = new Set(["active", "pending_cancellation"]);

function freePlan(): PlanState {
  return { plan: "free", expires_at: null, cancels_at: null };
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
  creatorId: string,
  options: { force?: boolean } = {}
): Promise<PlanState> {
  const { data: sub, error } = await supabase
    .from("subscriptions")
    .select("license_key, status, expires_at")
    .eq("creator_id", creatorId)
    .maybeSingle();

  // Never treat a failed read as "no subscription". A bad service-role key or
  // an unreachable database would otherwise downgrade a paying user to free
  // and report it as a perfectly normal 200.
  if (error) throw databaseError(error, "read your subscription");

  if (!sub || !LIVE_STATUSES.has(sub.status)) {
    return freePlan();
  }

  // While winding down, the horizon *is* the end date — that is what makes the
  // two distinguishable without a column of their own.
  const cancelsAt =
    sub.status === "pending_cancellation" ? sub.expires_at : null;

  // Null expiry = one-off purchase, nothing to renew.
  const due = sub.expires_at
    ? new Date(sub.expires_at).getTime() <= Date.now()
    : false;

  if (!due && !options.force) {
    return { plan: "pro", expires_at: sub.expires_at, cancels_at: cancelsAt };
  }

  // Horizon passed, or a caller that has reason to think this is stale — ask
  // Gumroad whether they are still paying.
  const result = await verifyLicense(sub.license_key);

  if (!result.ok) {
    // An outage is not a cancellation. This customer has already paid, Gumroad
    // simply failed to answer, so keep serving Pro.
    //
    // Nothing is written here on purpose. The row still reads "recheck due",
    // which is what makes this self-heal on the next request once Gumroad is
    // reachable — and `status: "expired"` is a one-way door, since the check
    // above returns free for any non-active row without ever asking again.
    if (result.retryable) {
      console.warn(
        `[resolvePlan] keeping ${creatorId} on Pro, Gumroad unreachable:`,
        result.error
      );
      return { plan: "pro", expires_at: sub.expires_at, cancels_at: cancelsAt };
    }

    await supabase
      .from("subscriptions")
      .update({ status: "expired" })
      .eq("creator_id", creatorId);
    return freePlan();
  }

  const renewed = result.expiresAt ? result.expiresAt.toISOString() : null;
  await supabase
    .from("subscriptions")
    .update({
      expires_at: renewed,
      status: result.endsAt ? "pending_cancellation" : "active",
    })
    .eq("creator_id", creatorId);

  return {
    plan: "pro",
    expires_at: renewed,
    cancels_at: result.endsAt ? result.endsAt.toISOString() : null,
  };
}

/** How many demos this creator currently has live. */
export async function countDemos(
  supabase: SupabaseClient,
  creatorId: string
): Promise<number> {
  const { count, error } = await supabase
    .from("demos")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", creatorId);

  if (error) throw databaseError(error, "count your demos");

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
  // No row yet simply means nothing created — `maybeSingle` reports that as
  // data: null with no error. A real error is a different thing entirely and
  // must not be rendered as "0 of 3 used".
  const { data, error } = await supabase
    .from("creator_stats")
    .select("lifetime_demos_created")
    .eq("creator_id", creatorId)
    .maybeSingle();

  if (error) throw databaseError(error, "read your demo usage");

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

/** A Supabase error shape, narrowed to what is worth acting on. */
interface QueryError {
  code?: string;
  message: string;
}

/**
 * Turn a failed query into a throw, so `withErrorHandling` reports it instead
 * of the caller inventing a plausible-looking default.
 *
 * `action` describes what was being attempted ("count your demos"), which is
 * the part a 500 body is otherwise missing. An unapplied migration keeps its
 * own wording so `lib/api.ts` can classify it as a 503.
 */
function databaseError(error: QueryError, action: string): Error {
  if (isMissingSchema(error.code)) {
    return new Error(
      "Database is out of date: run supabase/schema.sql in the Supabase SQL " +
        "Editor to create creator_stats and claim_demo_slot."
    );
  }

  return new Error(`Could not ${action}: ${error.message}`);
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

  if (error) throw databaseError(error, "reserve a demo slot");

  return (data as number | null) ?? null;
}

/**
 * Turn a Gumroad purchase that arrived by webhook into this creator's Pro
 * subscription, if one is waiting for their email address.
 *
 * Called on the read paths rather than at purchase time because that is the
 * first moment both halves of the identity exist: Gumroad knows the buyer's
 * email, DemoVault knows the GitHub account, and only the signed-in request
 * has both. It is a no-op for the overwhelming majority of calls — one indexed
 * lookup that finds nothing.
 *
 * Never throws. A creator who has already paid should not be locked out of
 * their dashboard because this convenience step failed; the manual license box
 * is still there, and `resolvePlan` is the actual authority on entitlement.
 */
export async function claimPendingActivation(
  supabase: SupabaseClient,
  creatorId: string,
  email: string | null
): Promise<void> {
  if (!email) return;

  const { error } = await supabase.rpc("claim_pending_activation", {
    p_creator_id: creatorId,
    p_email: email,
  });

  if (error && !isMissingSchema(error.code)) {
    console.error("[claimPendingActivation] failed:", error);
  }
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
