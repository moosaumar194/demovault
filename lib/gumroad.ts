/**
 * Gumroad license verification. Server-only — never import from a client
 * component, and never expose the token or the raw Gumroad response.
 */

const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";

/** The subset of Gumroad's `purchase` object we actually rely on. */
interface GumroadPurchase {
  email?: string;
  recurrence?: string | null;
  created_at?: string;
  subscription_cancelled_at?: string | null;
  subscription_ended_at?: string | null;
  subscription_failed_at?: string | null;
  refunded?: boolean;
  chargebacked?: boolean;
  disputed?: boolean;
}

export type VerifyResult =
  | { ok: true; email: string; expiresAt: Date | null }
  | { ok: false; error: string };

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
    });
  } catch {
    return { ok: false, error: "Could not reach Gumroad. Try again shortly." };
  }

  let body: { success?: boolean; purchase?: GumroadPurchase };
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: "Unexpected response from Gumroad." };
  }

  // 404 here means "no such license for this product" — the common typo case.
  if (!response.ok || !body.success || !body.purchase) {
    return { ok: false, error: "Invalid license" };
  }

  const purchase = body.purchase;

  // Money that came back is not a valid entitlement.
  if (purchase.refunded || purchase.chargebacked || purchase.disputed) {
    return { ok: false, error: "This purchase was refunded or disputed." };
  }

  // Per spec: a cancelled subscription does not activate. `subscription_ended_at`
  // and `_failed_at` cover expiry and failed rebills.
  if (purchase.subscription_cancelled_at) {
    return { ok: false, error: "This subscription was cancelled." };
  }
  if (purchase.subscription_ended_at) {
    return { ok: false, error: "This subscription has ended." };
  }
  if (purchase.subscription_failed_at) {
    return { ok: false, error: "This subscription's last payment failed." };
  }

  return {
    ok: true,
    email: purchase.email ?? "",
    expiresAt: nextRecheckDate(purchase.recurrence),
  };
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
