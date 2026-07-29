import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getCreatorId, unauthorized } from "@/lib/session";
import { verifyLicense } from "@/lib/gumroad";

export const dynamic = "force-dynamic";

/**
 * POST /api/verify-license — activate Pro from a Gumroad license key.
 * Body: { license_key, gumroad_email }. Requires a signed-in user.
 *
 * Verification happens here, against Gumroad, and never in the browser: a
 * client-side check would be one devtools breakpoint away from free Pro.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const creator_id = await getCreatorId();
  if (!creator_id) return unauthorized();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { license_key, gumroad_email } = (body ?? {}) as Record<
    string,
    unknown
  >;

  if (typeof license_key !== "string" || license_key.trim() === "") {
    return NextResponse.json(
      { success: false, error: "Enter the license key from your Gumroad email." },
      { status: 400 }
    );
  }

  const licenseKey = license_key.trim();
  const result = await verifyLicense(licenseKey);

  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 400 }
    );
  }

  // Prefer the email Gumroad has on file over whatever was typed in the form.
  const email =
    result.email ||
    (typeof gumroad_email === "string" ? gumroad_email.trim() : "");

  const supabase = getSupabaseAdmin();

  const { error } = await supabase.from("subscriptions").upsert(
    {
      creator_id,
      license_key: licenseKey,
      gumroad_email: email,
      // A licence can be activated while already winding down — they paid for
      // the period, so it works, but it must not be recorded as renewing.
      status: result.endsAt ? "pending_cancellation" : "active",
      plan: "pro",
      expires_at: result.expiresAt ? result.expiresAt.toISOString() : null,
    },
    { onConflict: "creator_id" }
  );

  if (error) {
    // 23505 on `license_key`: the key is already bound to another account.
    // One licence, one account — otherwise a key could be passed around. Pro
    // now follows the GitHub account, so this no longer costs you a browser.
    if (error.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          error:
            "This license is already activated on another account. Each license covers one account.",
        },
        { status: 409 }
      );
    }

    console.error("[POST /api/verify-license] upsert failed:", error);
    return NextResponse.json(
      { success: false, error: "Could not save your subscription." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    plan: "pro",
    expires_at: result.expiresAt ? result.expiresAt.toISOString() : null,
    cancels_at: result.endsAt ? result.endsAt.toISOString() : null,
  });
});
