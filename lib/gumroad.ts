/**
 * Gumroad license verification. Server-only — never import from a client
 * component, and never expose the token or the raw Gumroad response.
 */

const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";

/**
 * Give up on a slow Gumroad rather than holding a dashboard request open for
 * however long undici's default happens to be. A timeout lands in the same
 * bucket as any other outage: retryable, never a downgrade.
 */
const VERIFY_TIMEOUT_MS = 6000;

/** The subset of Gumroad's `purchase` object we actually rely on. */
interface GumroadPurchase {
  email?: string;
  recurrence?: string | null;
  subscription_id?: string | null;
  created_at?: string;
  subscription_cancelled_at?: string | null;
  subscription_ended_at?: string | null;
  subscription_failed_at?: string | null;
  refunded?: boolean;
  chargebacked?: boolean;
  disputed?: boolean;
}

/**
 * `retryable` separates "Gumroad says this licence is not entitled" from
 * "Gumroad could not be asked". Collapsing the two is how an outage turns into
 * a cancellation — see the failure branch of `resolvePlan`.
 */
export type VerifyResult =
  | {
      ok: true;
      email: string;
      /** When to ask Gumroad again. */
      expiresAt: Date | null;
      /**
       * Set when the subscription is running out its final paid period —
       * cancelled, but not over yet. Null means it is expected to renew.
       */
      endsAt: Date | null;
      subscriptionId: string | null;
    }
  | { ok: false; retryable: boolean; error: string };

/**
 * Ask Gumroad whether a license key is real and currently entitled.
 *
 * Note: this endpoint is unauthenticated by design — it only needs
 * `product_id` + `license_key`. We still send the token when one is configured,
 * because it costs nothing and keeps behaviour identical if Gumroad ever starts
 * requiring it.
 */
export async function verifyLicense(licenseKey: string): Promise<VerifyResult> {
  const productId = process.env.GUMROAD_PRODUCT_ID;
  if (!productId) {
    throw new Error(
      "Gumroad is not configured. Set GUMROAD_PRODUCT_ID in .env.local."
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const token = process.env.GUMROAD_API_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(GUMROAD_VERIFY_URL, {
      method: "POST",
      headers,
      body: new URLSearchParams({
        product_id: productId,
        license_key: licenseKey,
        // We verify on every plan check, so counting uses would be meaningless.
        increment_uses_count: "false",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
  } catch {
    // DNS, TLS, connection reset, or our own timeout firing.
    return unreachable("Could not reach Gumroad. Try again shortly.");
  }

  // Only a 404 is an answer *about this license* — no such key for this
  // product. Every other unhappy status is Gumroad having a bad day or
  // refusing us: 5xx, a 429 rate limit, or a 401/403 because a token was
  // revoked or they started requiring auth on this endpoint. None of those
  // say anything about whether the customer is paying, and treating them as
  // "not entitled" would downgrade every subscriber at once over our own
  // misconfiguration.
  if (!response.ok && response.status !== 404) {
    return unreachable(`Gumroad returned ${response.status}. Try again shortly.`);
  }

  let body: { success?: boolean; purchase?: GumroadPurchase };
  try {
    body = await response.json();
  } catch {
    // Valid JSON is part of the contract, so a proxy's HTML error page here
    // means something in front of Gumroad broke — not that the license is bad.
    return unreachable("Unexpected response from Gumroad.");
  }

  // A 404, or a 200 that reports failure: no such license for this product —
  // the common typo case.
  if (!body.success || !body.purchase) {
    return { ok: false, retryable: false, error: "Invalid license" };
  }

  const purchase = body.purchase;

  // Everything below is Gumroad answering clearly, so none of it is retryable.

  // Money that came back is not a valid entitlement.
  if (purchase.refunded || purchase.chargebacked || purchase.disputed) {
    return denied("This purchase was refunded or disputed.");
  }

  if (purchase.subscription_failed_at) {
    return denied("This subscription's last payment failed.");
  }

  // `subscription_cancelled_at` is NOT the moment someone hit cancel — Gumroad
  // sets it to the date the subscription is scheduled to stop, which is the end
  // of the period already paid for, up to a year out. (The request time is
  // `user_requested_cancellation_at`, which the license endpoint omits.) So the
  // question is never "is this field set" but "has that date arrived".
  //
  // Reading its presence as "cancelled" locks a paid-up customer out the
  // instant they schedule a cancellation — including out of activating the
  // license they are still entitled to.
  const now = Date.now();
  const cancelledAt = parseDate(purchase.subscription_cancelled_at);
  const endedAt = parseDate(purchase.subscription_ended_at);

  if (endedAt && endedAt.getTime() <= now) {
    return denied("This subscription has ended.");
  }
  if (cancelledAt && cancelledAt.getTime() <= now) {
    return denied("This subscription was cancelled.");
  }

  // Still entitled — but if it is winding down, that end date is both what the
  // customer should be told and the only sensible moment to look again.
  const endsAt = earliest(cancelledAt, endedAt);

  return {
    ok: true,
    email: purchase.email ?? "",
    expiresAt: endsAt ?? nextRecheckDate(purchase.recurrence),
    endsAt,
    subscriptionId: purchase.subscription_id ?? null,
  };
}

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function earliest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() <= b.getTime() ? a : b;
}

/** Gumroad could not be asked. The caller must not read this as a "no". */
function unreachable(error: string): VerifyResult {
  return { ok: false, retryable: true, error };
}

/** Gumroad answered, and the answer was no. */
function denied(error: string): VerifyResult {
  return { ok: false, retryable: false, error };
}

/**
 * When to re-verify against Gumroad.
 *
 * Deliberately measured from *now* rather than from the original purchase date:
 * Gumroad has just told us the subscription is live, and `created_at` on a
 * year-old monthly subscription would compute a date in the past.
 */
function nextRecheckDate(recurrence?: string | null): Date | null {
  const now = new Date();

  switch ((recurrence ?? "").toLowerCase()) {
    case "monthly": {
      const d = new Date(now);
      d.setMonth(d.getMonth() + 1);
      return d;
    }
    case "quarterly": {
      const d = new Date(now);
      d.setMonth(d.getMonth() + 3);
      return d;
    }
    case "biannually": {
      const d = new Date(now);
      d.setMonth(d.getMonth() + 6);
      return d;
    }
    case "yearly":
    case "annually": {
      const d = new Date(now);
      d.setFullYear(d.getFullYear() + 1);
      return d;
    }
    default:
      // One-off purchase — nothing to renew, so nothing to recheck.
      return null;
  }
}
